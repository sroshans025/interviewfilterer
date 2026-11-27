"""Persistence for screening run history and model-monitoring settings.

Two backends share one API:
- PostgreSQL when DATABASE_URL is set (durable; use this in production on Vercel)
- SQLite otherwise (local development; on Vercel it lives in ephemeral /tmp)

Only aggregate scoring metrics are stored. Candidate names, contact details and
resume text are never written to the database.
"""

from __future__ import annotations

import os
import sqlite3
import ssl
import threading
import time
import uuid
from contextlib import contextmanager
from typing import Optional
from urllib.parse import parse_qs, unquote, urlparse

DEFAULT_BASELINE = 72.0

# Portable DDL: valid for both SQLite and PostgreSQL.
SCHEMA = [
    """CREATE TABLE IF NOT EXISTS runs (
        run_id TEXT PRIMARY KEY,
        created_at DOUBLE PRECISION NOT NULL,
        job_title TEXT,
        model_version TEXT NOT NULL,
        model_name TEXT NOT NULL,
        version_tag TEXT NOT NULL,
        baseline_score DOUBLE PRECISION NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS run_candidates (
        run_id TEXT NOT NULL REFERENCES runs(run_id) ON DELETE CASCADE,
        ref TEXT NOT NULL,
        score DOUBLE PRECISION NOT NULL,
        classification TEXT NOT NULL,
        latency_ms INTEGER NOT NULL,
        token_count INTEGER NOT NULL,
        confidence DOUBLE PRECISION NOT NULL,
        PRIMARY KEY (run_id, ref)
    )""",
    "CREATE INDEX IF NOT EXISTS idx_runs_created ON runs(created_at)",
    """CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    )""",
]

AGGREGATE_SQL = """SELECT COUNT(*) AS n, AVG(score) AS avg_score, AVG(latency_ms) AS latency,
       SUM(token_count) AS tokens, AVG(confidence) AS confidence,
       SUM(CASE WHEN classification = 'Strong Match' THEN 1 ELSE 0 END) AS strong,
       SUM(CASE WHEN classification = 'Moderate' THEN 1 ELSE 0 END) AS moderate,
       SUM(CASE WHEN classification = 'Weak' THEN 1 ELSE 0 END) AS weak
FROM run_candidates WHERE run_id = ?"""


def default_db_path() -> str:
    if os.environ.get("DATABASE_PATH"):
        return os.environ["DATABASE_PATH"]
    if os.environ.get("VERCEL"):
        # Vercel functions only have a writable /tmp (ephemeral per instance).
        return "/tmp/interviewfilterer.db"
    base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "instance")
    return os.path.join(base, "interviewfilterer.db")


def _num(value, default=0.0) -> float:
    """Postgres returns Decimal for AVG over integers; normalise everything to float."""
    return float(value) if value is not None else default


class _Postgres:
    """Minimal connection factory for PostgreSQL via pg8000 (pure Python, serverless friendly)."""

    def __init__(self, url: str):
        import pg8000.dbapi  # imported lazily so SQLite-only setups don't need it

        self._dbapi = pg8000.dbapi
        parsed = urlparse(url)
        query = {k: v[-1] for k, v in parse_qs(parsed.query).items()}
        sslmode = query.get("sslmode", "require" if parsed.hostname not in ("localhost", "127.0.0.1") else "disable")
        self.kwargs = {
            "user": unquote(parsed.username or ""),
            "password": unquote(parsed.password or "") or None,
            "host": parsed.hostname or "localhost",
            "port": parsed.port or 5432,
            "database": (parsed.path or "/postgres").lstrip("/") or "postgres",
            "timeout": 15,
        }
        if sslmode != "disable":
            self.kwargs["ssl_context"] = ssl.create_default_context()

    def connect(self):
        return self._dbapi.connect(**self.kwargs)


class RunStore:
    def __init__(self, db_path: Optional[str] = None, drift_threshold: float = 0.15, database_url: Optional[str] = None):
        self.drift_threshold = drift_threshold
        self._lock = threading.Lock()
        self._memory_conn = None
        url = database_url if database_url is not None else os.environ.get("DATABASE_URL", "")
        if url and url.startswith(("postgres://", "postgresql://")):
            self.backend = "postgres"
            self._pg = _Postgres(url)
            self.db_path = None
        else:
            self.backend = "sqlite"
            self.db_path = db_path or default_db_path()
            if self.db_path == ":memory:":
                self._memory_conn = sqlite3.connect(":memory:", check_same_thread=False)
            else:
                os.makedirs(os.path.dirname(os.path.abspath(self.db_path)), exist_ok=True)
        with self._conn() as db:
            for statement in SCHEMA:
                db.execute(statement)

    @property
    def persistent(self) -> bool:
        if self.backend == "postgres":
            return True
        return self.db_path != ":memory:" and not os.environ.get("VERCEL")

    # -- connection handling ----------------------------------------------

    @contextmanager
    def _conn(self):
        """Yields a small helper with execute/fetch methods; commits on success, rolls back on error."""
        if self.backend == "postgres":
            conn = self._pg.connect()
            lock = None
        else:
            conn = self._memory_conn or sqlite3.connect(self.db_path, timeout=10)
            conn.execute("PRAGMA foreign_keys = ON")
            lock = self._lock
        db = _Cursor(conn, self.backend)
        try:
            if lock:
                with lock:
                    yield db
                    conn.commit()
            else:
                yield db
                conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            if conn is not self._memory_conn:
                conn.close()

    # -- settings ---------------------------------------------------------

    def get_baseline(self) -> float:
        with self._conn() as db:
            row = db.one("SELECT value FROM settings WHERE key = 'baseline_score'")
        return float(row["value"]) if row else DEFAULT_BASELINE

    def set_baseline(self, value: float) -> None:
        with self._conn() as db:
            db.execute(
                "INSERT INTO settings(key, value) VALUES('baseline_score', ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (str(round(value, 1)),),
            )

    # -- runs -------------------------------------------------------------

    def run_exists(self, run_id: str) -> bool:
        with self._conn() as db:
            return db.one("SELECT 1 AS x FROM runs WHERE run_id = ?", (run_id,)) is not None

    def record_batch(self, candidates: list, model_version: str, model_name: str, version_tag: str,
                     job_title: Optional[str] = None, run_id: Optional[str] = None) -> dict:
        """Create a run (or append to an existing one when a batch is uploaded in chunks)."""
        baseline = self.get_baseline()
        with self._conn() as db:
            existing = run_id and db.one("SELECT 1 AS x FROM runs WHERE run_id = ?", (run_id,))
            if not existing:
                run_id = f"run_{uuid.uuid4().hex[:12]}"
                db.execute(
                    "INSERT INTO runs(run_id, created_at, job_title, model_version, model_name, version_tag, baseline_score)"
                    " VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (run_id, time.time(), (job_title or "")[:120] or None, model_version, model_name, version_tag, baseline),
                )
            for c in candidates:
                db.execute(
                    "INSERT INTO run_candidates(run_id, ref, score, classification, latency_ms, token_count, confidence)"
                    " VALUES (?, ?, ?, ?, ?, ?, ?)"
                    " ON CONFLICT(run_id, ref) DO UPDATE SET score = excluded.score,"
                    " classification = excluded.classification, latency_ms = excluded.latency_ms,"
                    " token_count = excluded.token_count, confidence = excluded.confidence",
                    (run_id, c["content_hash"][:16], float(c["score"]), c["classification"], int(c["latency_ms"]),
                     int(c["token_count"]), float(c["confidence"])),
                )
        return self.get_run(run_id)

    def _summarize(self, db, row) -> dict:
        agg = db.one(AGGREGATE_SQL, (row["run_id"],))
        n = int(agg["n"] or 0)
        avg = round(_num(agg["avg_score"]), 1)
        baseline = _num(row["baseline_score"])
        deviation = abs(avg - baseline) / baseline if baseline and n else 0.0
        return {
            "run_id": row["run_id"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(_num(row["created_at"]))),
            "job_title": row["job_title"],
            "model_version": row["model_version"],
            "model_name": row["model_name"],
            "version_tag": row["version_tag"],
            "batch_size": n,
            "avg_score": avg,
            "baseline_score": baseline,
            "drift_deviation_pct": round(deviation * 100, 1),
            "drift_detected": bool(n) and deviation > self.drift_threshold,
            "latency_avg_ms": round(_num(agg["latency"]), 1),
            "total_tokens": int(agg["tokens"] or 0),
            "avg_confidence": round(_num(agg["confidence"]), 2),
            "distribution": {"strong": int(agg["strong"] or 0), "moderate": int(agg["moderate"] or 0), "weak": int(agg["weak"] or 0)},
        }

    def get_run(self, run_id: str, include_candidates: bool = False) -> Optional[dict]:
        with self._conn() as db:
            row = db.one("SELECT * FROM runs WHERE run_id = ?", (run_id,))
            if not row:
                return None
            summary = self._summarize(db, row)
            if include_candidates:
                summary["candidates"] = [
                    {"ref": r["ref"], "score": _num(r["score"]), "classification": r["classification"],
                     "latency_ms": int(r["latency_ms"]), "token_count": int(r["token_count"]), "confidence": _num(r["confidence"])}
                    for r in db.all(
                        "SELECT ref, score, classification, latency_ms, token_count, confidence "
                        "FROM run_candidates WHERE run_id = ? ORDER BY score DESC",
                        (run_id,),
                    )
                ]
            return summary

    def list_runs(self, page: int = 1, per_page: int = 10, model_version: Optional[str] = None,
                  drift_only: bool = False) -> dict:
        with self._conn() as db:
            if model_version:
                rows = db.all("SELECT * FROM runs WHERE model_version = ? ORDER BY created_at DESC", (model_version,))
            else:
                rows = db.all("SELECT * FROM runs ORDER BY created_at DESC")
            items = [self._summarize(db, r) for r in rows]
        items = [r for r in items if r["batch_size"] > 0]
        if drift_only:
            items = [r for r in items if r["drift_detected"]]
        total = len(items)
        start = (page - 1) * per_page
        return {
            "items": items[start:start + per_page],
            "page": page,
            "per_page": per_page,
            "total": total,
            "pages": max(1, -(-total // per_page)),
        }

    def metrics(self, trend_limit: int = 30) -> dict:
        with self._conn() as db:
            rows = db.all("SELECT * FROM runs ORDER BY created_at ASC")
            runs = [r for r in (self._summarize(db, row) for row in rows) if r["batch_size"] > 0]
            per_model = [
                {
                    "model_version": r["model_version"],
                    "runs": int(r["runs"]),
                    "candidates": int(r["candidates"]),
                    "avg_score": round(_num(r["avg_score"]), 1),
                    "avg_latency_ms": round(_num(r["avg_latency_ms"]), 1),
                    "avg_confidence": round(_num(r["avg_confidence"]), 2),
                }
                for r in db.all(
                    """SELECT r.model_version AS model_version, COUNT(DISTINCT r.run_id) AS runs, COUNT(c.ref) AS candidates,
                              AVG(c.score) AS avg_score, AVG(c.latency_ms) AS avg_latency_ms, AVG(c.confidence) AS avg_confidence
                       FROM runs r JOIN run_candidates c ON c.run_id = r.run_id
                       GROUP BY r.model_version ORDER BY r.model_version"""
                )
            ]
        total_candidates = sum(r["batch_size"] for r in runs)
        weighted = sum(r["avg_score"] * r["batch_size"] for r in runs)
        return {
            "baseline_score": self.get_baseline(),
            "drift_threshold_pct": round(self.drift_threshold * 100, 1),
            "total_runs": len(runs),
            "total_candidates": total_candidates,
            "avg_score": round(weighted / total_candidates, 1) if total_candidates else None,
            "drift_runs": sum(1 for r in runs if r["drift_detected"]),
            "avg_latency_ms": round(sum(r["latency_avg_ms"] * r["batch_size"] for r in runs) / total_candidates, 1)
            if total_candidates else None,
            "per_model": per_model,
            "trend": [
                {k: r[k] for k in ("run_id", "timestamp", "avg_score", "baseline_score", "batch_size",
                                   "drift_detected", "model_version")}
                for r in runs[-trend_limit:]
            ],
            "last_run": runs[-1] if runs else None,
            "storage": self.backend,
            "history_persistent": self.persistent,
        }

    def recalibrate_baseline(self, window: int = 3) -> dict:
        recent = self.list_runs(page=1, per_page=window)["items"]
        if not recent:
            return {"status": "unchanged", "message": "No runs recorded yet, baseline left unchanged.",
                    "new_baseline": self.get_baseline()}
        new_baseline = round(sum(r["avg_score"] for r in recent) / len(recent), 1)
        self.set_baseline(new_baseline)
        return {
            "status": "success",
            "message": f"Baseline recalibrated to {new_baseline}% from the last {len(recent)} run(s).",
            "new_baseline": new_baseline,
        }

    def clear_runs(self) -> int:
        with self._conn() as db:
            count = int(db.one("SELECT COUNT(*) AS n FROM runs")["n"])
            db.execute("DELETE FROM run_candidates")
            db.execute("DELETE FROM runs")
        return count


class _Cursor:
    """Uniform execute/one/all over sqlite3 and pg8000, returning rows as dicts."""

    def __init__(self, conn, backend: str):
        self.conn = conn
        self.backend = backend

    def _sql(self, sql: str) -> str:
        # Queries are written with '?' placeholders; pg8000's DB-API uses '%s'.
        return sql.replace("?", "%s") if self.backend == "postgres" else sql

    def execute(self, sql: str, params: tuple = ()):
        cur = self.conn.cursor()
        cur.execute(self._sql(sql), params)
        return cur

    def all(self, sql: str, params: tuple = ()) -> list:
        cur = self.execute(sql, params)
        cols = [d[0] for d in cur.description]
        return [dict(zip(cols, row)) for row in cur.fetchall()]

    def one(self, sql: str, params: tuple = ()):
        rows = self.all(sql, params)
        return rows[0] if rows else None

"""Persistence for screening run history and model-monitoring settings (SQLite).

Only aggregate scoring metrics are stored. Candidate names, contact details and
resume text are never written to the database.
"""

from __future__ import annotations

import os
import sqlite3
import threading
import time
import uuid
from contextlib import contextmanager
from typing import Optional

DEFAULT_BASELINE = 72.0

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
    run_id TEXT PRIMARY KEY,
    created_at REAL NOT NULL,
    job_title TEXT,
    model_version TEXT NOT NULL,
    model_name TEXT NOT NULL,
    version_tag TEXT NOT NULL,
    baseline_score REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS run_candidates (
    run_id TEXT NOT NULL REFERENCES runs(run_id) ON DELETE CASCADE,
    ref TEXT NOT NULL,
    score REAL NOT NULL,
    classification TEXT NOT NULL,
    latency_ms INTEGER NOT NULL,
    token_count INTEGER NOT NULL,
    confidence REAL NOT NULL,
    PRIMARY KEY (run_id, ref)
);
CREATE INDEX IF NOT EXISTS idx_runs_created ON runs(created_at);
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"""


def default_db_path() -> str:
    if os.environ.get("DATABASE_PATH"):
        return os.environ["DATABASE_PATH"]
    if os.environ.get("VERCEL"):
        # Vercel functions only have a writable /tmp (ephemeral per instance).
        return "/tmp/interviewfilterer.db"
    base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "instance")
    return os.path.join(base, "interviewfilterer.db")


class RunStore:
    def __init__(self, db_path: Optional[str] = None, drift_threshold: float = 0.15):
        self.db_path = db_path or default_db_path()
        self.drift_threshold = drift_threshold
        self._lock = threading.Lock()
        if self.db_path != ":memory:":
            os.makedirs(os.path.dirname(os.path.abspath(self.db_path)), exist_ok=True)
        self._memory_conn = sqlite3.connect(":memory:", check_same_thread=False) if self.db_path == ":memory:" else None
        with self._conn() as conn:
            conn.executescript(SCHEMA)

    # -- connection handling ----------------------------------------------

    @contextmanager
    def _conn(self):
        conn = self._memory_conn or sqlite3.connect(self.db_path, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            with self._lock:
                yield conn
                conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            if conn is not self._memory_conn:
                conn.close()

    # -- settings ---------------------------------------------------------

    def get_baseline(self) -> float:
        with self._conn() as conn:
            row = conn.execute("SELECT value FROM settings WHERE key = 'baseline_score'").fetchone()
        return float(row["value"]) if row else DEFAULT_BASELINE

    def set_baseline(self, value: float) -> None:
        with self._conn() as conn:
            conn.execute(
                "INSERT INTO settings(key, value) VALUES('baseline_score', ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (str(round(value, 1)),),
            )

    # -- runs -------------------------------------------------------------

    def run_exists(self, run_id: str) -> bool:
        with self._conn() as conn:
            return conn.execute("SELECT 1 FROM runs WHERE run_id = ?", (run_id,)).fetchone() is not None

    def record_batch(self, candidates: list, model_version: str, model_name: str, version_tag: str,
                     job_title: Optional[str] = None, run_id: Optional[str] = None) -> dict:
        """Create a run (or append to an existing one when a batch is uploaded in chunks)."""
        baseline = self.get_baseline()
        with self._conn() as conn:
            existing = run_id and conn.execute("SELECT 1 FROM runs WHERE run_id = ?", (run_id,)).fetchone()
            if not existing:
                run_id = f"run_{uuid.uuid4().hex[:12]}"
                conn.execute(
                    "INSERT INTO runs(run_id, created_at, job_title, model_version, model_name, version_tag, baseline_score)"
                    " VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (run_id, time.time(), (job_title or "")[:120] or None, model_version, model_name, version_tag, baseline),
                )
            conn.executemany(
                "INSERT OR REPLACE INTO run_candidates(run_id, ref, score, classification, latency_ms, token_count, confidence)"
                " VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    (run_id, c["content_hash"][:16], c["score"], c["classification"], c["latency_ms"],
                     c["token_count"], c["confidence"])
                    for c in candidates
                ],
            )
        return self.get_run(run_id)

    def _summarize(self, conn, row) -> dict:
        agg = conn.execute(
            """SELECT COUNT(*) n, AVG(score) avg_score, AVG(latency_ms) latency, SUM(token_count) tokens,
                      AVG(confidence) confidence,
                      SUM(classification = 'Strong Match') strong,
                      SUM(classification = 'Moderate') moderate,
                      SUM(classification = 'Weak') weak
               FROM run_candidates WHERE run_id = ?""",
            (row["run_id"],),
        ).fetchone()
        n = agg["n"] or 0
        avg = round(agg["avg_score"] or 0.0, 1)
        baseline = row["baseline_score"]
        deviation = abs(avg - baseline) / baseline if baseline and n else 0.0
        return {
            "run_id": row["run_id"],
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(row["created_at"])),
            "job_title": row["job_title"],
            "model_version": row["model_version"],
            "model_name": row["model_name"],
            "version_tag": row["version_tag"],
            "batch_size": n,
            "avg_score": avg,
            "baseline_score": baseline,
            "drift_deviation_pct": round(deviation * 100, 1),
            "drift_detected": bool(n) and deviation > self.drift_threshold,
            "latency_avg_ms": round(agg["latency"] or 0, 1),
            "total_tokens": agg["tokens"] or 0,
            "avg_confidence": round(agg["confidence"] or 0, 2),
            "distribution": {"strong": agg["strong"] or 0, "moderate": agg["moderate"] or 0, "weak": agg["weak"] or 0},
        }

    def get_run(self, run_id: str, include_candidates: bool = False) -> Optional[dict]:
        with self._conn() as conn:
            row = conn.execute("SELECT * FROM runs WHERE run_id = ?", (run_id,)).fetchone()
            if not row:
                return None
            summary = self._summarize(conn, row)
            if include_candidates:
                summary["candidates"] = [
                    dict(r) for r in conn.execute(
                        "SELECT ref, score, classification, latency_ms, token_count, confidence "
                        "FROM run_candidates WHERE run_id = ? ORDER BY score DESC",
                        (run_id,),
                    )
                ]
            return summary

    def list_runs(self, page: int = 1, per_page: int = 10, model_version: Optional[str] = None,
                  drift_only: bool = False) -> dict:
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT * FROM runs WHERE (? IS NULL OR model_version = ?) ORDER BY created_at DESC",
                (model_version, model_version),
            ).fetchall()
            items = [self._summarize(conn, r) for r in rows]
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
        with self._conn() as conn:
            rows = conn.execute("SELECT * FROM runs ORDER BY created_at ASC").fetchall()
            runs = [r for r in (self._summarize(conn, row) for row in rows) if r["batch_size"] > 0]
            per_model = [
                dict(r) for r in conn.execute(
                    """SELECT r.model_version, COUNT(DISTINCT r.run_id) runs, COUNT(c.ref) candidates,
                              ROUND(AVG(c.score), 1) avg_score, ROUND(AVG(c.latency_ms), 1) avg_latency_ms,
                              ROUND(AVG(c.confidence), 2) avg_confidence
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
        with self._conn() as conn:
            count = conn.execute("SELECT COUNT(*) FROM runs").fetchone()[0]
            conn.execute("DELETE FROM run_candidates")
            conn.execute("DELETE FROM runs")
        return count

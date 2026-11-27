"""Run-store behaviour, exercised on SQLite always and on PostgreSQL when TEST_DATABASE_URL is set.

    TEST_DATABASE_URL=postgresql://user:pass@host/db?sslmode=require python -m pytest tests/test_storage.py
"""
import os
import uuid

import pytest

from storage import RunStore, _Postgres

PG_URL = os.environ.get("TEST_DATABASE_URL", "")


def candidate(score, cls="Moderate", ref=None):
    return {"content_hash": ref or uuid.uuid4().hex, "score": score, "classification": cls,
            "latency_ms": 3, "token_count": 120, "confidence": 0.7}


@pytest.fixture(params=["sqlite", "postgres"])
def store(request):
    if request.param == "sqlite":
        yield RunStore(":memory:", database_url="")
        return
    if not PG_URL:
        pytest.skip("set TEST_DATABASE_URL to run against PostgreSQL")
    s = RunStore(database_url=PG_URL)
    s.clear_runs()
    s.set_baseline(72.0)
    yield s
    s.clear_runs()


def test_backend_selection(store):
    assert store.backend in ("sqlite", "postgres")
    assert store.get_baseline() == 72.0


def test_record_and_append(store):
    run = store.record_batch([candidate(90, "Strong Match"), candidate(40, "Weak")], "model_a", "A", "v1", job_title="ML Engineer")
    assert run["batch_size"] == 2 and run["avg_score"] == 65.0
    assert run["distribution"] == {"strong": 1, "moderate": 0, "weak": 1}
    again = store.record_batch([candidate(60)], "model_a", "A", "v1", run_id=run["run_id"])
    assert again["run_id"] == run["run_id"] and again["batch_size"] == 3
    # Re-sending the same resume updates rather than duplicates
    ref = uuid.uuid4().hex
    store.record_batch([candidate(10, "Weak", ref)], "model_a", "A", "v1", run_id=run["run_id"])
    final = store.record_batch([candidate(20, "Weak", ref)], "model_a", "A", "v1", run_id=run["run_id"])
    assert final["batch_size"] == 4
    detail = store.get_run(run["run_id"], include_candidates=True)
    assert [c["score"] for c in detail["candidates"]] == sorted([90.0, 40.0, 60.0, 20.0], reverse=True)
    assert isinstance(detail["candidates"][0]["latency_ms"], int)


def test_list_filter_paginate(store):
    for i in range(3):
        store.record_batch([candidate(30 + i)], "model_b" if i else "model_a", "M", "v")
    page = store.list_runs(page=1, per_page=2)
    assert page["total"] == 3 and page["pages"] == 2 and len(page["items"]) == 2
    assert store.list_runs(model_version="model_b")["total"] == 2
    assert store.list_runs(drift_only=True)["total"] == 3  # ~30% vs a 72% baseline


def test_metrics_types_and_values(store):
    store.record_batch([candidate(80, "Strong Match"), candidate(70)], "model_a", "A", "v1")
    store.record_batch([candidate(50)], "model_b", "B", "v2")
    m = store.metrics()
    assert m["total_runs"] == 2 and m["total_candidates"] == 3
    assert m["avg_score"] == round((80 + 70 + 50) / 3, 1)
    assert {r["model_version"]: r["avg_score"] for r in m["per_model"]} == {"model_a": 75.0, "model_b": 50.0}
    assert all(isinstance(r["avg_latency_ms"], float) for r in m["per_model"])
    assert m["storage"] == store.backend


def test_baseline_and_clear(store):
    store.record_batch([candidate(60)], "model_a", "A", "v1")
    assert store.recalibrate_baseline()["new_baseline"] == 60.0
    assert store.get_baseline() == 60.0
    assert store.clear_runs() == 1
    assert store.metrics()["total_runs"] == 0


def test_postgres_url_parsing():
    pytest.importorskip("pg8000")
    pg = _Postgres("postgresql://neon%40user:p%40ss@ep-cool-1.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require")
    assert pg.kwargs["user"] == "neon@user" and pg.kwargs["password"] == "p@ss"
    assert pg.kwargs["host"] == "ep-cool-1.eu-central-1.aws.neon.tech" and pg.kwargs["port"] == 5432
    assert pg.kwargs["database"] == "neondb" and "ssl_context" in pg.kwargs
    local = _Postgres("postgres://me@localhost:6543/dev")
    assert "ssl_context" not in local.kwargs and local.kwargs["port"] == 6543


def test_sqlite_is_default_without_url(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert RunStore(":memory:").backend == "sqlite"

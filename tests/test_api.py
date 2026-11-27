from unittest import mock

import pytest

from app import create_app
from tests.conftest import JD, sample

ALICE = ("alice.txt", sample("alice_ml_engineer.txt"))
BOB = ("bob.txt", sample("bob_java_developer.txt"))
CHARLIE = ("charlie.txt", sample("charlie_marketing.txt"))


def test_index_serves_app_shell_with_security_headers(client):
    res = client.get("/")
    assert res.status_code == 200
    assert b'id="root"' in res.data
    assert "default-src 'self'" in res.headers["Content-Security-Policy"]
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"


def test_unknown_api_route_returns_json_404(client):
    res = client.get("/api/does-not-exist")
    assert res.status_code == 404
    assert res.get_json()["code"] == "http_404"


def test_missing_static_asset_is_404_not_app_shell(client):
    assert client.get("/static/dist/missing.js").status_code == 404


def test_health_and_config(client):
    assert client.get("/api/health").get_json()["status"] == "ok"
    cfg = client.get("/api/config").get_json()
    assert {m["id"] for m in cfg["models"]} == {"model_a", "model_b"}
    assert cfg["ats_configured"] is False
    assert ".pdf" in cfg["allowed_extensions"] and ".doc" not in cfg["allowed_extensions"]
    assert "Python" in cfg["skills_catalog"]


def test_process_scores_and_ranks(post_resumes):
    res = post_resumes([ALICE, BOB, CHARLIE])
    assert res.status_code == 200
    body = res.get_json()
    by_name = {c["name"]: c for c in body["candidates"]}
    assert by_name["Alice Vance"]["score"] > by_name["Bob Jenkins"]["score"] > by_name["Charlie Smith"]["score"]
    alice = by_name["Alice Vance"]
    assert alice["gap_analysis"]["must_have_missing"] == []
    assert "C++" in alice["gap_analysis"]["nice_to_have_missing"]
    assert alice["recommendation"] in ("Proceed", "Hold")
    assert body["run_summary"]["batch_size"] == 3
    assert "file_path" not in alice  # nothing is written to disk any more


@pytest.mark.parametrize(
    "kwargs,code",
    [
        ({"jd": "too short"}, "jd_required"),
        ({"jd": "x" * 20001}, "jd_too_long"),
        ({"model_version": "model_z"}, "invalid_model"),
        ({"run_id": "../../etc"}, "invalid_run_id"),
        ({"api_key": "not a key!"}, "invalid_api_key"),
    ],
)
def test_process_validation(post_resumes, kwargs, code):
    res = post_resumes([ALICE], **kwargs)
    assert res.status_code == 400
    assert res.get_json()["code"] == code


def test_process_requires_files(client):
    res = client.post("/api/process", data={"jd": JD}, content_type="multipart/form-data")
    assert res.status_code == 400 and res.get_json()["code"] == "files_required"


def test_process_reports_skipped_files_and_duplicates(post_resumes):
    res = post_resumes([ALICE, ("copy.txt", sample("alice_ml_engineer.txt")), ("fake.pdf", b"not a pdf"), ("old.doc", b"data")])
    body = res.get_json()
    assert len(body["candidates"]) == 1
    reasons = {s["filename"]: s["reason"] for s in body["skipped"]}
    assert "Duplicate" in reasons["copy.txt"]
    assert "not a valid PDF" in reasons["fake.pdf"]
    assert "Unsupported" in reasons["old.doc"]


def test_known_hashes_skip_resumes_already_in_workspace(post_resumes):
    first = post_resumes([ALICE]).get_json()["candidates"][0]
    res = post_resumes([ALICE], known_hashes=first["content_hash"])
    assert res.status_code == 422
    assert res.get_json()["code"] == "no_valid_resumes"


def test_chunked_uploads_append_to_one_run(post_resumes, client):
    run_id = post_resumes([ALICE]).get_json()["run_summary"]["run_id"]
    second = post_resumes([BOB, CHARLIE], run_id=run_id).get_json()
    assert second["run_summary"]["run_id"] == run_id
    assert second["run_summary"]["batch_size"] == 3
    assert client.get("/api/runs").get_json()["total"] == 1


def test_runs_pagination_filters_and_detail(post_resumes, client):
    for i in range(3):
        post_resumes([(f"a{i}.txt", sample("alice_ml_engineer.txt") + f"\nref {i}".encode())], model_version="model_b" if i else "model_a")
    page = client.get("/api/runs?page=1&per_page=2").get_json()
    assert page["total"] == 3 and page["pages"] == 2 and len(page["items"]) == 2
    assert client.get("/api/runs?model=model_b").get_json()["total"] == 2
    assert client.get("/api/runs?page=x").status_code == 400
    assert client.get("/api/runs?model=bad").status_code == 400
    run_id = page["items"][0]["run_id"]
    detail = client.get(f"/api/runs/{run_id}").get_json()
    assert len(detail["candidates"]) == 1
    assert "name" not in detail["candidates"][0]  # no PII stored
    assert client.get("/api/runs/run_000000000000").status_code == 404


def test_metrics_and_drift(post_resumes, client):
    assert client.get("/api/metrics").get_json()["total_runs"] == 0
    run = post_resumes([CHARLIE]).get_json()["run_summary"]
    assert run["drift_detected"] is True  # a marketing resume for an ML role is far below the 72% baseline
    metrics = client.get("/api/metrics").get_json()
    assert metrics["total_runs"] == 1 and metrics["drift_runs"] == 1
    assert metrics["per_model"][0]["model_version"] == "model_a"
    assert len(metrics["trend"]) == 1


def test_recalibrate_baseline_and_clear(post_resumes, client):
    assert client.post("/api/retrain").get_json()["status"] == "unchanged"
    post_resumes([ALICE])
    res = client.post("/api/retrain").get_json()
    assert res["status"] == "success"
    assert client.get("/api/config").get_json()["baseline_score"] == res["new_baseline"]
    assert client.delete("/api/runs").get_json()["removed"] == 1
    assert client.get("/api/runs").get_json()["total"] == 0


def test_legacy_logs_endpoint(post_resumes, client):
    post_resumes([ALICE])
    body = client.get("/api/logs").get_json()
    assert body["baseline_score"] == 72.0 and len(body["runs"]) == 1


def test_admin_token_protects_maintenance_endpoints():
    client = create_app({"DATABASE_PATH": ":memory:", "ADMIN_TOKEN": "s3cret"}).test_client()
    assert client.post("/api/retrain").status_code == 401
    assert client.delete("/api/runs").status_code == 401
    assert client.post("/api/retrain", headers={"X-Admin-Token": "wrong"}).status_code == 401
    assert client.post("/api/retrain", headers={"X-Admin-Token": "s3cret"}).status_code == 200
    assert client.get("/api/config").get_json()["admin_protected"] is True


def test_rate_limit(post_resumes):
    statuses = [post_resumes([("x.txt", b"tiny")], jd="short").status_code for _ in range(45)]
    assert 429 in statuses


def test_upload_size_limit(client):
    app = create_app({"DATABASE_PATH": ":memory:", "MAX_CONTENT_LENGTH": 1024})
    import io
    res = app.test_client().post("/api/process", data={"jd": JD, "resumes": [(io.BytesIO(b"x" * 4096), "big.txt")]}, content_type="multipart/form-data")
    assert res.status_code == 413
    assert "too large" in res.get_json()["error"]


def test_webhook_not_configured(client):
    res = client.post("/api/webhook", json={"candidate_id": "abcdef12", "score": 80, "recommendation": "Proceed"})
    assert res.status_code == 503 and res.get_json()["code"] == "ats_not_configured"


def test_webhook_validates_and_forwards():
    app = create_app({"DATABASE_PATH": ":memory:", "ATS_WEBHOOK_URL": "https://ats.example.com/hook", "ATS_WEBHOOK_TOKEN": "tok"})
    client = app.test_client()
    bad = client.post("/api/webhook", json={"candidate_id": "zz", "score": 120, "recommendation": "Maybe"})
    assert bad.status_code == 400
    assert set(bad.get_json()["fields"]) == {"candidate_id", "score", "recommendation"}
    assert client.post("/api/webhook", data="nope", content_type="text/plain").status_code == 400

    with mock.patch("app.requests.post") as post:
        post.return_value.status_code = 201
        ok = client.post("/api/webhook", json={"candidate_id": "abcdef12", "score": 81.5, "recommendation": "Proceed", "name": "Alice"})
        assert ok.status_code == 200 and "ats.example.com" in ok.get_json()["message"]
        sent = post.call_args
        assert sent.kwargs["headers"]["Authorization"] == "Bearer tok"
        assert sent.kwargs["json"]["name"] == "Alice"
        assert sent.kwargs["allow_redirects"] is False

        post.return_value.status_code = 500
        assert client.post("/api/webhook", json={"candidate_id": "abcdef12", "score": 50, "recommendation": "Hold"}).status_code == 502


def test_internal_errors_do_not_leak_details(post_resumes):
    with mock.patch("app.MLEngine.compute_similarity", side_effect=RuntimeError("secret internals")):
        res = post_resumes([ALICE])
    assert res.status_code == 500
    assert "secret" not in res.get_data(as_text=True)


def test_static_cache_headers(client):
    hashed = client.get("/static/favicon.svg")
    assert hashed.status_code == 200
    assert "max-age=3600" in hashed.headers["Cache-Control"]
    assert client.get("/api/health").headers["Cache-Control"] == "no-store"


def test_legacy_score_endpoint(client):
    import io
    res = client.post(
        "/api/score",
        data={"job_description": JD, "resumes": [(io.BytesIO(sample("alice_ml_engineer.txt")), "alice.txt"),
                                                 (io.BytesIO(sample("charlie_marketing.txt")), "charlie.txt")]},
        content_type="multipart/form-data",
    )
    assert res.status_code == 200
    body = res.get_json()
    assert [r["filename"] for r in body["results"]] == ["alice.txt", "charlie.txt"]
    assert body["run_log"]["count"] == 2
    assert client.post("/api/score", data={}, content_type="multipart/form-data").status_code == 400


def test_favicons_served(client):
    ico = client.get("/favicon.ico")
    assert ico.status_code == 200 and ico.data[:4] == b"\x00\x00\x01\x00"
    assert client.get("/apple-touch-icon.png").mimetype == "image/png"
    page = client.get("/").get_data(as_text=True)
    assert "/favicon.ico?v=" in page and "/static/icons/mark.svg?v=" in page

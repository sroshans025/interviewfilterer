"""InterviewFilterer - resume screening web application (Flask)."""

from __future__ import annotations

import hashlib
import hmac
import logging
import os
import re
import threading
import time
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from functools import wraps
from urllib.parse import urlparse

import requests
from flask import Flask, jsonify, render_template, request
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.utils import secure_filename

from ml_engine import (
    ALLOWED_EXTENSIONS,
    MODELS,
    RECOMMENDATION_FOR,
    MLEngine,
    ParseError,
    ResumeParser,
    classify,
    contains_term,
    content_hash,
    parse_skill_list,
)
from auth import auth_enabled, init_auth
from storage import RunStore

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("interviewfilterer")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Vercel rejects request bodies above 4.5 MB, so the browser uploads in chunks below this.
MAX_REQUEST_BYTES = int(os.environ.get("MAX_REQUEST_MB", "4")) * 1024 * 1024
MAX_FILE_BYTES = int(os.environ.get("MAX_FILE_MB", "4")) * 1024 * 1024
MAX_FILES_PER_REQUEST = 25
MAX_FILES_PER_RUN = 100
MAX_JD_CHARS = 20_000
RECOMMENDATIONS = ("Proceed", "Hold", "Reject")


def _asset_version(*names: str) -> str:
    digest = hashlib.sha1()
    for name in names:
        path = os.path.join(BASE_DIR, "static", "dist", name)
        if os.path.exists(path):
            with open(path, "rb") as fh:
                digest.update(fh.read())
    return digest.hexdigest()[:10]


class RateLimiter:
    """Small in-memory sliding-window limiter (per process; good enough to blunt abuse)."""

    def __init__(self):
        self._hits = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window: int) -> bool:
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] > window:
                hits.popleft()
            if len(hits) >= limit:
                return False
            hits.append(now)
            if len(self._hits) > 10_000:  # bound memory
                self._hits.clear()
            return True


def api_error(message: str, status: int, code: str = None, **extra):
    payload = {"error": message, "code": code or f"http_{status}"}
    payload.update(extra)
    return jsonify(payload), status


class InterviewFiltererApp(Flask):
    def get_send_file_max_age(self, filename):
        # Bundled assets carry content hashes or a ?v= version, so they can be cached for a year.
        if filename and filename.replace("\\", "/").startswith("dist/"):
            return 60 * 60 * 24 * 365
        return 60 * 60


def create_app(config: dict | None = None) -> Flask:
    app = InterviewFiltererApp(__name__, static_folder="static", template_folder="templates")
    secret = os.environ.get("SECRET_KEY")
    app.config.update(
        SECRET_KEY=secret or os.urandom(32).hex(),
        MAX_CONTENT_LENGTH=MAX_REQUEST_BYTES,
        DATABASE_PATH=None,
        DATABASE_URL=os.environ.get("DATABASE_URL", ""),
        ADMIN_TOKEN=os.environ.get("ADMIN_TOKEN", ""),
        ANTHROPIC_API_KEY=os.environ.get("ANTHROPIC_API_KEY", ""),
        ATS_WEBHOOK_URL=os.environ.get("ATS_WEBHOOK_URL", ""),
        ATS_WEBHOOK_TOKEN=os.environ.get("ATS_WEBHOOK_TOKEN", ""),
        RATE_LIMIT_ENABLED=True,
        TRUST_PROXY=bool(os.environ.get("VERCEL") or os.environ.get("TRUST_PROXY")),
        GOOGLE_CLIENT_ID=os.environ.get("GOOGLE_CLIENT_ID", ""),
        GOOGLE_CLIENT_SECRET=os.environ.get("GOOGLE_CLIENT_SECRET", ""),
        ALLOWED_EMAILS=os.environ.get("ALLOWED_EMAILS", ""),
        ALLOWED_DOMAINS=os.environ.get("ALLOWED_DOMAINS", ""),
        PUBLIC_URL=os.environ.get("PUBLIC_URL", ""),
        PERMANENT_SESSION_LIFETIME=timedelta(days=7),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=bool(os.environ.get("VERCEL")),
        SESSION_COOKIE_NAME="if_session",
    )
    if config:
        app.config.update(config)
    if app.config["TRUST_PROXY"]:
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
    if auth_enabled(app) and not secret and not app.config.get("TESTING"):
        logger.error("Google sign-in is configured but SECRET_KEY is not set; sessions will not survive restarts.")
    app.json.sort_keys = False

    engine = MLEngine()
    parser = ResumeParser()
    store = RunStore(app.config["DATABASE_PATH"], drift_threshold=float(os.environ.get("DRIFT_THRESHOLD", "0.15")),
                     database_url=app.config["DATABASE_URL"])
    logger.info("Run history storage: %s (persistent=%s)", store.backend, store.persistent)
    limiter = RateLimiter()
    app.extensions["run_store"] = store
    asset_version = _asset_version("app.js", "app-styles.css", "../icons/mark.svg")

    # -- helpers ------------------------------------------------------------

    def client_ip() -> str:
        if app.config["TRUST_PROXY"]:
            forwarded = request.headers.get("X-Forwarded-For", "")
            if forwarded:
                return forwarded.split(",")[0].strip()
        return request.remote_addr or "unknown"

    def rate_limited(limit: int, window: int = 60):
        def decorator(fn):
            @wraps(fn)
            def wrapper(*args, **kwargs):
                if app.config["RATE_LIMIT_ENABLED"] and not limiter.allow(f"{fn.__name__}:{client_ip()}", limit, window):
                    return api_error("Too many requests. Please wait a moment and try again.", 429, "rate_limited")
                return fn(*args, **kwargs)
            return wrapper
        return decorator

    init_auth(app, rate_limited)

    def admin_required(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            token = app.config["ADMIN_TOKEN"]
            if token:
                supplied = request.headers.get("X-Admin-Token", "")
                if not hmac.compare_digest(supplied.encode(), token.encode()):
                    return api_error("Admin token required for this action.", 401, "admin_required")
            return fn(*args, **kwargs)
        return wrapper

    def job_title_from(jd: str) -> str | None:
        for line in jd.splitlines():
            line = line.strip()
            if not line:
                continue
            match = re.match(r"^(?:role|title|position|job title)\s*[:\-]\s*(.+)$", line, flags=re.I)
            return (match.group(1) if match else line)[:120]
        return None

    # -- security headers -------------------------------------------------

    @app.after_request
    def security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://lh3.googleusercontent.com; "
            "font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; "
            "form-action 'self'",
        )
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    # -- error handling ---------------------------------------------------

    @app.errorhandler(HTTPException)
    def handle_http_error(exc: HTTPException):
        if request.path.startswith("/api/"):
            messages = {
                404: "Endpoint not found.",
                405: "Method not allowed for this endpoint.",
                413: f"Upload too large. Each request may be at most {MAX_REQUEST_BYTES // (1024 * 1024)} MB.",
            }
            return api_error(messages.get(exc.code, exc.description or exc.name), exc.code)
        if exc.code == 404 and request.method == "GET" and not request.path.startswith("/static/"):
            return render_template("index.html", asset_version=asset_version), 200  # client-side routes
        return exc

    @app.errorhandler(Exception)
    def handle_unexpected(_exc: Exception):
        logger.exception("Unhandled error on %s %s", request.method, request.path)
        return api_error("Something went wrong on our side. Please try again.", 500, "internal_error")

    # -- pages ------------------------------------------------------------

    @app.get("/favicon.ico")
    def favicon():
        return app.send_static_file("icons/favicon.ico")

    @app.get("/apple-touch-icon.png")
    def apple_touch_icon():
        return app.send_static_file("icons/apple-touch-icon.png")

    @app.get("/")
    @app.get("/login")
    @app.get("/app")
    def index():
        return render_template("index.html", asset_version=asset_version)

    # -- API ----------------------------------------------------------------

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "time": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        "storage": store.backend, "history_persistent": store.persistent})

    @app.get("/api/config")
    def get_config():
        return jsonify({
            "models": [
                {"id": key, "name": m["name"], "label": m["short"], "version_tag": m["version_tag"],
                 "description": m["description"]}
                for key, m in MODELS.items()
            ],
            "allowed_extensions": sorted(ALLOWED_EXTENSIONS),
            "max_request_bytes": MAX_REQUEST_BYTES,
            "max_file_bytes": MAX_FILE_BYTES,
            "max_files_per_request": MAX_FILES_PER_REQUEST,
            "max_files_per_run": MAX_FILES_PER_RUN,
            "llm_server_key": bool(app.config["ANTHROPIC_API_KEY"]),
            "ats_configured": bool(app.config["ATS_WEBHOOK_URL"]),
            "admin_protected": bool(app.config["ADMIN_TOKEN"]),
            "auth_enabled": auth_enabled(app),
            "history_persistent": store.persistent,
            "baseline_score": store.get_baseline(),
            "skills_catalog": parser.skills_db,
        })

    @app.post("/api/process")
    @rate_limited(limit=40)
    def process_resumes():
        form = request.form
        jd_text = (form.get("jd") or form.get("job_description") or "").strip()
        if len(jd_text) < 30:
            return api_error("Add a job description of at least 30 characters before screening.", 400, "jd_required")
        if len(jd_text) > MAX_JD_CHARS:
            return api_error(f"Job description is too long (max {MAX_JD_CHARS:,} characters).", 400, "jd_too_long")

        model_version = form.get("model_version", "model_a")
        if model_version not in MODELS:
            return api_error("Unknown scoring model.", 400, "invalid_model")

        must_have = parse_skill_list(form.get("must_have_skills", ""))
        nice_to_have = parse_skill_list(form.get("nice_to_have_skills", ""))
        run_id = (form.get("run_id") or "").strip() or None
        if run_id and not re.fullmatch(r"run_[0-9a-f]{12}", run_id):
            return api_error("Invalid run id.", 400, "invalid_run_id")
        known_hashes = set(filter(None, (form.get("known_hashes") or "").split(",")))

        api_key = (form.get("api_key") or "").strip() or app.config["ANTHROPIC_API_KEY"]
        if api_key and not re.fullmatch(r"[A-Za-z0-9_\-]{20,200}", api_key):
            return api_error("The Anthropic API key format looks invalid.", 400, "invalid_api_key")

        files = [f for f in request.files.getlist("resumes") if f and f.filename]
        if not files:
            return api_error("Upload at least one resume (PDF, DOCX or TXT).", 400, "files_required")
        if len(files) > MAX_FILES_PER_REQUEST:
            return api_error(f"Send at most {MAX_FILES_PER_REQUEST} files per request.", 400, "too_many_files")

        skipped, parsed = [], []
        seen_hashes = set(known_hashes)
        for upload in files:
            display_name = os.path.basename(upload.filename)[:120]
            safe_name = secure_filename(display_name) or "resume"
            ext = os.path.splitext(safe_name)[1].lower()
            data = upload.read(MAX_FILE_BYTES + 1)
            if len(data) > MAX_FILE_BYTES:
                skipped.append({"filename": display_name, "reason": f"File is larger than {MAX_FILE_BYTES // (1024 * 1024)} MB."})
                continue
            try:
                text = parser.parse_bytes(data, ext)
            except ParseError as exc:
                skipped.append({"filename": display_name, "reason": str(exc)})
                continue
            digest = content_hash(text)
            if digest in seen_hashes:
                skipped.append({"filename": display_name, "reason": "Duplicate of a resume already in this workspace."})
                continue
            seen_hashes.add(digest)
            parsed.append((display_name, text, digest))

        def build_candidate(item):
            filename, text, digest = item
            info = parser.extract_info(text, jd_text, api_key or None)
            result = engine.compute_similarity(text, jd_text, model_version, must_have, nice_to_have)
            text_lower = text.lower()
            gap = {
                "must_have_matched": [s for s in must_have if contains_term(text_lower, s)],
                "must_have_missing": [s for s in must_have if not contains_term(text_lower, s)],
                "nice_to_have_matched": [s for s in nice_to_have if contains_term(text_lower, s)],
                "nice_to_have_missing": [s for s in nice_to_have if not contains_term(text_lower, s)],
            }
            classification = classify(result["score"])
            return {
                "id": digest[:16],
                "content_hash": digest,
                "filename": filename,
                "name": info["name"] or os.path.splitext(filename)[0],
                "name_detected": bool(info["name"]),
                "email": info["email"],
                "phone": info["phone"],
                "skills": info["skills"],
                "experience_years": info["experience_years"],
                "education": info["education"],
                "location": info["location"],
                "summary": info["summary"],
                "sections": info["sections"],
                "extraction_method": info["extraction_method"],
                "score": result["score"],
                "score_breakdown": result["breakdown"],
                "classification": classification,
                "gap_analysis": gap,
                "recommendation": RECOMMENDATION_FOR[classification],
                "latency_ms": result["latency_ms"],
                "token_count": result["token_count"],
                "confidence": result["confidence"],
                "model_version": model_version,
                "model_name": result["model_name"],
                "version_tag": result["version_tag"],
                "raw_text": text,
            }

        if api_key and len(parsed) > 1:
            with ThreadPoolExecutor(max_workers=min(4, len(parsed))) as pool:
                candidates = list(pool.map(build_candidate, parsed))
        else:
            candidates = [build_candidate(item) for item in parsed]

        if not candidates:
            return api_error("None of the uploaded files could be screened.", 422, "no_valid_resumes", skipped=skipped)

        model = MODELS[model_version]
        run = store.record_batch(candidates, model_version, model["name"], model["version_tag"],
                                 job_title=job_title_from(jd_text), run_id=run_id)
        logger.info("Screened %d resume(s), skipped %d, run=%s", len(candidates), len(skipped), run["run_id"])
        return jsonify({
            "candidates": candidates,
            "skipped": skipped,
            "run_summary": run,
            "drift_detected": run["drift_detected"],
        })

    @app.post("/api/score")
    def legacy_score():
        """Compatibility endpoint for the earlier single-endpoint API (resumes + job_description)."""
        response = process_resumes()
        if isinstance(response, tuple):  # validation or processing error, already JSON
            return response
        data = response.get_json()
        results = sorted(
            ({"filename": c["filename"], "score": c["score"], "label": c["classification"]} for c in data["candidates"]),
            key=lambda r: r["score"],
            reverse=True,
        )
        run = data["run_summary"]
        return jsonify({
            "results": results,
            "skipped": data["skipped"],
            "run_log": {"timestamp": run["timestamp"], "model": run["version_tag"], "avg_score": run["avg_score"],
                        "count": run["batch_size"]},
        })

    @app.get("/api/runs")
    def list_runs():
        try:
            page = max(1, int(request.args.get("page", 1)))
            per_page = min(50, max(1, int(request.args.get("per_page", 10))))
        except ValueError:
            return api_error("page and per_page must be integers.", 400, "invalid_pagination")
        model_version = request.args.get("model") or None
        if model_version and model_version not in MODELS:
            return api_error("Unknown scoring model.", 400, "invalid_model")
        drift_only = request.args.get("drift") in ("1", "true")
        return jsonify(store.list_runs(page, per_page, model_version, drift_only))

    @app.get("/api/runs/<run_id>")
    def get_run(run_id):
        run = store.get_run(run_id, include_candidates=True)
        if not run:
            return api_error("Run not found.", 404, "run_not_found")
        return jsonify(run)

    @app.delete("/api/runs")
    @admin_required
    def clear_runs():
        removed = store.clear_runs()
        logger.info("Run history cleared (%d runs)", removed)
        return jsonify({"status": "success", "removed": removed})

    @app.get("/api/metrics")
    def metrics():
        return jsonify(store.metrics())

    @app.get("/api/logs")
    def get_logs():
        """Backwards-compatible run log (most recent 20 runs)."""
        return jsonify({"baseline_score": store.get_baseline(), "runs": store.list_runs(1, 20)["items"][::-1]})

    @app.post("/api/retrain")
    @admin_required
    @rate_limited(limit=10)
    def retrain_model():
        result = store.recalibrate_baseline()
        logger.info("Baseline recalibration: %s", result["message"])
        return jsonify(result)

    @app.post("/api/webhook")
    @rate_limited(limit=30)
    def ats_webhook():
        """Forward a reviewed candidate to the ATS endpoint configured on the server."""
        url = app.config["ATS_WEBHOOK_URL"]
        if not url:
            return api_error("ATS integration is not configured on the server (set ATS_WEBHOOK_URL).", 503,
                             "ats_not_configured")
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return api_error("Request body must be a JSON object.", 400, "invalid_json")

        errors = {}
        candidate_id = payload.get("candidate_id")
        if not isinstance(candidate_id, str) or not re.fullmatch(r"[0-9a-f]{8,64}", candidate_id):
            errors["candidate_id"] = "Required."
        score = payload.get("score")
        if not isinstance(score, (int, float)) or not 0 <= score <= 100:
            errors["score"] = "Must be a number between 0 and 100."
        if payload.get("recommendation") not in RECOMMENDATIONS:
            errors["recommendation"] = f"Must be one of {', '.join(RECOMMENDATIONS)}."
        for field, limit in (("name", 120), ("email", 254), ("notes", 5000), ("job_title", 120)):
            value = payload.get(field)
            if value is not None and (not isinstance(value, str) or len(value) > limit):
                errors[field] = f"Must be text up to {limit} characters."
        if errors:
            return api_error("Some fields are invalid.", 400, "validation_error", fields=errors)

        body = {k: payload.get(k) for k in ("candidate_id", "name", "email", "score", "recommendation", "notes",
                                            "job_title", "skills")}
        body["sent_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        headers = {"Content-Type": "application/json", "User-Agent": "InterviewFilterer-ATS/1.0"}
        if app.config["ATS_WEBHOOK_TOKEN"]:
            headers["Authorization"] = f"Bearer {app.config['ATS_WEBHOOK_TOKEN']}"
        try:
            resp = requests.post(url, json=body, headers=headers, timeout=10, allow_redirects=False)
        except requests.RequestException as exc:
            logger.warning("ATS webhook delivery failed: %s", exc.__class__.__name__)
            return api_error("Could not reach the ATS endpoint.", 502, "ats_unreachable")
        if resp.status_code >= 400:
            logger.warning("ATS webhook rejected delivery with status %s", resp.status_code)
            return api_error(f"The ATS rejected the candidate (HTTP {resp.status_code}).", 502, "ats_rejected")
        host = urlparse(url).hostname
        return jsonify({
            "status": "success",
            "message": f"Candidate sent to ATS ({host}).",
            "received_at": body["sent_at"],
        })

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    debug = os.environ.get("FLASK_DEBUG") == "1"
    logger.info("InterviewFilterer starting on port %s (debug=%s)", port, debug)
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=port, debug=debug)

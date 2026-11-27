"""Google sign-in (OpenID Connect authorization-code flow with PKCE) and session helpers.

Sign-in is enabled when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set. Sessions are
stored in Flask's signed, HttpOnly cookie, so no database is needed.
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import secrets
import time
from urllib.parse import urlencode

import requests
from flask import Flask, jsonify, redirect, request, session, url_for

logger = logging.getLogger("interviewfilterer.auth")

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_ISSUERS = {"https://accounts.google.com", "accounts.google.com"}

# API endpoints that stay public when sign-in is enforced.
PUBLIC_API = {"/api/health", "/api/config", "/api/me"}


def auth_enabled(app: Flask) -> bool:
    return bool(app.config.get("GOOGLE_CLIENT_ID") and app.config.get("GOOGLE_CLIENT_SECRET"))


def current_user():
    user = session.get("user")
    if not user or user.get("exp", 0) < time.time():
        return None
    return user


def safe_next(value: str | None) -> str:
    """Only allow same-site relative redirects (prevents open redirects)."""
    if value and value.startswith("/") and not value.startswith("//") and "\\" not in value:
        return value[:300]
    return "/app"


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _decode_jwt_claims(token: str) -> dict:
    payload = token.split(".")[1]
    payload += "=" * (-len(payload) % 4)
    return json.loads(base64.urlsafe_b64decode(payload))


def _email_allowed(app: Flask, email: str) -> bool:
    emails = {e.strip().lower() for e in app.config.get("ALLOWED_EMAILS", "").split(",") if e.strip()}
    domains = {d.strip().lower().lstrip("@") for d in app.config.get("ALLOWED_DOMAINS", "").split(",") if d.strip()}
    if not emails and not domains:
        return True
    email = email.lower()
    return email in emails or email.rsplit("@", 1)[-1] in domains


def init_auth(app: Flask, rate_limited) -> None:
    def redirect_uri() -> str:
        base = app.config.get("PUBLIC_URL", "").rstrip("/")
        if base:
            return f"{base}/auth/google/callback"
        return url_for("google_callback", _external=True)

    def fail(reason: str):
        return redirect(f"/login?error={reason}")

    @app.before_request
    def enforce_login():
        if not auth_enabled(app) or current_user():
            return None
        path = request.path
        if path.startswith("/api/") and path not in PUBLIC_API:
            return jsonify({"error": "Please sign in to continue.", "code": "auth_required"}), 401
        if path == "/app" or path.startswith("/app/"):
            return redirect(f"/login?{urlencode({'next': request.full_path.rstrip('?')})}")
        return None

    @app.get("/auth/google")
    @rate_limited(limit=20)
    def google_login():
        if not auth_enabled(app):
            return fail("not_configured")
        state = secrets.token_urlsafe(24)
        nonce = secrets.token_urlsafe(24)
        verifier = secrets.token_urlsafe(48)
        session["oauth"] = {"state": state, "nonce": nonce, "verifier": verifier,
                            "next": safe_next(request.args.get("next")), "ts": time.time()}
        params = {
            "client_id": app.config["GOOGLE_CLIENT_ID"],
            "redirect_uri": redirect_uri(),
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "nonce": nonce,
            "code_challenge": _b64url(hashlib.sha256(verifier.encode()).digest()),
            "code_challenge_method": "S256",
            "prompt": "select_account",
        }
        return redirect(f"{GOOGLE_AUTH_URL}?{urlencode(params)}")

    @app.get("/auth/google/callback")
    @rate_limited(limit=20)
    def google_callback():
        pending = session.pop("oauth", None)
        if request.args.get("error"):
            return fail("cancelled")
        if not pending or time.time() - pending.get("ts", 0) > 600:
            return fail("expired")
        if not secrets.compare_digest(request.args.get("state", ""), pending["state"]):
            return fail("state")
        code = request.args.get("code")
        if not code:
            return fail("cancelled")

        try:
            resp = requests.post(
                GOOGLE_TOKEN_URL,
                data={
                    "code": code,
                    "client_id": app.config["GOOGLE_CLIENT_ID"],
                    "client_secret": app.config["GOOGLE_CLIENT_SECRET"],
                    "redirect_uri": redirect_uri(),
                    "grant_type": "authorization_code",
                    "code_verifier": pending["verifier"],
                },
                timeout=10,
            )
        except requests.RequestException:
            logger.warning("Google token exchange failed (network)")
            return fail("google")
        if resp.status_code != 200:
            logger.warning("Google token exchange rejected: HTTP %s", resp.status_code)
            return fail("google")

        try:
            # The ID token comes straight from Google's token endpoint over TLS, so per OIDC Core
            # 3.1.3.7 its claims can be validated without re-checking the signature.
            claims = _decode_jwt_claims(resp.json()["id_token"])
        except (KeyError, ValueError, IndexError):
            return fail("google")

        if (
            claims.get("iss") not in GOOGLE_ISSUERS
            or claims.get("aud") != app.config["GOOGLE_CLIENT_ID"]
            or claims.get("exp", 0) < time.time()
            or claims.get("nonce") != pending["nonce"]
        ):
            logger.warning("Rejected Google ID token with invalid claims")
            return fail("google")
        email = claims.get("email", "")
        if not email or not claims.get("email_verified"):
            return fail("unverified")
        if not _email_allowed(app, email):
            logger.info("Sign-in refused for non-allowlisted account")
            return fail("not_allowed")

        session.clear()
        session.permanent = True
        session["user"] = {
            "sub": claims["sub"],
            "email": email,
            "name": (claims.get("name") or email.split("@")[0])[:80],
            "picture": claims.get("picture") if str(claims.get("picture", "")).startswith("https://") else None,
            "exp": time.time() + app.permanent_session_lifetime.total_seconds(),
        }
        return redirect(pending["next"])

    @app.post("/auth/logout")
    def logout():
        session.clear()
        return jsonify({"status": "signed_out"})

    @app.get("/api/me")
    def me():
        user = current_user()
        return jsonify({
            "auth_enabled": auth_enabled(app),
            "authenticated": bool(user),
            "user": {k: user[k] for k in ("name", "email", "picture")} if user else None,
        })

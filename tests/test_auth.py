import base64
import json
import time
from unittest import mock
from urllib.parse import parse_qs, urlparse

import pytest

from app import create_app

CLIENT_ID = "test-client.apps.googleusercontent.com"


def make_id_token(**overrides):
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "exp": time.time() + 600,
        "sub": "1234567890",
        "email": "jordan@acme.com",
        "email_verified": True,
        "name": "Jordan Lee",
        "picture": "https://lh3.googleusercontent.com/a/photo",
    }
    claims.update(overrides)
    enc = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b"=").decode()
    return f"{enc({'alg': 'RS256'})}.{enc(claims)}.signature"


@pytest.fixture
def auth_app():
    return create_app({
        "DATABASE_PATH": ":memory:", "TESTING": True, "SECRET_KEY": "test-secret",
        "GOOGLE_CLIENT_ID": CLIENT_ID, "GOOGLE_CLIENT_SECRET": "shh",
    })


def start_login(client, next_path="/app"):
    res = client.get(f"/auth/google?next={next_path}")
    assert res.status_code == 302
    params = parse_qs(urlparse(res.headers["Location"]).query)
    return params


def finish_login(client, state, nonce, **token_claims):
    with mock.patch("auth.requests.post") as post:
        post.return_value.status_code = 200
        post.return_value.json.return_value = {"id_token": make_id_token(nonce=nonce, **token_claims)}
        res = client.get(f"/auth/google/callback?state={state}&code=abc")
    return res, post


def test_auth_disabled_keeps_app_open(client):
    assert client.get("/api/me").get_json() == {"auth_enabled": False, "authenticated": False, "user": None}
    assert client.get("/app").status_code == 200
    assert client.get("/api/runs").status_code == 200
    assert "not_configured" in client.get("/auth/google").headers["Location"]


def test_protected_routes_require_login(auth_app):
    client = auth_app.test_client()
    assert client.get("/").status_code == 200          # landing page is public
    assert client.get("/login").status_code == 200
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/config").get_json()["auth_enabled"] is True
    res = client.get("/api/runs")
    assert res.status_code == 401 and res.get_json()["code"] == "auth_required"
    assert client.post("/api/process").status_code == 401
    redirect = client.get("/app")
    assert redirect.status_code == 302 and redirect.headers["Location"].startswith("/login?next=")


def test_google_redirect_uses_pkce_and_state(auth_app):
    params = start_login(auth_app.test_client())
    assert params["client_id"] == [CLIENT_ID]
    assert params["code_challenge_method"] == ["S256"]
    assert params["scope"] == ["openid email profile"]
    assert params["redirect_uri"][0].endswith("/auth/google/callback")
    assert params["state"][0] and params["nonce"][0]


def test_full_login_and_logout(auth_app):
    client = auth_app.test_client()
    params = start_login(client, "/app#/candidates")
    res, post = finish_login(client, params["state"][0], params["nonce"][0])
    assert res.status_code == 302 and res.headers["Location"] == "/app"
    sent = post.call_args.kwargs["data"]
    assert sent["code_verifier"] and sent["client_secret"] == "shh"

    me = client.get("/api/me").get_json()
    assert me["authenticated"] is True
    assert me["user"] == {"name": "Jordan Lee", "email": "jordan@acme.com", "picture": "https://lh3.googleusercontent.com/a/photo"}
    assert client.get("/api/runs").status_code == 200
    assert client.get("/app").status_code == 200

    cookie = res.headers.get("Set-Cookie", "")
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie

    client.post("/auth/logout")
    assert client.get("/api/me").get_json()["authenticated"] is False
    assert client.get("/api/runs").status_code == 401


@pytest.mark.parametrize(
    "claims,reason",
    [
        ({"aud": "someone-else"}, "google"),
        ({"iss": "https://evil.example"}, "google"),
        ({"exp": time.time() - 10}, "google"),
        ({"email_verified": False}, "unverified"),
    ],
)
def test_invalid_tokens_are_rejected(auth_app, claims, reason):
    client = auth_app.test_client()
    params = start_login(client)
    res, _ = finish_login(client, params["state"][0], params["nonce"][0], **claims)
    assert res.headers["Location"] == f"/login?error={reason}"
    assert client.get("/api/me").get_json()["authenticated"] is False


def test_state_and_nonce_mismatch_rejected(auth_app):
    client = auth_app.test_client()
    params = start_login(client)
    res, post = finish_login(client, "forged-state", params["nonce"][0])
    assert res.headers["Location"] == "/login?error=state"
    post.assert_not_called()

    params = start_login(client)
    res, _ = finish_login(client, params["state"][0], "wrong-nonce")
    assert res.headers["Location"] == "/login?error=google"


def test_callback_without_pending_login(auth_app):
    res = auth_app.test_client().get("/auth/google/callback?state=x&code=y")
    assert res.headers["Location"] == "/login?error=expired"


def test_user_cancel(auth_app):
    client = auth_app.test_client()
    start_login(client)
    assert client.get("/auth/google/callback?error=access_denied").headers["Location"] == "/login?error=cancelled"


def test_open_redirect_blocked(auth_app):
    client = auth_app.test_client()
    params = start_login(client, "//evil.example.com")
    res, _ = finish_login(client, params["state"][0], params["nonce"][0])
    assert res.headers["Location"] == "/app"


def test_allowlist(auth_app):
    auth_app.config["ALLOWED_DOMAINS"] = "example.org"
    client = auth_app.test_client()
    params = start_login(client)
    res, _ = finish_login(client, params["state"][0], params["nonce"][0])
    assert res.headers["Location"] == "/login?error=not_allowed"
    params = start_login(client)
    res, _ = finish_login(client, params["state"][0], params["nonce"][0], email="sam@example.org")
    assert res.headers["Location"] == "/app"


def test_csp_allows_google_avatars(client):
    assert "https://lh3.googleusercontent.com" in client.get("/").headers["Content-Security-Policy"]

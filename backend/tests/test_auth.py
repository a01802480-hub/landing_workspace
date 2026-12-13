"""Offline authentication & cybersecurity regression tests."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def make_auth_app(**overrides):
    kwargs = {
        "_env_file": None,
        "auth_db_path": ":memory:",
        "cors_origins": "http://localhost:3000",
        **overrides,
    }
    return create_app(Settings(**kwargs))


def csrf_post(client: TestClient, path: str, json_body: dict):
    tok = client.cookies.get("protheon_csrf")
    if not tok:
        client.get("/api/health")
        tok = client.cookies.get("protheon_csrf")
    return client.post(path, json=json_body, headers={"X-CSRF-Token": tok})


class TestAuthFlow:
    def test_register_login_me_logout_revocation(self):
        with TestClient(make_auth_app()) as c:
            assert c.get("/api/auth/me").json() == {"authenticated": False, "user": None}

            # Reject registration without Terms acceptance
            r_no_terms = csrf_post(
                c,
                "/api/auth/register",
                {"name": "Ada", "email": "ada@lab.org", "password": "StrongPassword9", "accepted_terms": False},
            )
            assert r_no_terms.status_code == 422

            # Reject weak password
            r_weak = csrf_post(
                c,
                "/api/auth/register",
                {"name": "Ada", "email": "ada@lab.org", "password": "short", "accepted_terms": True},
            )
            assert r_weak.status_code == 422

            # Register valid account
            r_reg = csrf_post(
                c,
                "/api/auth/register",
                {"name": "Ada Lovelace", "email": "ada@lab.org", "password": "StrongPassword9", "accepted_terms": True},
            )
            assert r_reg.status_code == 200
            assert r_reg.json()["authenticated"] is True
            assert r_reg.json()["user"]["email"] == "ada@lab.org"
            assert "protheon_session" in c.cookies
            assert "httponly" in r_reg.headers.get("set-cookie", "").lower()

            # Duplicate email rejected
            r_dup = csrf_post(
                c,
                "/api/auth/register",
                {"name": "Ada 2", "email": "ada@lab.org", "password": "StrongPassword9", "accepted_terms": True},
            )
            assert r_dup.status_code == 409

            # /api/auth/me reflects active session
            r_me = c.get("/api/auth/me")
            assert r_me.status_code == 200
            assert r_me.json()["authenticated"] is True
            assert r_me.json()["user"]["name"] == "Ada Lovelace"

            # Save token before logout to test server-side revocation
            old_session = c.cookies.get("protheon_session")
            r_out = csrf_post(c, "/api/auth/logout", {})
            assert r_out.status_code == 200
            assert c.get("/api/auth/me").json()["authenticated"] is False

            # Replaying the revoked session cookie fails
            c.cookies.set("protheon_session", old_session)
            assert c.get("/api/auth/me").json()["authenticated"] is False
            c.cookies.delete("protheon_session")

            # Wrong password gives generic 401
            r_bad = csrf_post(c, "/api/auth/login", {"email": "ada@lab.org", "password": "WrongPassword9"})
            assert r_bad.status_code == 401
            assert r_bad.json()["detail"] == "Invalid email or password."

            # Valid login succeeds
            r_ok = csrf_post(c, "/api/auth/login", {"email": "ada@lab.org", "password": "StrongPassword9"})
            assert r_ok.status_code == 200
            assert r_ok.json()["authenticated"] is True

    def test_brute_force_lockout(self):
        with TestClient(make_auth_app()) as c:
            for _ in range(10):
                r = csrf_post(c, "/api/auth/login", {"email": "victim@lab.org", "password": "BadPassword1"})
                assert r.status_code == 401
            locked = csrf_post(c, "/api/auth/login", {"email": "victim@lab.org", "password": "BadPassword1"})
            assert locked.status_code == 429

    def test_google_oauth_unconfigured_and_configured(self):
        with TestClient(make_auth_app()) as c:
            assert c.get("/api/auth/config").json()["google_enabled"] is False
            r = c.get("/api/auth/google/start", follow_redirects=False)
            assert r.status_code == 503

        with TestClient(
            make_auth_app(google_client_id="cid-123", google_client_secret="csec-456")
        ) as c:
            assert c.get("/api/auth/config").json()["google_enabled"] is True
            r = c.get("/api/auth/google/start", follow_redirects=False)
            assert r.status_code == 302
            loc = r.headers["location"]
            assert loc.startswith("https://accounts.google.com/o/oauth2/v2/auth?")
            assert "code_challenge_method=S256" in loc
            assert "state=" in loc


class TestCybersecurityHardening:
    def test_production_fails_closed_without_auth_secret(self):
        with pytest.raises(RuntimeError, match="AUTH_SECRET_KEY"):
            make_auth_app(environment="production", auth_secret_key=None)

    def test_production_enables_hsts_header(self):
        with TestClient(
            make_auth_app(environment="production", auth_secret_key="x" * 48)
        ) as c:
            r = c.get("/api/health")
            assert r.status_code == 200
            assert "max-age=63072000" in r.headers.get("strict-transport-security", "")
            assert r.headers.get("permissions-policy") == "camera=(), microphone=(), geolocation=()"

    def test_gateway_secret_locks_origin(self):
        with TestClient(make_auth_app(gateway_shared_secret="edge-secret-token-xyz")) as c:
            # /api/health stays open for load-balancer probes
            assert c.get("/api/health").status_code == 200
            # Direct call without gateway header is rejected
            assert c.get("/api/auth/config").status_code == 403
            # Call with wrong header is rejected
            assert c.get("/api/auth/config", headers={"X-Protheon-Gateway": "wrong"}).status_code == 403
            # Call with valid gateway header succeeds
            assert (
                c.get("/api/auth/config", headers={"X-Protheon-Gateway": "edge-secret-token-xyz"}).status_code == 200
            )

    def test_require_gateway_secret_fails_closed(self):
        with pytest.raises(RuntimeError, match="GATEWAY_SHARED_SECRET"):
            make_auth_app(require_gateway_secret=True, gateway_shared_secret="too-short")

    def test_production_hides_openapi_docs(self):
        with TestClient(make_auth_app(environment="production", auth_secret_key="x" * 48)) as c:
            assert c.get("/api/docs").status_code == 404
            assert c.get("/api/openapi.json").status_code == 404

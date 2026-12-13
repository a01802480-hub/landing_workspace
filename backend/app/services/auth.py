"""Authentication service — scrypt password hashing, HttpOnly HMAC sessions,
SQLite persistence, and Google OAuth 2.0 + PKCE (S256).

Zero hardcoded fallback secrets: signing uses Settings.resolved_auth_secret
(fail-closed in production). All password and signature comparisons use
constant-time `hmac.compare_digest`.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

import httpx

from ..config import Settings

SESSION_COOKIE = "protheon_session"
OAUTH_STATE_COOKIE = "protheon_oauth_state"

_SCRYPT_N = 16384
_SCRYPT_R = 8
_SCRYPT_P = 1
_SCRYPT_DKLEN = 32
_PASSWORD_MIN_LEN = 10

_EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,63}$")


class AuthError(Exception):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class UserRecord:
    id: str
    email: str
    name: str
    provider: str
    created_at: int

    def to_public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "email": self.email,
            "name": self.name,
            "provider": self.provider,
            "created_at": self.created_at,
        }


# ── Cryptographic helpers ──────────────────────────────────────────────────


def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64d(text: str) -> bytes:
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode((text + pad).encode("ascii"))


def validate_email(email: str) -> str:
    clean = email.strip().lower()
    if not clean or len(clean) > 254 or not _EMAIL_RE.fullmatch(clean):
        raise AuthError("Enter a valid email address.", status_code=422)
    return clean


def validate_password_strength(password: str) -> None:
    if len(password) < _PASSWORD_MIN_LEN:
        raise AuthError(f"Password must be at least {_PASSWORD_MIN_LEN} characters.", status_code=422)
    if len(password) > 128:
        raise AuthError("Password must be at most 128 characters.", status_code=422)
    if not any(c.isupper() for c in password):
        raise AuthError("Password must include at least one uppercase letter.", status_code=422)
    if not any(c.islower() for c in password):
        raise AuthError("Password must include at least one lowercase letter.", status_code=422)
    if not any(c.isdigit() for c in password):
        raise AuthError("Password must include at least one number.", status_code=422)


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_SCRYPT_DKLEN,
    )
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_b64e(salt)}${_b64e(dk)}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    if not stored_hash:
        return False
    try:
        scheme, n_s, r_s, p_s, salt_b64, dk_b64 = stored_hash.split("$", 5)
        if scheme != "scrypt":
            return False
        salt = _b64d(salt_b64)
        expected = _b64d(dk_b64)
        computed = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
            dklen=len(expected),
        )
        return hmac.compare_digest(computed, expected)
    except Exception:
        return False


def _sign_blob(payload: dict[str, Any], secret: str) -> str:
    body = _b64e(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    sig = _b64e(hmac.new(secret.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest())
    return f"{body}.{sig}"


def _verify_blob(token: str, secret: str) -> dict[str, Any] | None:
    try:
        body, sig = token.split(".", 1)
        expected = _b64e(hmac.new(secret.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(_b64d(body).decode("utf-8"))
        if not isinstance(data, dict):
            return None
        exp = data.get("exp")
        if not isinstance(exp, (int, float)) or time.time() > exp:
            return None
        return data
    except Exception:
        return None


# ── Persistent SQLite user & session store ─────────────────────────────────


class AuthStore:
    def __init__(self, db_path: str) -> None:
        self._lock = threading.Lock()
        self._db_path = db_path
        if db_path != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    email TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    password_hash TEXT,
                    provider TEXT NOT NULL DEFAULT 'password',
                    google_sub TEXT UNIQUE,
                    accepted_terms_at INTEGER NOT NULL,
                    created_at INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS sessions (
                    jti TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    expires_at INTEGER NOT NULL,
                    revoked_at INTEGER,
                    FOREIGN KEY (user_id) REFERENCES users(id)
                );
                """
            )
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def register_password_user(self, email: str, name: str, password: str) -> UserRecord:
        clean_email = validate_email(email)
        clean_name = name.strip()[:80]
        if len(clean_name) < 2:
            raise AuthError("Name must be at least 2 characters.", status_code=422)
        validate_password_strength(password)

        pw_hash = hash_password(password)
        user_id = f"usr_{secrets.token_urlsafe(12)}"
        now = int(time.time())

        with self._lock:
            existing = self._conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone()
            if existing is not None:
                raise AuthError("An account with this email already exists.", status_code=409)
            self._conn.execute(
                """
                INSERT INTO users (id, email, name, password_hash, provider, accepted_terms_at, created_at)
                VALUES (?, ?, ?, ?, 'password', ?, ?)
                """,
                (user_id, clean_email, clean_name, pw_hash, now, now),
            )
            self._conn.commit()

        return UserRecord(id=user_id, email=clean_email, name=clean_name, provider="password", created_at=now)

    def authenticate_password(self, email: str, password: str) -> UserRecord | None:
        clean_email = email.strip().lower()
        with self._lock:
            row = self._conn.execute(
                "SELECT id, email, name, password_hash, provider, created_at FROM users WHERE email = ?",
                (clean_email,),
            ).fetchone()
        if row is None:
            # Dummy scrypt check to reduce timing difference on unknown emails.
            verify_password(password, hash_password("DummyTimingGuard1"))
            return None
        if not verify_password(password, row["password_hash"]):
            return None
        return UserRecord(
            id=row["id"],
            email=row["email"],
            name=row["name"],
            provider=row["provider"],
            created_at=row["created_at"],
        )

    def upsert_google_user(self, google_sub: str, email: str, name: str) -> UserRecord:
        clean_email = validate_email(email)
        clean_name = (name.strip() or clean_email.split("@")[0])[:80]
        now = int(time.time())

        with self._lock:
            row = self._conn.execute(
                "SELECT id, email, name, provider, created_at FROM users WHERE google_sub = ? OR email = ?",
                (google_sub, clean_email),
            ).fetchone()
            if row is not None:
                self._conn.execute(
                    "UPDATE users SET google_sub = COALESCE(google_sub, ?) WHERE id = ?",
                    (google_sub, row["id"]),
                )
                self._conn.commit()
                return UserRecord(
                    id=row["id"],
                    email=row["email"],
                    name=row["name"],
                    provider=row["provider"],
                    created_at=row["created_at"],
                )
            user_id = f"usr_{secrets.token_urlsafe(12)}"
            self._conn.execute(
                """
                INSERT INTO users (id, email, name, password_hash, provider, google_sub, accepted_terms_at, created_at)
                VALUES (?, ?, ?, NULL, 'google', ?, ?, ?)
                """,
                (user_id, clean_email, clean_name, google_sub, now, now),
            )
            self._conn.commit()
            return UserRecord(id=user_id, email=clean_email, name=clean_name, provider="google", created_at=now)

    def create_session(self, user_id: str, secret: str, ttl_seconds: int) -> str:
        jti = secrets.token_urlsafe(24)
        exp = int(time.time()) + ttl_seconds
        with self._lock:
            self._conn.execute(
                "INSERT INTO sessions (jti, user_id, expires_at, revoked_at) VALUES (?, ?, ?, NULL)",
                (jti, user_id, exp),
            )
            self._conn.commit()
        return _sign_blob({"sub": user_id, "jti": jti, "exp": exp}, secret)

    def verify_session(self, token: str | None, secret: str) -> UserRecord | None:
        if not token:
            return None
        data = _verify_blob(token, secret)
        if not data:
            return None
        jti = data.get("jti")
        sub = data.get("sub")
        if not isinstance(jti, str) or not isinstance(sub, str):
            return None
        with self._lock:
            row = self._conn.execute(
                """
                SELECT u.id, u.email, u.name, u.provider, u.created_at, s.revoked_at, s.expires_at
                FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.jti = ? AND s.user_id = ?
                """,
                (jti, sub),
            ).fetchone()
        if row is None or row["revoked_at"] is not None or time.time() > row["expires_at"]:
            return None
        return UserRecord(
            id=row["id"],
            email=row["email"],
            name=row["name"],
            provider=row["provider"],
            created_at=row["created_at"],
        )

    def revoke_session(self, token: str | None, secret: str) -> None:
        if not token:
            return
        data = _verify_blob(token, secret)
        if not data or not isinstance(data.get("jti"), str):
            return
        with self._lock:
            self._conn.execute(
                "UPDATE sessions SET revoked_at = ? WHERE jti = ?",
                (int(time.time()), data["jti"]),
            )
            self._conn.commit()


# ── Google OAuth 2.0 + PKCE (S256) ─────────────────────────────────────────


def build_google_authorize_request(settings: Settings) -> tuple[str, str]:
    """Return (google_authorize_url, signed_oauth_state_cookie)."""
    if not settings.google_oauth_configured:
        raise AuthError("Google Sign-In is not configured on this server.", status_code=503)
    state = secrets.token_urlsafe(24)
    code_verifier = secrets.token_urlsafe(48)
    challenge = _b64e(hashlib.sha256(code_verifier.encode("ascii")).digest())
    signed_cookie = _sign_blob(
        {"state": state, "verifier": code_verifier, "exp": int(time.time()) + 600},
        settings.resolved_auth_secret,
    )
    params = urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": settings.google_redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "access_type": "online",
            "prompt": "select_account",
        }
    )
    return f"https://accounts.google.com/o/oauth2/v2/auth?{params}", signed_cookie


def verify_google_oauth_state(cookie_val: str | None, state_param: str, secret: str) -> str:
    if not cookie_val or not state_param:
        raise AuthError("Missing OAuth state.", status_code=400)
    data = _verify_blob(cookie_val, secret)
    if not data:
        raise AuthError("OAuth state expired or invalid.", status_code=400)
    expected_state = data.get("state")
    verifier = data.get("verifier")
    if (
        not isinstance(expected_state, str)
        or not isinstance(verifier, str)
        or not hmac.compare_digest(expected_state, state_param)
    ):
        raise AuthError("OAuth state mismatch.", status_code=400)
    return verifier


async def exchange_google_code(code: str, code_verifier: str, settings: Settings) -> dict[str, Any]:
    """Exchange Google authorization code + PKCE verifier for verified user info."""
    if not settings.google_oauth_configured:
        raise AuthError("Google Sign-In is not configured on this server.", status_code=503)
    async with httpx.AsyncClient(timeout=20.0) as client:
        token_resp = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": settings.google_redirect_uri,
                "grant_type": "authorization_code",
                "code_verifier": code_verifier,
            },
            headers={"Accept": "application/json"},
        )
        if token_resp.status_code != 200:
            raise AuthError("Google token exchange failed.", status_code=502)
        access_token = token_resp.json().get("access_token")
        if not isinstance(access_token, str) or not access_token:
            raise AuthError("Google did not return an access token.", status_code=502)

        info_resp = await client.get(
            "https://openidconnect.googleapis.com/v1/userinfo",
            headers={"Authorization": f"Bearer {access_token}", "Accept": "application/json"},
        )
        if info_resp.status_code != 200:
            raise AuthError("Failed to fetch Google user profile.", status_code=502)
        info = info_resp.json()
        if not info.get("email_verified") or not info.get("sub") or not info.get("email"):
            raise AuthError("Google account email must be verified.", status_code=403)
        return {
            "sub": str(info["sub"]),
            "email": str(info["email"]),
            "name": str(info.get("name") or info["email"].split("@")[0]),
        }

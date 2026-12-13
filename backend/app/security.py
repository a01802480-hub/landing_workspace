"""Security middleware stack for Protheon.

Layers (registered innermost → outermost in main.py because Starlette wraps LIFO):
1. CORSMiddleware (outermost) — allowlist origins + credentials + preflight.
2. SecurityHeadersMiddleware — CSP, HSTS (in prod), Permissions-Policy, body cap.
3. GatewaySecretMiddleware (optional) — enforces `X-Protheon-Gateway` when
   `GATEWAY_SHARED_SECRET` is configured so direct backend hits are blocked.
4. RateLimitMiddleware — per-client-IP sliding window on `/api/*`.
5. CsrfProtectMiddleware — double-submit-cookie CSRF on every mutating method.
"""
from __future__ import annotations

import hmac
import secrets
import time
from collections import defaultdict

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
CSRF_COOKIE = "protheon_csrf"
CSRF_HEADER = "X-CSRF-Token"
GATEWAY_HEADER = "X-Protheon-Gateway"
_MAX_BODY_BYTES = 5_000_000  # 5 MB cap on request bodies

# Swagger UI needs its CDN + inline assets; everything else gets the strict CSP.
_DOCS_CSP = (
    "default-src 'self' cdn.jsdelivr.net; "
    "script-src 'self' cdn.jsdelivr.net 'unsafe-inline'; "
    "style-src 'self' cdn.jsdelivr.net 'unsafe-inline'; "
    "img-src 'self' data:; connect-src 'self'"
)
_API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, enable_hsts: bool = False) -> None:
        super().__init__(app)
        self.enable_hsts = enable_hsts

    async def dispatch(self, request: Request, call_next):
        content_length = request.headers.get("content-length", "0")
        if content_length.isdigit() and int(content_length) > _MAX_BODY_BYTES:
            return JSONResponse({"detail": "Request body too large."}, status_code=413)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["X-Permitted-Cross-Domain-Policies"] = "none"
        if self.enable_hsts:
            response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
        path = request.url.path
        if path.startswith(("/api/docs", "/api/redoc")):
            response.headers["Content-Security-Policy"] = _DOCS_CSP
        else:
            response.headers["Content-Security-Policy"] = _API_CSP
        return response


class GatewaySecretMiddleware(BaseHTTPMiddleware):
    """Fail-closed origin lock for Edge/BFF proxy deployments.

    When `GATEWAY_SHARED_SECRET` is configured, rejects any `/api/*` request
    (except `/api/health` for load-balancer health probes) that does not
    present the matching `X-Protheon-Gateway` header in constant time.
    """

    def __init__(self, app, shared_secret: str) -> None:
        super().__init__(app)
        self.shared_secret = shared_secret

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if path.startswith("/api") and path != "/api/health" and request.method != "OPTIONS":
            provided = request.headers.get(GATEWAY_HEADER, "")
            if not provided or not hmac.compare_digest(provided, self.shared_secret):
                return JSONResponse({"detail": "Forbidden origin access."}, status_code=403)
        return await call_next(request)


class CsrfProtectMiddleware(BaseHTTPMiddleware):
    """Double-submit-cookie CSRF protection."""

    def __init__(self, app, secure_cookie: bool = False) -> None:
        super().__init__(app)
        self.secure_cookie = secure_cookie

    async def dispatch(self, request: Request, call_next):
        if request.method in SAFE_METHODS:
            response = await call_next(request)
            cookie_token = request.cookies.get(CSRF_COOKIE)
            if not cookie_token:
                cookie_token = secrets.token_urlsafe(32)
                response.set_cookie(
                    CSRF_COOKIE,
                    cookie_token,
                    samesite="lax",
                    httponly=False,  # JS reads it to echo in X-CSRF-Token
                    secure=self.secure_cookie,
                    max_age=86400,
                )
            return response

        cookie_token = request.cookies.get(CSRF_COOKIE, "")
        header_token = request.headers.get(CSRF_HEADER, "")
        if not cookie_token or not hmac.compare_digest(cookie_token, header_token):
            return JSONResponse({"detail": "Missing or invalid CSRF token."}, status_code=403)
        return await call_next(request)


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Simple per-client-IP sliding-window limiter, scoped to /api."""

    def __init__(self, app, per_minute: int = 120, trust_proxy: bool = False) -> None:
        super().__init__(app)
        self.per_minute = per_minute
        self.trust_proxy = trust_proxy
        self._hits: defaultdict[str, list[float]] = defaultdict(list)

    def _client(self, request: Request) -> str:
        if self.trust_proxy:
            fwd = request.headers.get("x-forwarded-for")
            if fwd:
                return fwd.split(",")[0].strip()
        return request.client.host if request.client else "unknown"

    async def dispatch(self, request: Request, call_next):
        if request.url.path.startswith("/api"):
            now = time.monotonic()
            client = self._client(request)
            hits = [t for t in self._hits[client] if now - t < 60.0]
            self._hits[client] = hits
            if len(hits) >= self.per_minute:
                return JSONResponse({"detail": "Rate limit exceeded. Retry shortly."}, status_code=429)
            hits.append(now)
        return await call_next(request)


class AuthBruteForceGuard:
    """Sliding-window brute-force limiter for login & registration endpoints."""

    def __init__(self, max_attempts: int = 10, window_seconds: float = 300.0) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._attempts: defaultdict[str, list[float]] = defaultdict(list)

    def check_allowed(self, key: str) -> bool:
        now = time.monotonic()
        recent = [t for t in self._attempts[key] if now - t < self.window_seconds]
        self._attempts[key] = recent
        return len(recent) < self.max_attempts

    def record_failure(self, key: str) -> None:
        now = time.monotonic()
        recent = [t for t in self._attempts[key] if now - t < self.window_seconds]
        recent.append(now)
        self._attempts[key] = recent

    def reset(self, key: str) -> None:
        self._attempts.pop(key, None)

"""Protheon FastAPI application.

Run:  python -m uvicorn app.main:app --reload --port 8000
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.requests import Request

from .config import Settings, get_settings
from .routes import alignment, auth, biophysics, comparative, crispr, dag, dna, ingest, nextflow, structure, variants
from .security import (
    AuthBruteForceGuard,
    CsrfProtectMiddleware,
    GatewaySecretMiddleware,
    RateLimitMiddleware,
    SecurityHeadersMiddleware,
)
from .services.auth import AuthStore


def create_app(settings: Settings | None = None) -> FastAPI:
    s = settings or get_settings()
    # Fail closed at boot if required secrets are missing/weak.
    _ = s.resolved_auth_secret
    gateway_secret = s.resolved_gateway_secret

    app = FastAPI(
        title="Protheon API",
        description="Protein sequence alignment, structural analysis and variant impact prediction.",
        version="0.2.0",
        # Hide interactive OpenAPI schema in production to prevent route enumeration.
        docs_url=None if s.is_production else "/api/docs",
        redoc_url=None,
        openapi_url=None if s.is_production else "/api/openapi.json",
    )
    app.state.settings = s
    app.state.auth_store = AuthStore(s.auth_db_path)
    app.state.auth_guard = AuthBruteForceGuard()

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
        """Fail closed WITHOUT echoing hostile input back into the response body."""
        errors = [
            {"loc": ".".join(str(p) for p in e.get("loc", [])), "msg": e.get("msg", "invalid value")}
            for e in exc.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": "Validation failed.", "errors": errors})

    # Starlette applies `add_middleware` in LIFO order (last added = outermost).
    # Register inner layers first and CORSMiddleware last so preflights are
    # answered before CSRF/rate-limiting and 403/413/429 responses still carry
    # CORS headers.
    app.add_middleware(CsrfProtectMiddleware, secure_cookie=s.is_cookie_secure)
    app.add_middleware(RateLimitMiddleware, per_minute=s.rate_limit_per_minute, trust_proxy=s.trust_proxy)
    if gateway_secret:
        app.add_middleware(GatewaySecretMiddleware, shared_secret=gateway_secret)
    app.add_middleware(SecurityHeadersMiddleware, enable_hsts=s.is_production)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["Content-Type", "X-CSRF-Token"],
        allow_private_network=True,
    )

    for module in (alignment, auth, biophysics, comparative, crispr, dag, dna, ingest, nextflow, structure, variants):
        app.include_router(module.router, prefix="/api")

    @app.get("/api/health")
    async def health() -> dict:
        return {"status": "ok", "version": "0.2.0", "services": s.configured_services}

    return app


app = create_app()

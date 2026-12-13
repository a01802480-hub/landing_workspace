"""Authentication routes — register, login, logout, session check, and Google OAuth 2.0."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from ..config import Settings
from ..security import AuthBruteForceGuard
from ..services import auth as auth_svc

router = APIRouter(tags=["auth"])


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=10, max_length=128)
    accepted_terms: bool


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=128)


def _deps(request: Request) -> tuple[Settings, auth_svc.AuthStore, AuthBruteForceGuard]:
    return (
        request.app.state.settings,
        request.app.state.auth_store,
        request.app.state.auth_guard,
    )


def _client_ip(request: Request, settings: Settings) -> str:
    if settings.trust_proxy:
        fwd = request.headers.get("x-forwarded-for")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _set_session_cookie(response: Response, token: str, settings: Settings) -> None:
    response.set_cookie(
        auth_svc.SESSION_COOKIE,
        token,
        httponly=True,
        samesite="lax",
        secure=settings.is_cookie_secure,
        max_age=settings.session_ttl_seconds,
        path="/",
    )


@router.get("/auth/config")
async def auth_config(request: Request) -> dict:
    settings, _, _ = _deps(request)
    return {
        "google_enabled": settings.google_oauth_configured,
        "password_min_length": 10,
    }


@router.get("/auth/me")
async def auth_me(request: Request) -> dict:
    settings, store, _ = _deps(request)
    token = request.cookies.get(auth_svc.SESSION_COOKIE)
    user = store.verify_session(token, settings.resolved_auth_secret)
    if user is None:
        return {"authenticated": False, "user": None}
    return {"authenticated": True, "user": user.to_public()}


@router.post("/auth/register")
async def auth_register(payload: RegisterRequest, request: Request, response: Response) -> dict:
    settings, store, guard = _deps(request)
    ip_key = f"reg:{_client_ip(request, settings)}"
    if not guard.check_allowed(ip_key):
        raise HTTPException(status_code=429, detail="Too many registration attempts. Try again shortly.")
    if not payload.accepted_terms:
        raise HTTPException(status_code=422, detail="You must accept the Terms & Research Disclaimer to continue.")
    try:
        user = store.register_password_user(payload.email, payload.name, payload.password)
    except auth_svc.AuthError as exc:
        guard.record_failure(ip_key)
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    token = store.create_session(user.id, settings.resolved_auth_secret, settings.session_ttl_seconds)
    _set_session_cookie(response, token, settings)
    return {"authenticated": True, "user": user.to_public()}


@router.post("/auth/login")
async def auth_login(payload: LoginRequest, request: Request, response: Response) -> dict:
    settings, store, guard = _deps(request)
    ip = _client_ip(request, settings)
    key = f"login:{ip}:{payload.email.strip().lower()}"
    if not guard.check_allowed(key):
        raise HTTPException(status_code=429, detail="Too many login attempts. Please wait a few minutes.")

    user = store.authenticate_password(payload.email, payload.password)
    if user is None:
        guard.record_failure(key)
        # Constant generic message — prevents account enumeration.
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    guard.reset(key)
    token = store.create_session(user.id, settings.resolved_auth_secret, settings.session_ttl_seconds)
    _set_session_cookie(response, token, settings)
    return {"authenticated": True, "user": user.to_public()}


@router.post("/auth/logout")
async def auth_logout(request: Request, response: Response) -> dict:
    settings, store, _ = _deps(request)
    token = request.cookies.get(auth_svc.SESSION_COOKIE)
    store.revoke_session(token, settings.resolved_auth_secret)
    response.delete_cookie(auth_svc.SESSION_COOKIE, path="/")
    return {"authenticated": False, "user": None}


@router.get("/auth/google/start")
async def google_start(request: Request) -> RedirectResponse:
    settings, _, _ = _deps(request)
    try:
        authorize_url, signed_state = auth_svc.build_google_authorize_request(settings)
    except auth_svc.AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    resp = RedirectResponse(url=authorize_url, status_code=302)
    resp.set_cookie(
        auth_svc.OAUTH_STATE_COOKIE,
        signed_state,
        httponly=True,
        samesite="lax",
        secure=settings.is_cookie_secure,
        max_age=600,
        path="/api/auth/google",
    )
    return resp


@router.get("/auth/google/callback")
async def google_callback(
    request: Request,
    code: str = Query(min_length=4, max_length=2048),
    state: str = Query(min_length=8, max_length=256),
) -> RedirectResponse:
    settings, store, _ = _deps(request)
    try:
        verifier = auth_svc.verify_google_oauth_state(
            request.cookies.get(auth_svc.OAUTH_STATE_COOKIE),
            state,
            settings.resolved_auth_secret,
        )
        profile = await auth_svc.exchange_google_code(code, verifier, settings)
        user = store.upsert_google_user(profile["sub"], profile["email"], profile["name"])
    except auth_svc.AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    token = store.create_session(user.id, settings.resolved_auth_secret, settings.session_ttl_seconds)
    redirect = RedirectResponse(url=f"{settings.frontend_base_url.rstrip('/')}/workspace", status_code=302)
    _set_session_cookie(redirect, token, settings)
    redirect.delete_cookie(auth_svc.OAUTH_STATE_COOKIE, path="/api/auth/google")
    return redirect

"""Protheon backend configuration.

Every secret lives here and is injected from `backend/.env` at boot time.
Nothing in this module is ever returned to the client — `/api/health`
reports only *which* integrations are configured, never key material.
"""
from __future__ import annotations

import secrets
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

# Process-local ephemeral key used ONLY in non-production dev when AUTH_SECRET_KEY
# is unset (never a hardcoded static string). Production fails closed if unset.
_DEV_EPHEMERAL_SECRET = secrets.token_urlsafe(48)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # ── Public data services (keyless, safe URLs) ──────────────────────────
    uniprot_base_url: str = "https://rest.uniprot.org"
    ensembl_base_url: str = "https://rest.ensembl.org"
    interpro_base_url: str = "https://www.ebi.ac.uk/interpro/api"
    alphamissense_base_url: str = "https://alphamissense.hegelab.org"
    alphafold_base_url: str = "https://alphafold.ebi.ac.uk/api"
    entrez_base_url: str = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
    chopchop_base_url: str | None = None
    crispr_p_base_url: str | None = None
    nextflow_tower_url: str | None = None
    nextflow_tower_token: str | None = None

    # ── Optional credentials (server-side only — NEVER send to the client) ──
    ensembl_api_key: str | None = None
    entrez_api_key: str | None = None
    anthropic_api_key: str | None = None
    pinecone_api_key: str | None = None
    pinecone_environment: str | None = None

    # ── Authentication, Google OAuth & Cybersecurity (server-side only) ────
    environment: str = "development"  # "development" | "production"
    cookie_secure: bool = False
    auth_secret_key: str | None = None
    auth_db_path: str = "data/protheon_auth.db"
    session_ttl_seconds: int = 86400 * 7  # 7 days
    google_client_id: str | None = None
    google_client_secret: str | None = None
    # Routes through the same-origin frontend/edge `/api/*` proxy so the real
    # backend port/hostname is never exposed to browsers or OAuth callbacks.
    google_redirect_uri: str = "http://localhost:3000/api/auth/google/callback"
    frontend_base_url: str = "http://localhost:3000"
    # Optional Edge/BFF shared secret — when set, every /api/* request (except
    # /api/health) must carry `X-Protheon-Gateway: <secret>` so direct hits to
    # the backend origin are rejected with HTTP 403.
    gateway_shared_secret: str | None = None
    # When True, refuse to boot unless GATEWAY_SHARED_SECRET (>= 32 chars) is set.
    require_gateway_secret: bool = False

    # ── Application behaviour ───────────────────────────────────────────────
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    ortholog_species: str = "balaenoptera_musculus,balaenoptera_acutorostrata,physeter_catodon"
    rate_limit_per_minute: int = 120
    request_timeout_s: float = 25.0
    ensembl_timeout_s: float = 120.0
    variant_timeout_s: float = 180.0
    alphafold_timeout_s: float = 120.0
    pae_max_residues: int = 3000
    pae_display_size: int = 200
    trust_proxy: bool = False

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() == "production"

    @property
    def is_cookie_secure(self) -> bool:
        return self.cookie_secure or self.is_production

    @property
    def resolved_auth_secret(self) -> str:
        """Return signing secret; fail closed in production if missing or weak."""
        if self.auth_secret_key and len(self.auth_secret_key) >= 32:
            return self.auth_secret_key
        if self.is_production:
            raise RuntimeError(
                "AUTH_SECRET_KEY (>= 32 characters) must be configured when ENVIRONMENT=production."
            )
        return _DEV_EPHEMERAL_SECRET

    @property
    def resolved_gateway_secret(self) -> str | None:
        """Validate optional origin-lock secret; fail closed if required."""
        if self.require_gateway_secret:
            if not self.gateway_shared_secret or len(self.gateway_shared_secret) < 32:
                raise RuntimeError(
                    "GATEWAY_SHARED_SECRET (>= 32 characters) is required when REQUIRE_GATEWAY_SECRET=true."
                )
        return self.gateway_shared_secret

    @property
    def google_oauth_configured(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def ortholog_species_list(self) -> list[str]:
        return [o.strip() for o in self.ortholog_species.split(",") if o.strip()]

    @property
    def configured_services(self) -> dict[str, bool]:
        """Which integrations are usable. Booleans only — never key values."""
        return {
            "uniprot": True,
            "ensembl": True,
            "interpro": True,
            "alphamissense": True,
            "alphafold": True,
            "vep_sift": True,
            "entrez": True,
            "auth": True,
            "google_oauth": self.google_oauth_configured,
            "gateway_lock": bool(self.gateway_shared_secret),
            "agentic_llm": self.anthropic_api_key is not None,
            "vector_store": self.pinecone_api_key is not None,
            "chopchop": self.chopchop_base_url is not None,
            "crispr_p": self.crispr_p_base_url is not None,
            "nextflow_tower": bool(self.nextflow_tower_url and self.nextflow_tower_token),
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()

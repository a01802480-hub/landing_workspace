/**
 * Cloudflare Pages Function — Same-Origin Edge BFF Proxy (`/api/*`).
 *
 * Keeps the FastAPI backend completely hidden from the public internet:
 *  - Browser calls same-origin `https://app.yourdomain.com/api/*`
 *  - This edge function forwards server-side to private `env.BACKEND_ORIGIN`
 *  - Strips any client-spoofed gateway/forwarding headers and injects the
 *    server-only `X-Protheon-Gateway` secret verified by `GatewaySecretMiddleware`
 *  - Supports JSON, multipart uploads, raw PDB text, SSE streams (`/dag/runs/{id}/stream`),
 *    and `302` Google OAuth redirects without exposing backend origin headers.
 *
 * Required Cloudflare Pages encrypted secrets:
 *  - BACKEND_ORIGIN        (e.g. private Cloudflare Tunnel or internal FastAPI URL)
 *  - GATEWAY_SHARED_SECRET (matching backend `GATEWAY_SHARED_SECRET`, >= 32 chars)
 */

interface EdgeEnv {
  BACKEND_ORIGIN?: string;
  GATEWAY_SHARED_SECRET?: string;
}

interface PagesContext {
  request: Request;
  env: EdgeEnv;
}

const STRIP_REQUEST_HEADERS = [
  "host",
  "x-protheon-gateway",
  "x-forwarded-for",
  "x-real-ip",
  "cf-connecting-ip",
];

const STRIP_RESPONSE_HEADERS = [
  "server",
  "x-powered-by",
  "via",
];

const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"]);

function jsonError(detail: string, status: number): Response {
  return new Response(JSON.stringify({ detail }), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!ALLOWED_METHODS.has(request.method)) {
    return jsonError("Method not allowed.", 405);
  }

  const origin = env.BACKEND_ORIGIN?.trim().replace(/\/$/, "");
  if (!origin) {
    return jsonError("API gateway is not configured.", 503);
  }

  const incomingUrl = new URL(request.url);
  if (!incomingUrl.pathname.startsWith("/api/") && incomingUrl.pathname !== "/api") {
    return jsonError("Not found.", 404);
  }

  // Reject path traversal attempts before constructing the upstream URL.
  if (incomingUrl.pathname.includes("..") || incomingUrl.pathname.includes("\\")) {
    return jsonError("Invalid API path.", 400);
  }

  const upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, origin);

  const upstreamHeaders = new Headers(request.headers);
  for (const h of STRIP_REQUEST_HEADERS) {
    upstreamHeaders.delete(h);
  }

  // Forward the verified Cloudflare client IP for backend rate-limiting (TRUST_PROXY=true).
  const clientIp = request.headers.get("cf-connecting-ip");
  if (clientIp) {
    upstreamHeaders.set("X-Forwarded-For", clientIp);
  }
  upstreamHeaders.set("X-Forwarded-Proto", incomingUrl.protocol.replace(":", ""));
  upstreamHeaders.set("X-Forwarded-Host", incomingUrl.host);

  // Inject the origin-lock shared secret so FastAPI accepts only proxied traffic.
  if (env.GATEWAY_SHARED_SECRET) {
    upstreamHeaders.set("X-Protheon-Gateway", env.GATEWAY_SHARED_SECRET);
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  let upstreamResp: Response;
  try {
    upstreamResp = await fetch(
      new Request(upstreamUrl.toString(), {
        method: request.method,
        headers: upstreamHeaders,
        body: hasBody ? request.body : undefined,
        // Preserve 302 redirects (e.g. Google OAuth start/callback) for the browser.
        redirect: "manual",
      }),
    );
  } catch {
    // Fail closed with a fixed message — never leak internal backend hostname/IP.
    return jsonError("Upstream service unavailable.", 502);
  }

  const respHeaders = new Headers(upstreamResp.headers);
  for (const h of STRIP_RESPONSE_HEADERS) {
    respHeaders.delete(h);
  }

  return new Response(upstreamResp.body, {
    status: upstreamResp.status,
    statusText: upstreamResp.statusText,
    headers: respHeaders,
  });
}

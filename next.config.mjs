import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/**
 * Phase-aware Next.js config:
 *  - Development (`next dev`): proxies same-origin `/api/*` server-side to
 *    `BACKEND_ORIGIN` (default `http://127.0.0.1:8000`) so the browser never
 *    sees or calls the backend port directly.
 *  - Production (`next build`): emits a pure static export (`out/`) paired with
 *    the Cloudflare Pages Function at `functions/api/[[path]].ts` which proxies
 *    `/api/*` to the private backend with `X-Protheon-Gateway`.
 */
export default function createNextConfig(phase) {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  const backendOrigin = (process.env.BACKEND_ORIGIN ?? "http://127.0.0.1:8000").replace(/\/$/, "");

  /** @type {import('next').NextConfig} */
  const nextConfig = {
    reactStrictMode: true,
    // 3dmol ships CommonJS/UMD internals — transpile it so the app-router
    // build can consume it. seqviz and @xyflow/react are ESM and need none.
    transpilePackages: ["3dmol"],
  };

  if (isDev) {
    nextConfig.rewrites = async () => [
      {
        source: "/api/:path*",
        destination: `${backendOrigin}/api/:path*`,
      },
    ];
  } else {
    nextConfig.output = "export";
  }

  return nextConfig;
}

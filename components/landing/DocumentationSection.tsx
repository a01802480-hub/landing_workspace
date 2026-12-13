"use client";

/**
 * DocumentationSection — complete, accurate, tabbed product & technical
 * documentation grounded directly in the live Protheon architecture.
 */
import { useState } from "react";
import { BookOpen, Code2, ShieldCheck, Terminal } from "lucide-react";

type DocTab = "guide" | "api" | "security" | "deploy";

const API_GROUPS = [
  {
    group: "Auth & Identity",
    endpoints: [
      { method: "POST", path: "/api/auth/register · /login · /logout", desc: "scrypt password auth, brute-force lockout & HttpOnly revoked sessions" },
      { method: "GET", path: "/api/auth/me · /config", desc: "Active authenticated user & enabled OAuth provider config" },
      { method: "GET", path: "/api/auth/google/start · /callback", desc: "Google OAuth 2.0 with state CSRF cookie & PKCE S256" },
    ],
  },
  {
    group: "Structure & 3D",
    endpoints: [
      { method: "GET", path: "/api/structure/catalog", desc: "Curated PDB presets (1X9N LIG1, 8RUC RuBisCO)" },
      { method: "GET", path: "/api/structure/rcsb/{pdb_id}", desc: "Parsed Cα trace, active sites, metals & writhe" },
      { method: "GET", path: "/api/structure/alphafold/{uniprot}", desc: "AlphaFold trace, metadata & full-chain pLDDT" },
      { method: "GET", path: "/api/structure/alphafold/{uniprot}/confidence", desc: "Validated & mean-pooled PAE matrix (≤200×200)" },
      { method: "GET", path: "/api/structure/{pdb|alphafold}/{id}/file", desc: "Verbatim raw PDB text (≤64 MB, 24 h cached)" },
    ],
  },
  {
    group: "DNA, RNA & Enzymes",
    endpoints: [
      { method: "GET", path: "/api/dna/registry/{accession}", desc: "NIH NCBI Entrez GenBank record, features & sites" },
      { method: "GET", path: "/api/dna/enzymes", desc: "Restriction enzyme recognition motifs & cut offsets" },
      { method: "GET", path: "/api/dna/digest/{accession}", desc: "Circular/linear restriction fragment sizing" },
      { method: "POST", path: "/api/dna/ingest", desc: "Server-side GenBank/FASTA upload parser (≤5 MB)" },
    ],
  },
  {
    group: "CRISPR, DAG Workflows & Pipelines",
    endpoints: [
      { method: "POST / GET", path: "/api/crispr/design[/{job_id}]", desc: "Async CHOPCHOP, CRISPR-GATE & CRISPR-P 2.0 jobs" },
      { method: "POST / GET", path: "/api/dag/runs[/{run_id}]", desc: "Submit & inspect topological workflow DAG runs" },
      { method: "GET", path: "/api/dag/runs/{run_id}/stream", desc: "Server-Sent Events (SSE) live run stream" },
      { method: "GET / POST", path: "/api/nextflow/pipelines · /runs", desc: "Nextflow template catalog, launch & cancel" },
    ],
  },
  {
    group: "Variants, Comparative & Biophysics",
    endpoints: [
      { method: "POST", path: "/api/variants/impact", desc: "Concurrent AlphaFold pLDDT + AlphaMissense + VEP SIFT" },
      { method: "POST / GET", path: "/api/variants/scan[/{job_id}]", desc: "All-substitutions window scan (≤500 positions)" },
      { method: "GET / POST", path: "/api/comparative/search · /msa", desc: "UniProt lookup & EBI Clustal Omega MSA jobs" },
      { method: "POST", path: "/api/alignment/pairwise", desc: "Pure-Python Needleman–Wunsch pairwise aligner" },
      { method: "POST / GET", path: "/api/biophysics/dock · /solvent/{s}", desc: "Empirical ligand docking (ΔG/Kd) & denaturation curves" },
      { method: "GET", path: "/api/ingest/interpro/{accession}", desc: "InterPro functional protein domain architecture" },
    ],
  },
];

export function DocumentationSection() {
  const [tab, setTab] = useState<DocTab>("guide");

  return (
    <section id="documentation" className="mx-auto w-full max-w-6xl px-6 py-24">
      <div className="mb-10 text-center">
        <span className="chip mb-4">DOCUMENTATION</span>
        <h2 className="text-3xl font-semibold tracking-tight text-frost sm:text-4xl">
          Built for clarity, documented end-to-end
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-mist">
          Everything you need to edit DNA/RNA sequences, query live biological databases, integrate
          the 43-endpoint FastAPI backend behind the same-origin API proxy, or deploy Protheon privately.
        </p>

        <div className="mt-7 inline-flex flex-wrap justify-center gap-1.5 rounded-full border border-ink-950/10 bg-white/80 p-1">
          {(
            [
              { id: "guide", label: "Workspace Guide", icon: BookOpen },
              { id: "api", label: "REST & SSE API", icon: Code2 },
              { id: "security", label: "Security & Privacy", icon: ShieldCheck },
              { id: "deploy", label: "Run & Deploy", icon: Terminal },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                  active ? "bg-glow-violet text-white shadow-sm" : "text-mist hover:text-frost"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="glass-card p-6 sm:p-8">
        {tab === "guide" && (
          <div className="grid gap-6 md:grid-cols-2">
            {[
              {
                step: "01",
                title: "Organize Projects & Nested Folders (Left)",
                body: "Use the VS Code-style Explorer on the left to switch projects, create nested folders, add DNA/RNA/Note files, import .gb/.dna/.fa/.csv records via drag-and-drop, and expand sequence files to inspect or jump to annotations.",
              },
              {
                step: "02",
                title: "Edit DNA & RNA Directly in the Center",
                body: "Switch between Linear Map, Circular Map, Classic Dual, and Direct Base Setup. Toggle DNA ↔ RNA (T ↔ U transcription) in one click, and drag or highlight any bases to open the inline Selection & Edit popup showing exact from → to positions and edit deltas.",
              },
              {
                step: "03",
                title: "Search NIH, UniProt/InterPro & Amino Acids (Top)",
                body: "Press Ctrl+K or click the top omnibox to locate amino acids and peptide motifs across all 6 reading frames, fetch GenBank accessions from NCBI Entrez, inspect InterPro protein domains, or embed RCSB/AlphaFold 3D structures.",
              },
              {
                step: "04",
                title: "Launch Minimized Tool Popups on Demand (Right)",
                body: "Workflow Builder, CRISPR Design, 3D Structure, Variant Impact, Comparative MSA, Ligand Docking, and Nextflow Pipelines stay minimized on the far-right rail so your center file stays clear — click to open and minimize anytime without losing state.",
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-ink-950/10 bg-white/85 p-5">
                <span className="stat-num text-gradient text-2xl font-semibold">{item.step}</span>
                <h3 className="mt-2 text-sm font-semibold text-frost">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-mist">{item.body}</p>
              </div>
            ))}
          </div>
        )}

        {tab === "api" && (
          <div className="grid gap-5 lg:grid-cols-2">
            {API_GROUPS.map((g) => (
              <div key={g.group} className="rounded-2xl border border-ink-950/10 bg-white/90 p-4">
                <h3 className="mb-3 text-xs font-semibold tracking-wide text-frost uppercase">{g.group}</h3>
                <ul className="space-y-2">
                  {g.endpoints.map((ep) => (
                    <li key={ep.path} className="border-b border-ink-950/6 pb-2 last:border-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-glow-violet/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-glow-violet">
                          {ep.method}
                        </span>
                        <code className="font-mono text-[11px] text-frost">{ep.path}</code>
                      </div>
                      <p className="mt-1 text-[11px] text-mist">{ep.desc}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {tab === "security" && (
          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                title: "Browser-Local File Parsing",
                body: "Uploaded .gb, .gbk, binary SnapGene .dna, FASTA, and CSV/TSV files are parsed directly in your browser via @teselagen/bio-parsers — proprietary sequences stay local unless you explicitly submit an analysis job.",
              },
              {
                title: "Hidden Backend & Zero Client Secrets",
                body: "The browser calls only same-origin /api/* routes — never a raw backend URL. A server-side Next.js dev proxy and Cloudflare Pages Function (functions/api/[[path]].ts) forward requests to BACKEND_ORIGIN while injecting X-Protheon-Gateway; all secrets stay strictly server-side.",
              },
              {
                title: "Hardened FastAPI & Auth Stack",
                body: "Enforces GatewaySecretMiddleware (fail-closed in prod), outermost CORS allowlisting, HSTS & strict CSP, hidden prod OpenAPI docs, scrypt + HttpOnly sessions, Google OAuth 2.0 PKCE, per-IP & login brute-force rate limits, CSRF double-submit cookies, and Zod validation.",
              },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-ink-950/10 bg-white/90 p-5">
                <h3 className="text-sm font-semibold text-frost">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-mist">{item.body}</p>
              </div>
            ))}
          </div>
        )}

        {tab === "deploy" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-ink-950/10 bg-white/90 p-5">
              <h3 className="text-sm font-semibold text-frost">Local Quick Start</h3>
              <pre className="glass-panel mt-3 overflow-x-auto p-3.5 font-mono text-[11px] leading-6 text-frost">
{`# One-command launcher (loopback API :8000 hidden behind :3000/api/*)
start-all.bat          # Windows
./start-all.sh         # macOS / Linux

# Or manual two-terminal startup
cd backend && pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

BACKEND_ORIGIN=http://127.0.0.1:8000 npm run dev`}
              </pre>
            </div>
            <div className="rounded-2xl border border-ink-950/10 bg-white/90 p-5">
              <h3 className="text-sm font-semibold text-frost">Production Deployment</h3>
              <pre className="glass-panel mt-3 overflow-x-auto p-3.5 font-mono text-[11px] leading-6 text-frost">
{`# Frontend + Edge BFF Proxy (Cloudflare Pages: out/ + functions/api/[[path]].ts)
# Set encrypted Pages secrets BACKEND_ORIGIN & GATEWAY_SHARED_SECRET in dashboard
npm run deploy

# Private FastAPI Backend (hidden behind Cloudflare Tunnel / VPC)
docker build -t protheon-api ./backend
docker run -p 127.0.0.1:8000:8000 -e ENVIRONMENT=production \\
  -e REQUIRE_GATEWAY_SECRET=true -e GATEWAY_SHARED_SECRET=... protheon-api

# Offline test suite (256 tests)
python -m pytest backend/tests -q`}
              </pre>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

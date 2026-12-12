# PROTHEON — Software Manifesto

> **Unified reference for architecture, workspace modules, API contracts, security posture, configuration, testing, and deployment.**
>
> *Research preview: aggregations of public biological annotations and empirical biophysical models are intended for exploratory research and do not constitute clinical interpretation.*

---

## 1. Overview & Architecture

**Protheon** is a web-based bioinformatics workspace combining 3D protein structure analysis, DNA sequence & plasmid engineering, CRISPR sgRNA design, visual DAG workflow execution, Nextflow pipeline monitoring, protein–ligand biophysics, comparative sequence alignment, and variant pathogenicity assessment.

It is structured as a clean two-tier application:

```text
┌────────────────────────────── Browser / Frontend ──────────────────────────────┐
│  Next.js 16 (App Router, static export → out/) · React 19 · TypeScript 5       │
│  Tailwind CSS v4 · Zod · 3Dmol · React Three Fiber / Three.js · SeqViz         │
│  @teselagen/bio-parsers · @xyflow/react · GSAP                                 │
│  Shared state: WorkspaceProvider · ProjectTreeProvider · IdeProvider · DagRuns │
│  API client: lib/api.ts (CSRF bootstrap + Zod validation gate)                 │
│  Env: NEXT_PUBLIC_API_BASE_URL (default http://localhost:8000)                 │
└───────────────────────────────────────┬────────────────────────────────────────┘
                                        │ HTTPS / HTTP + Cookies + SSE
                                        ▼
┌────────────────────────────── FastAPI Backend (:8000) ─────────────────────────┐
│  Middleware (outer → inner):                                                   │
│    CORSMiddleware → SecurityHeadersMiddleware → RateLimitMiddleware            │
│    → CsrfProtectMiddleware                                                     │
│  Routers (/api/*):                                                             │
│    health · structure · dna · crispr · dag · nextflow · biophysics             │
│    comparative · alignment · variants · ingest                                 │
│  Upstream public services (keyless by default, 24 h TTL cached):               │
│    UniProtKB · RCSB PDB · AlphaFold DB · AlphaMissense · Ensembl/VEP           │
│    InterPro · NCBI Entrez · EBI Clustal Omega                                  │
│  Optional server-only integrations (backend/.env):                             │
│    Nextflow Tower · CHOPCHOP · CRISPR-P · Entrez/Ensembl API keys              │
└────────────────────────────────────────────────────────────────────────────────┘
```

### Design & Engineering Principles

1. **Zero-Gravity Clinical UI**: White glass surfaces over a drifting lavender dot-field/aurora backdrop (`components/bits/ClinicalBackdrop.tsx`), respecting `prefers-reduced-motion`.
2. **Crash Isolation**: A root `AppBoundary` (`components/AppBoundary.tsx`) and per-panel `PanelBoundary` wrappers isolate rendering failures so one widget never takes down the workspace.
3. **Strict Validation at Every Boundary**:
   - **Server ingress**: Pydantic v2 regex & length constraints + strict file parsers (`backend/app/parsers.py`). A custom `RequestValidationError` handler fails closed with HTTP 422 without echoing raw user input.
   - **Client egress/ingress**: Every JSON API payload passes through a Zod schema (`lib/validation.ts` or module-local schemas via `apiValidated()`) before reaching React state.
4. **Honest Degradation & Provenance**:
   - Multi-source endpoints (e.g. `/api/variants/impact`, `/api/comparative/gene/{symbol}`) run upstream calls concurrently under deadlines and degrade per-source (`status: "unavailable" | "timeout"`).
   - Simulated or empirical outputs carry explicit provenance (`source: "demo"` vs `"tower"` on Nextflow/DAG runs; empirical scoring notes on docking/solvent models).

---

## 2. Repository Layout

```text
landing_workspace/
├── app/                              # Next.js 16 App Router pages
│   ├── layout.tsx                    # Root layout, metadata, BackgroundField, AppBoundary
│   ├── page.tsx                      # Landing page (Hero, PipelineBand, ToolGrid, SequenceDeck, Footer)
│   ├── globals.css                   # Tailwind v4 @theme tokens & clinical styles
│   └── workspace/
│       ├── layout.tsx                # Unified inverted shell (TopSearchBar, Left Explorer & Inspector, Center Doc, Far-Right Tool Rail + ToolPopupHost)
│       ├── page.tsx                  # Center unified editable DNA/RNA/Note document canvas
│       ├── structure/page.tsx        # 3D structure viewer + pLDDT + PAE/writhe dashboard
│       ├── dna/page.tsx              # Unified DNA/RNA editable document canvas (no duplicate chrome)
│       ├── crispr/page.tsx           # CHOPCHOP / CRISPR-GATE / CRISPR-P 2.0 sgRNA designer & knockout wizard
│       ├── pipelines/page.tsx        # Nextflow catalog, run launcher, step trace & live logs
│       ├── flows/page.tsx            # Full-canvas DAG workflow builder (@xyflow/react) & SSE RunMonitor
│       ├── interactions/page.tsx     # Empirical ligand docking & solvent denaturation + 3D unfolding
│       ├── comparative/page.tsx      # On-demand UniProt search, FASTA input, pairwise NW & Clustal Omega MSA
│       └── variants/page.tsx         # Single-variant impact + bulk window variant scanner
├── components/
│   ├── AppBoundary.tsx               # Root React error boundary
│   ├── antigravity/                  # Motion & card primitives (FloatIn, GlassCard, IsometricTilt, Parallax)
│   ├── bits/                         # Backdrop visuals (Aurora, DotField, ClinicalBackdrop)
│   ├── landing/                      # Landing page sections (Hero, PipelineBand, ToolGrid, SequenceDeck, Footer)
│   ├── three/                        # 3D viewers (HeroScene, MolViewer [3Dmol], ProteinViewer [R3F])
│   ├── flows/                        # FlowCanvas & RunMonitor
│   └── workspace/
│       ├── charts/                   # LineChart, PaeHeatmap, PlddtChart, WritheChart
│       ├── comparative/              # AlignmentViewer, MsaPanel, alignmentStyle
│       ├── crispr/                   # CrisprGateWizard, CrisprToolSwitcher, OffTargetList, PamTrack, SgRnaTable
│       ├── dna/                      # SeqVizViewer (DNA/RNA), LinearMap, CircularMap, SequenceEditor,
│       │                             # PlasmidBuilder, DigestPanel, GelSimulation, FeatureTable, HistoryPanel, SequenceProperties
│       ├── document/                 # UnifiedDocumentCanvas (Google Docs + Benchling editable DNA/RNA file + live embedded blocks)
│       ├── interactions/             # DockingPanel, SolventPanel, UnfoldingViewer, ProteinPicker
│       ├── panels/                   # Panel, PanelBoundary, PanelSkeleton, ScoreCard, StatTile
│       ├── pipelines/                # PipelineCard, PipelineLogViewer, WorkflowStepList
│       ├── sequence/                 # SequenceTrack, PlddtStrip, PlddtLegend
│       ├── shell/                    # TopSearchBar, ProjectExplorerColumn, RightInspectorColumn, RightToolBar, ToolPopupHost,
│       │                             # TabBar, SplitPane, ToolScroll, HealthChip, StatusDot
│       ├── tracks/                   # FeatureTrack
│       └── variants/                 # ConsensusMeter, VariantCards
├── lib/
│   ├── api.ts                        # CSRF-bootstrapping fetch client (`apiRaw`, `apiValidated`)
│   ├── validation.ts                 # Zod runtime schemas for API payloads
│   ├── types.ts                      # Shared domain TypeScript interfaces
│   ├── workspaceStore.tsx            # Shared active DNA/RNA sequence, selection, edit history & resource registry
│   ├── projectTree.tsx               # VS Code-style project, nested folder, file, annotation & document-block tree store
│   ├── ide.tsx                       # Hash-routed unified view, right-column toggles & search highlight state
│   ├── dagContext.tsx                # Shared DAG run list & live status provider
│   ├── dag.ts                        # DAG run submission, SSE stream client (with polling fallback) & cancellation
│   ├── flows.ts                      # Flow canvas graph serialization & persistence
│   ├── resources.ts                  # Client-side file ingestion (.gb, .dna, .fa, .csv/.tsv via @teselagen/bio-parsers)
│   ├── sequences.ts                  # DNA/RNA adapters, conversion, classification, slicing, melting temperature
│   ├── dna.ts / codon.ts / enzymes.ts / plasmid.ts / dataframe.ts / audit.ts
│   ├── crispr.ts / msa.ts / nextflow.ts / variants.ts   # Async job & polling hooks
│   ├── persistence.ts                # Shape-validated localStorage hooks
│   └── export.ts / format.ts / geometry.ts / gsap.ts / motion.ts
├── backend/
│   ├── app/
│   │   ├── main.py                   # FastAPI factory, middleware stack, fail-closed 422 handler, /api/health
│   │   ├── config.py                 # pydantic-settings Settings (loads backend/.env)
│   │   ├── security.py               # SecurityHeadersMiddleware, CsrfProtectMiddleware, RateLimitMiddleware
│   │   ├── cache.py                  # Thread-safe in-memory TTL cache
│   │   ├── parsers.py                # Strict fail-closed FASTA, PDB & GenBank parsers
│   │   ├── align.py                  # Bounded-memory pure-Python Needleman–Wunsch pairwise aligner
│   │   ├── enzymes.py                # Restriction enzyme catalog, circular-aware site scanner & digest math
│   │   ├── writhe.py                 # Gauss-integral backbone writhe & local writhe calculator
│   │   ├── routes/                   # alignment, biophysics, comparative, crispr, dag, dna, ingest, nextflow, schemas, structure, variants
│   │   └── services/                 # alphafold, alphamissense, biophysics, clustal, crispr, dag, ensembl, entrez, interpro, nextflow, uniprot, variantscan, vep
│   ├── tests/                        # Offline pytest suite (security, parsers, alphafold, biophysics, comparative, crispr, dag, dna, msa, structure, variants)
│   ├── Dockerfile                    # Python 3.12-slim container image
│   ├── requirements.txt              # Production Python pins
│   └── requirements-dev.txt          # Production + pytest pins
├── start-all.bat / start-all.sh      # One-step launchers for backend (:8000) + frontend (:3000)
├── run.bat                           # Backend-only Windows launcher
├── package.json                      # Frontend dependencies & build/deploy scripts
├── next.config.mjs                   # Static export (`output: "export"`) + 3dmol transpilation
├── tsconfig.json / postcss.config.mjs / next-env.d.ts
├── AGENTS.md                         # Next.js 16 agent notice (auto-maintained by `next dev`)
└── MANIFESTO.md                      # This document
```

---

## 3. Unified Workspace Architecture & Cross-Tool Connections

Protheon's `/workspace` puts the active editable file front-and-center with an unobstructed Google Docs + VS Code + Benchling layout and minimized on-demand tool popups:

1. **Top Unified Search & Command Bar (`TopSearchBar.tsx`)** — Active editable file title + DNA/RNA badge, `+ New file` button, `HealthChip`, panel/popup toggles (`Explorer`, `Inspector`, `Workflow`, `CRISPR`), and a live 4-mode bio-search dropdown (Amino Acids & Motifs 6-frame scan, NIH GenBank, UniProt & InterPro domains, RCSB PDB / AlphaFold).
2. **Far-Left — VS Code Project Explorer (`ProjectExplorerColumn.tsx`)** — Multi-project switcher, arbitrarily nested folders, creation of DNA/RNA/Note/Folder/Annotation items, drag-and-drop reorganization & `.gb/.dna/.fa/.csv` import, and expandable sequence annotations under each DNA/RNA file.
3. **Left (Collapsible, closed by default) — Sequence Properties & Tools Inspector (`RightInspectorColumn.tsx`)** — `SequenceProperties` (DNA/RNA aware, length, GC%, Tm, selection → CRISPR) and tabbed `Editor | History | Plasmid | Digest` tools, tucked away until toggled so the center stays wide open.
4. **Center — Wide-Open Unified Editable File (`UnifiedDocumentCanvas.tsx`)** — Active DNA/RNA/Note/Dataframe file front and center: 1-click DNA ↔ RNA transcription (`T ↔ U`), Linear/Circular topology, SeqViz/Classic/Direct Base Setup views, live +1 translation strip, inline notes, and optional embedded blocks.
5. **Far-Right — Minimized Tool Rail & Floating Popup Host (`RightToolBar.tsx` + `ToolPopupHost.tsx`)** — Compact icon rail keeping **Workflow Builder**, **CRISPR Design**, **3D Structure**, **Variant Impact**, **Comparative & MSA**, **Ligand Docking**, and **Nextflow Pipelines** minimized as single buttons (plus a `+` launcher popover opening to the left of the rail). Clicking any button opens a keep-alive floating popup window with all designs and functions intact; minimizing preserves state and active DAG runs.

### Shared Client State

| Provider / Store | File | Responsibility |
|---|---|---|
| `WorkspaceProvider` | `lib/workspaceStore.tsx` | Active DNA/RNA sequence, molecule conversion, selection range, SHA-256 edit history & resource registry. |
| `ProjectTreeProvider` | `lib/projectTree.tsx` | Projects, nested folders, files, embedded document blocks & bidirectional sync with `WorkspaceProvider`. |
| `IdeProvider` | `lib/ide.tsx` | Active center view (`document` or full-screen tool), right-column visibility toggles & top-search map highlights. |
| `DagRunsProvider` | `lib/dagContext.tsx` | Polls `/api/dag/runs` and surfaces active run counts/status in `TopSearchBar` and `RightWorkflowDock`. |

### Workspace Tools

1. **Overview (`/workspace`)** — Dashboard (`OverviewTab.tsx`) with live structure catalog summary and quick-launch cards for every workspace tool.
2. **Structure (`/workspace/structure`)** — Multi-tab 3D structure workstation.
   - Loads RCSB PDB entries (`/api/structure/rcsb/{pdb_id}`) and AlphaFold models (`/api/structure/alphafold/{uniprot}`).
   - Dual 3D engine: **3Dmol** (`MolViewer.tsx`, consumes verbatim PDB files from `/api/structure/pdb/{id}/file` and `/api/structure/alphafold/{uniprot}/file` for full-atom cartoons) and **React Three Fiber** (`ProteinViewer.tsx`, instanced Cα spheres / backbone tubes, catalytic site & metal ion markers).
   - Synced panels: full-residue `SequenceTrack`, `PlddtChart`, `PaeHeatmap` (for AlphaFold models via `/api/structure/alphafold/{uniprot}/confidence`, mean-pooled ≤200×200 with CSV export), and `WritheChart` (local Gauss-integral backbone writhe).
3. **DNA (`/workspace/dna`)** — Benchling/SnapGene-style sequence & plasmid canvas.
   - Loads GenBank records via `/api/dna/registry/{accession}` (default `J01749` pBR322) and restriction enzyme definitions via `/api/dna/enzymes`.
   - In-browser file ingestion (`FileDropzone.tsx` + `lib/resources.ts` via `@teselagen/bio-parsers`) parses `.gb`, `.gbk`, `.dna` (binary SnapGene), `.fa/.fasta`, and `.csv/.tsv` locally and adds them to the global `ResourceSidebar`.
   - Views: `SeqVizViewer` (linear / circular / both) or classic `LinearMap` / `CircularMap`.
   - Side panels: `SequenceEditor` (live mutations/insertions/deletions), `HistoryPanel` (audit log), `PlasmidBuilder` (construct assembly), and `DigestPanel` (in-silico restriction digest + `GelSimulation`).
   - Selection syncs workspace-wide to CRISPR and Flow builder.
4. **CRISPR Design (`/workspace/crispr`)** — Unified workflow for **CHOPCHOP**, **CRISPR-GATE**, and **CRISPR-P 2.0**.
   - Pulls sequence & optional region from `WorkspaceProvider` (or `/api/dna/registry/J01749` / manual paste).
   - Submits async jobs to `POST /api/crispr/design` and polls `GET /api/crispr/design/{job_id}` (`lib/crispr.ts`).
   - Renders `PamTrack`, `SgRnaTable`, `OffTargetList`, and `CrisprGateWizard` (exports knockout plans directly to `/workspace/pipelines` via URL query params).
5. **Pipelines (`/workspace/pipelines`)** — Nextflow template catalog & run monitor (`lib/nextflow.ts`).
   - Loads templates (`GET /api/nextflow/pipelines`), launches runs (`POST /api/nextflow/runs`), lists runs (`GET /api/nextflow/runs`), polls live step trace + log tail (`GET /api/nextflow/runs/{id}`), and cancels active runs (`POST /api/nextflow/runs/{id}/cancel`).
   - Accepts prefilled parameters from the CRISPR knockout wizard (`?run=&guides=&target=`).
6. **Flow Builder (`/workspace/flows`)** — Visual node-based DAG canvas (`@xyflow/react`, `FlowCanvas.tsx`).
   - Connects Input nodes (workspace sequence, uploaded FASTA, or CSV/TSV dataframe dragged from `ResourceSidebar`) → Tool nodes (CHOPCHOP, CRISPR-GATE, CRISPR-P 2.0) → Compute nodes (Nextflow pipelines).
   - Executes graphs via `POST /api/dag/runs`, streams live node events over SSE (`GET /api/dag/runs/{id}/stream`, with automatic polling fallback to `GET /api/dag/runs/{id}`), and supports cooperative cancellation (`POST /api/dag/runs/{id}/cancel`).
7. **Interactions (`/workspace/interactions`)** — Biophysical modeling workbench.
   - **Ligand Docking** (`DockingPanel.tsx`): `POST /api/biophysics/dock` scores aspirin, ibuprofen, caffeine, or warfarin against an RCSB PDB structure (empirical Vina-like ΔG, derived Kd, pocket centroid, H-bond / VdW / clash contact table).
   - **Solvent Denaturation** (`SolventPanel.tsx` + `UnfoldingViewer.tsx`): `GET /api/biophysics/solvent/{solvent}?temperature_c=...` computes dielectric & linear-extrapolation unfolding curves coupled to a 3D unfolding visualizer pulling raw PDB/AlphaFold coordinates.
8. **Comparative (`/workspace/comparative`)** — On-demand sequence comparison workbench.
   - Live UniProt search (`GET /api/comparative/search?q=...`) or pasted FASTA (`parseFasta`).
   - Instant Needleman–Wunsch pairwise alignment (`POST /api/alignment/pairwise`) rendered in `AlignmentViewer`.
   - Async Clustal Omega multi-sequence alignment (`POST /api/comparative/msa` → poll `GET /api/comparative/msa/{job_id}`) rendered in `MsaPanel`.
9. **Variants (`/workspace/variants`)** — Pathogenicity & structural impact workbench.
   - **Single Variant**: `POST /api/variants/impact` concurrently queries AlphaFold pLDDT, AlphaMissense, and Ensembl VEP (SIFT + PolyPhen), paired with a full-chain `PlddtStrip` (`/api/structure/alphafold/{uniprot}?full=true`) and `ConsensusMeter`.
   - **Bulk Window Scan**: `POST /api/variants/scan` → polls `GET /api/variants/scan/{job_id}` (`lib/variants.ts`) over up to 500 positions with streaming partial results and per-position filtering.

---

## 4. Backend API Reference

All routes are mounted under `/api` in `backend/app/main.py`. Interactive OpenAPI documentation is served at `GET /api/docs` and `GET /api/openapi.json`.

| Group | Method | Endpoint | Purpose | Primary Frontend Caller |
|---|---|---|---|---|
| **Health** | `GET` | `/api/health` | Service availability booleans (never secrets) & CSRF cookie bootstrap | `HealthChip.tsx`, `lib/api.ts` |
| **Structure** | `GET` | `/api/structure/catalog` | Curated structure catalog (`1X9N` LIG1, `8RUC` RuBisCO) | `structure/page.tsx`, `OverviewTab.tsx` |
| | `GET` | `/api/structure/rcsb/{pdb_id}` | Parsed Cα trace, active sites, metals, secondary structure & writhe | `structure/page.tsx` |
| | `GET` | `/api/structure/alphafold/{uniprot}` | AlphaFold Cα trace (`?full=true` optional), metadata, `residues_full` & `pae_available` | `structure/page.tsx`, `variants/page.tsx` |
| | `GET` | `/api/structure/alphafold/{uniprot}/confidence` | Validated & mean-pooled PAE matrix (≤200×200) | `structure/page.tsx` |
| | `GET` | `/api/structure/pdb/{pdb_id}/file` | Verbatim raw RCSB PDB text (`text/plain`, ≤64 MB, 24 h cache) | `MolViewer.tsx`, `UnfoldingViewer.tsx` |
| | `GET` | `/api/structure/alphafold/{uniprot}/file` | Verbatim raw AlphaFold PDB text (`text/plain`, ≤64 MB, 24 h cache) | `MolViewer.tsx`, `UnfoldingViewer.tsx` |
| **DNA** | `GET` | `/api/dna/enzymes` | Restriction enzyme recognition-site dictionary | `lib/enzymes.ts` |
| | `GET` | `/api/dna/registry/{accession}` | NCBI Entrez GenBank record parsed with features & restriction sites | `dna/page.tsx`, `crispr/page.tsx` |
| | `GET` | `/api/dna/digest/{accession}` | Server-side restriction digest fragment sizes (`?enzymes=...`) | REST API (client computes locally via `lib/dna.ts`) |
| | `POST` | `/api/dna/ingest` | Server-side GenBank/FASTA upload parser (multipart, ≤5 MB) | REST API (client parses locally via `FileDropzone`) |
| **CRISPR** | `POST` | `/api/crispr/design` | Queue sgRNA design job (`chopchop`, `crispr_gate`, `crispr_p`, optional region) | `lib/crispr.ts` |
| | `GET` | `/api/crispr/design/{job_id}` | Poll guide-design status and ranked `SgRna[]` results | `lib/crispr.ts` |
| **DAG Flows** | `POST` | `/api/dag/runs` | Validate and start a DAG workflow graph (input/tool/compute nodes) | `lib/dag.ts` |
| | `GET` | `/api/dag/runs` | List recent DAG runs | `lib/dag.ts`, `lib/dagContext.tsx` |
| | `GET` | `/api/dag/runs/{run_id}` | Snapshot of DAG run and per-node statuses | `lib/dag.ts` |
| | `GET` | `/api/dag/runs/{run_id}/stream` | Server-Sent Events (SSE) progress stream (supports `Last-Event-ID` replay) | `lib/dag.ts` |
| | `POST` | `/api/dag/runs/{run_id}/cancel` | Cooperatively cancel an active DAG run | `lib/dag.ts` |
| **Nextflow** | `GET` | `/api/nextflow/pipelines` | Pipeline template catalog & parameter schemas | `lib/nextflow.ts` |
| | `POST` | `/api/nextflow/runs` | Launch a Nextflow run (Tower or badged `demo` simulator) | `lib/nextflow.ts` |
| | `GET` | `/api/nextflow/runs` | List recent pipeline runs | `lib/nextflow.ts` |
| | `GET` | `/api/nextflow/runs/{run_id}` | Live run status, process steps & log tail | `lib/nextflow.ts` |
| | `POST` | `/api/nextflow/runs/{run_id}/cancel` | Cancel an active pipeline run | `lib/nextflow.ts` |
| **Biophysics** | `POST` | `/api/biophysics/dock` | Empirical ligand docking (`aspirin`, `ibuprofen`, `caffeine`, `warfarin`) | `DockingPanel.tsx` |
| | `GET` | `/api/biophysics/solvent/{solvent}` | Solvent dielectric & denaturation curves (`?temperature_c=`) | `SolventPanel.tsx` |
| **Comparative** | `GET` | `/api/comparative/search` | Live UniProt lookup by accession or gene symbol (seq capped at 2000 aa) | `comparative/page.tsx` |
| | `POST` | `/api/comparative/msa` | Submit Clustal Omega multi-sequence alignment job (2–50 seqs) | `lib/msa.ts` |
| | `GET` | `/api/comparative/msa/{job_id}` | Poll Clustal Omega alignment status, consensus, conservation & identity matrix | `lib/msa.ts` |
| | `GET` | `/api/comparative/gene/{symbol}` | Aggregated human UniProt + Ensembl cetacean ortholog + InterPro domains | REST API |
| **Alignment** | `POST` | `/api/alignment/pairwise` | Local pure-Python Needleman–Wunsch pairwise alignment (≤2000 residues) | `comparative/page.tsx` |
| **Variants** | `POST` | `/api/variants/impact` | Concurrent AlphaFold pLDDT + AlphaMissense + Ensembl VEP (SIFT/PolyPhen) | `variants/page.tsx` |
| | `POST` | `/api/variants/scan` | Start all-substitutions bulk scan over a window (≤500 positions) | `lib/variants.ts` |
| | `GET` | `/api/variants/scan/{job_id}` | Poll streaming partial/final bulk scan results | `lib/variants.ts` |
| **Ingest** | `GET` | `/api/ingest/uniprot/{accession}` | Direct UniProtKB entry fetch | REST API |
| | `GET` | `/api/ingest/ensembl/orthologs` | Direct Ensembl homology lookup (`?gene=&species=`) | REST API |
| | `GET` | `/api/ingest/interpro/{accession}` | Direct InterPro domain architecture lookup | REST API |

---

## 5. Security, Validation & Credentials Posture

### Middleware Stack (`backend/app/main.py` & `backend/app/security.py`)

Starlette applies `app.add_middleware()` in LIFO order (last registered = outermost). The active execution order for every incoming request is:

1. **`CORSMiddleware` (outermost)** — Enforces `CORS_ORIGINS` allowlist (`allow_credentials=True`, `allow_private_network=True`, headers `Content-Type`, `X-CSRF-Token`). Answers `OPTIONS` preflights directly and guarantees CORS headers are attached even to 403/413/429 error responses.
2. **`SecurityHeadersMiddleware`** — Enforces a 5 MB `Content-Length` body cap (HTTP 413) and attaches `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, and strict `Content-Security-Policy` (`default-src 'none'` on API endpoints; Swagger CDN policy only on `/api/docs` and `/api/redoc`).
3. **`RateLimitMiddleware`** — Per-client-IP sliding-window rate limiter on `/api/*` (default `120` requests/minute; respects `X-Forwarded-For` only when `TRUST_PROXY=true`).
4. **`CsrfProtectMiddleware`** — Double-submit cookie protection (`protheon_csrf`, `SameSite=Lax`, `httponly=False`, 24 h max-age). Safe methods (`GET`, `HEAD`, `OPTIONS`) mint the cookie if absent; mutating methods require an exact constant-time match (`hmac.compare_digest`) in `X-CSRF-Token`. On the frontend, `lib/api.ts` automatically bootstraps the cookie via `GET /api/health` before a mutating request when missing and retries once on a 403 mismatch.

### Input Validation & Upstream Safety

- All path/query/body identifiers (PDB IDs, UniProt accessions, GenBank accessions, gene symbols, job/run/node IDs, sequences) are strictly regex- and length-validated before reaching any upstream URL or parser.
- Raw upstream error bodies are never echoed downstream; `RequestValidationError` returns only parameter paths and fixed validation messages (no reflected XSS).
- Upstream PDB/AlphaFold file downloads enforce a 64 MB ceiling; PAE matrices are capped at 3000 residues before parsing and mean-pooled to 200×200.

### Environment Variables & Secrets Policy

> **Rule**: Anything prefixed `NEXT_PUBLIC_` is compiled into the browser JavaScript bundle. **Never place secrets in `NEXT_PUBLIC_*` variables.** All API keys and tokens live exclusively in `backend/.env` (gitignored).

#### Frontend Environment

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8000` | Base URL of the FastAPI backend (public URL, not a secret). |

#### Backend Environment (`backend/.env`, loaded by `backend/app/config.py`)

| Variable | Default / Required | Purpose |
|---|---|---|
| `UNIPROT_BASE_URL` | `https://rest.uniprot.org` | UniProtKB REST base URL |
| `ENSEMBL_BASE_URL` | `https://rest.ensembl.org` | Ensembl REST base URL |
| `INTERPRO_BASE_URL` | `https://www.ebi.ac.uk/interpro/api` | InterPro API base URL |
| `ALPHAMISSENSE_BASE_URL` | `https://alphamissense.hegelab.org` | AlphaMissense hotspot API base URL |
| `ALPHAFOLD_BASE_URL` | `https://alphafold.ebi.ac.uk/api` | AlphaFold DB API base URL |
| `ENTREZ_BASE_URL` | `https://eutils.ncbi.nlm.nih.gov/entrez/eutils` | NCBI E-utilities base URL |
| `CHOPCHOP_BASE_URL` | *unset* (optional) | External CHOPCHOP endpoint (local scoring runs without it) |
| `CRISPR_P_BASE_URL` | *unset* (optional) | External CRISPR-P endpoint (local scoring runs without it) |
| `NEXTFLOW_TOWER_URL` | *unset* (optional) | Nextflow Tower API URL |
| `NEXTFLOW_TOWER_TOKEN` | *unset* (optional, **secret**) | Nextflow Tower bearer token (if unset, runs badged `demo` simulator) |
| `ENTREZ_API_KEY` | *unset* (optional, **secret**) | Raises NCBI E-utilities rate limit above 3 req/s |
| `ENSEMBL_API_KEY` | *unset* (optional, **secret**) | Optional privileged Ensembl mirror key |
| `ANTHROPIC_API_KEY` | *unset* (optional, **secret**) | Reserved for optional server-side LLM integrations |
| `PINECONE_API_KEY` / `PINECONE_ENVIRONMENT` | *unset* (optional, **secret**) | Reserved for optional vector store integration |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowed browser origins |
| `ORTHOLOG_SPECIES` | `balaenoptera_musculus,balaenoptera_acutorostrata,physeter_catodon` | Candidate Ensembl ortholog species |
| `RATE_LIMIT_PER_MINUTE` | `120` | Per-IP `/api/*` rate limit |
| `REQUEST_TIMEOUT_S` / `ENSEMBL_TIMEOUT_S` / `VARIANT_TIMEOUT_S` / `ALPHAFOLD_TIMEOUT_S` | `25` / `120` / `180` / `120` | Per-service upstream HTTP timeouts (seconds) |
| `PAE_MAX_RESIDUES` / `PAE_DISPLAY_SIZE` | `3000` / `200` | PAE validation ceiling & heatmap pooling size |
| `TRUST_PROXY` | `false` | Set `true` only behind a trusted reverse proxy setting `X-Forwarded-For` |

---

## 6. Running, Testing & Deployment

### Prerequisites

- **Node.js 20+** and **npm**
- **Python 3.12+** (tested through 3.14) with `pip`

### Quick Start (Local Development)

- **Windows**: Double-click or run `start-all.bat` (starts backend on `:8000` and Next.js dev server on `:3000`). Use `run.bat` for backend-only.
- **macOS / Linux**: Run `./start-all.sh`.

#### Manual Startup

```bash
# Terminal 1 — Backend API (:8000)
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000

# Terminal 2 — Frontend Workspace (:3000)
npm install
npm run dev
```

Verify:
- Frontend: `http://localhost:3000` (Workspace IDE: `http://localhost:3000/workspace`)
- Backend health: `http://localhost:8000/api/health`
- OpenAPI docs: `http://localhost:8000/api/docs`

### Verification & Testing

```bash
# TypeScript type check
npx tsc --noEmit

# Production static build (outputs static bundle to out/)
npm run build

# Backend offline test suite (security, parsers, routes, services)
cd backend
pip install -r requirements-dev.txt
python -m pytest tests -q
```

### Production Deployment

1. **Frontend (Cloudflare Pages — Static Export)**:
   - `next.config.mjs` sets `output: "export"`, emitting a pure static site to `out/`.
   - Set `NEXT_PUBLIC_API_BASE_URL` to your deployed FastAPI origin at build time.
   - Build & deploy:
     ```bash
     npm run deploy          # runs: next build && wrangler pages deploy out
     # or preview locally:
     npm run pages:preview   # runs: next build && wrangler pages dev out
     ```
2. **Backend (Container / Python ASGI Host)**:
   - Build and run `backend/Dockerfile` (exposes port `8000`, runs `uvicorn app.main:app --host 0.0.0.0 --port 8000`).
   - Provide `CORS_ORIGINS` containing your production Cloudflare Pages origin, set `TRUST_PROXY=true` if behind a reverse proxy, and inject any optional keys via environment variables (never baked into the image).
   - *Note*: `CsrfProtectMiddleware` sets `secure=False` for HTTP localhost; behind HTTPS in production, serve over TLS and enable `secure=True` on the CSRF cookie (and use a shared store such as Redis if scaling beyond a single Uvicorn worker for rate limiting, job state, and caches).

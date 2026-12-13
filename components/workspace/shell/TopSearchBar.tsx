"use client";

/**
 * TopSearchBar — unified Google Docs / VS Code header + multi-library bio-search.
 *
 * Replaces the old multi-row TopBar + WorkspaceContextBar + ToolTabs stack
 * with a single clean command header:
 *  - Left: Logo, active project badge, editable active file title, saved indicator
 *  - Center: Unified search bar with live tabs for:
 *      1. Amino Acids & Motifs (6-frame live scan on active DNA/RNA + highlights)
 *      2. NIH / NCBI GenBank (live /api/dna/registry/{acc})
 *      3. UniProt & InterPro (live /api/comparative/search + /api/ingest/interpro/{acc})
 *      4. RCSB PDB / AlphaFold (live 3D lookup → insert block or open Structure)
 *  - Right: Live DAG run indicator, HealthChip, and toggles for the 3 right columns
 *           (Workflow Builder, Project Explorer, Inspector).
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import {
  Database,
  Dna,
  FolderTree,
  Globe,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  PanelLeft,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Waypoints,
  X,
} from "lucide-react";
import { apiValidated } from "@/lib/api";
import {
  AMINO_ACIDS,
  searchAminoAcidsInSequence,
  type SequenceSearchHit,
} from "@/lib/codon";
import { useAuth } from "@/lib/auth";
import { useDagRunsLive } from "@/lib/dagContext";
import { useIde } from "@/lib/ide";
import { useProjectTree } from "@/lib/projectTree";
import { inferMoleculeType, registryToViewer } from "@/lib/sequences";
import { DnaRegistrySchema, InterProDomainSchema } from "@/lib/validation";
import { useWorkspace } from "@/lib/workspaceStore";
import { StatusDot } from "./StatusDot";

type SearchMode = "amino" | "nih" | "interpro" | "pdb";

const UniProtSearchSchema = z.object({
  entries: z.array(
    z.object({
      accession: z.string(),
      gene: z.string().nullable().optional(),
      name: z.string().nullable().optional(),
      organism: z.string().nullable().optional(),
      length: z.number().nullable().optional(),
      sequence: z.string(),
    }),
  ),
});

const InterProResponseSchema = z.object({
  accession: z.string(),
  domains: z.array(InterProDomainSchema),
});

type UniProtHit = z.infer<typeof UniProtSearchSchema>["entries"][number];
type InterProDomain = z.infer<typeof InterProDomainSchema>;

const NIH_PRESETS = [
  { acc: "J01749", label: "pBR322 plasmid (J01749)" },
  { acc: "M77789", label: "pUC19 vector (M77789)" },
  { acc: "NC_002013", label: "E. coli K-12 (NC_002013)" },
];

const QUICK_AA = ["Met", "Cys", "Trp", "His", "Lys", "Stop"];
const GENBANK_RE = /^[A-Z]{1,4}_?\d{1,6}(\.\d+)?$/;
const PDB_RE = /^[0-9A-Za-z]{4}$/;
const UNIPROT_RE = /^([OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2})$/;

export function TopSearchBar() {
  const { sequence, setSelection } = useWorkspace();
  const {
    activeProject,
    activeFile,
    renameNode,
    createFile,
    addBlockToActiveFile,
  } = useProjectTree();
  const {
    activePopup,
    openPopup,
    closePopup,
    togglePopup,
    selectTab,
    showExplorer,
    setShowExplorer,
    showInspector,
    setShowInspector,
    setSearchHighlights,
  } = useIde();
  const { runs } = useDagRunsLive();
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const focusDocument = useCallback(() => {
    closePopup();
    if (pathname !== "/workspace") {
      router.push("/workspace");
    }
  }, [closePopup, pathname, router]);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<SearchMode>("amino");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Remote search results
  const [uniprotHits, setUniprotHits] = useState<UniProtHit[]>([]);
  const [domainsByAcc, setDomainsByAcc] = useState<Record<string, InterProDomain[]>>({});
  const [loadingDomains, setLoadingDomains] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click or Escape; Ctrl/Cmd+K focuses search
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Live 6-frame amino acid & motif scan on the active DNA/RNA sequence
  const aaResult = useMemo(() => {
    if (mode !== "amino" || !sequence || !query.trim()) {
      return { resolvedAa: null, hits: [] as SequenceSearchHit[] };
    }
    return searchAminoAcidsInSequence(sequence.seq, query, 60);
  }, [mode, sequence, query]);

  const highlightAllHits = useCallback(() => {
    if (aaResult.hits.length === 0) return;
    setSearchHighlights(
      aaResult.hits.slice(0, 40).map((h) => ({
        start: h.start,
        end: h.end,
        color: h.strand === 1 ? "#6d5ae0" : "#0e9e7a",
      })),
    );
    setSelection({ start: aaResult.hits[0].start, end: aaResult.hits[0].end });
    focusDocument();
  }, [aaResult.hits, setSearchHighlights, setSelection, focusDocument]);

  const jumpToHit = useCallback(
    (hit: SequenceSearchHit) => {
      setSelection({ start: hit.start, end: hit.end });
      setSearchHighlights([{ start: hit.start, end: hit.end, color: "#6d5ae0" }]);
      focusDocument();
      setOpen(false);
    },
    [setSelection, setSearchHighlights, focusDocument],
  );

  const loadGenbank = useCallback(
    async (accessionRaw: string) => {
      const clean = accessionRaw.trim().toUpperCase();
      if (!GENBANK_RE.test(clean)) {
        setError(`"${clean}" is not a valid NIH GenBank accession (e.g. J01749 or NC_002013).`);
        return;
      }
      setBusy(true);
      setError(null);
      setStatusNote(null);
      try {
        const reg = await apiValidated(`/dna/registry/${clean}`, DnaRegistrySchema, { timeoutMs: 45_000 });
        const viewerSeq = registryToViewer(reg);
        createFile({
          name: `${reg.accession}.dna`,
          fileType: "dna",
          sequence: viewerSeq,
          notes: `Fetched from NIH / NCBI Entrez GenBank (${reg.accession} · ${reg.length.toLocaleString()} bp · ${reg.topology}).`,
          openImmediately: true,
        });
        focusDocument();
        setStatusNote(`Loaded ${reg.accession} (${reg.length.toLocaleString()} bp) into workspace.`);
        setOpen(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to fetch GenBank record from NIH Entrez.");
      } finally {
        setBusy(false);
      }
    },
    [createFile, focusDocument],
  );

  const searchUniProtInterPro = useCallback(async (qRaw: string) => {
    const clean = qRaw.trim();
    if (clean.length < 2) {
      setError("Enter a gene symbol (e.g. LIG1, TP53) or UniProt accession (e.g. P18858).");
      return;
    }
    setBusy(true);
    setError(null);
    setStatusNote(null);
    setUniprotHits([]);
    try {
      const res = await apiValidated(`/comparative/search?q=${encodeURIComponent(clean)}`, UniProtSearchSchema, {
        timeoutMs: 60_000,
      });
      setUniprotHits(res.entries);
      if (res.entries.length === 0) {
        setError("No reviewed UniProt entry matched that query.");
      } else {
        // Automatically fetch InterPro domains for the top hit
        const acc = res.entries[0].accession;
        setLoadingDomains(acc);
        apiValidated(`/ingest/interpro/${encodeURIComponent(acc)}`, InterProResponseSchema, { timeoutMs: 30_000 })
          .then((domRes) => {
            setDomainsByAcc((prev) => ({ ...prev, [acc]: domRes.domains }));
          })
          .catch(() => {})
          .finally(() => setLoadingDomains(null));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "UniProt / InterPro search failed.");
    } finally {
      setBusy(false);
    }
  }, []);

  const loadDomainsFor = useCallback(async (accession: string) => {
    setLoadingDomains(accession);
    try {
      const domRes = await apiValidated(`/ingest/interpro/${encodeURIComponent(accession)}`, InterProResponseSchema, {
        timeoutMs: 30_000,
      });
      setDomainsByAcc((prev) => ({ ...prev, [accession]: domRes.domains }));
    } catch {
      /* ignore per-entry domain error */
    } finally {
      setLoadingDomains(null);
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "nih") {
      void loadGenbank(query);
    } else if (mode === "interpro") {
      void searchUniProtInterPro(query);
    } else if (mode === "pdb") {
      const clean = query.trim().toUpperCase();
      if (!PDB_RE.test(clean) && !UNIPROT_RE.test(clean)) {
        setError("Enter a 4-character RCSB PDB ID (e.g. 1X9N, 8RUC) or UniProt ID (e.g. P18858).");
        return;
      }
      addBlockToActiveFile("structure", `3D Structure · ${clean}`, {
        source: PDB_RE.test(clean) ? "pdb" : "alphafold",
        ident: clean,
      });
      focusDocument();
      setOpen(false);
    } else if (mode === "amino" && aaResult.hits.length > 0) {
      highlightAllHits();
    }
  };

  const molType = sequence ? inferMoleculeType(sequence) : null;
  const latestRun = runs[0];
  const runActive = latestRun && (latestRun.status === "queued" || latestRun.status === "running");

  return (
    <header className="relative z-30 flex shrink-0 items-center gap-2.5 border-b border-ink-950/8 bg-white/75 px-3 py-2 backdrop-blur-md">
      {/* ── Brand & Editable Active File Title ─────────────────────────── */}
      <Link
        href="/"
        className="flex shrink-0 items-center gap-2 rounded-lg px-1.5 py-1 transition-colors duration-200 hover:bg-ink-950/5"
        title="Protheon — back to landing"
      >
        <Dna className="h-5 w-5 text-glow-violet" strokeWidth={2.2} />
        <span className="hidden text-sm font-semibold tracking-tight text-frost sm:inline">Protheon</span>
      </Link>

      <div className="hidden h-5 w-px bg-ink-950/10 sm:block" />

      <div className="flex min-w-0 max-w-[230px] items-center gap-1.5">
        {activeFile ? (
          <input
            value={activeFile.name}
            onChange={(e) => renameNode(activeFile.id, e.target.value)}
            aria-label="Active file name"
            className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-semibold text-frost outline-none transition-colors hover:border-ink-950/15 focus:border-glow-violet/45 focus:bg-white/80"
          />
        ) : (
          <span className="truncate px-1.5 text-xs font-semibold text-frost">
            {activeProject?.name ?? "Unified Workspace"}
          </span>
        )}
        {molType && (
          <span
            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold tracking-wider uppercase ${
              molType === "rna"
                ? "bg-[#c85a32]/15 text-[#b5471e]"
                : "bg-glow-violet/15 text-glow-violet"
            }`}
          >
            {molType}
          </span>
        )}
      </div>

      {/* ── Center Unified Library & Amino Acid Search ─────────────────── */}
      <div ref={containerRef} className="relative mx-auto flex w-full max-w-xl flex-1">
        <form
          onSubmit={handleSubmit}
          className={`flex w-full items-center gap-2 rounded-full border bg-white/90 px-3 py-1.5 shadow-[0_2px_10px_rgba(101,89,163,0.06)] transition-colors ${
            open ? "border-glow-violet/55 ring-2 ring-glow-violet/15" : "border-ink-950/12 hover:border-glow-violet/35"
          }`}
        >
          <Search aria-hidden className="h-3.5 w-3.5 shrink-0 text-glow-violet" />
          <input
            ref={inputRef}
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setError(null);
              if (!open) setOpen(true);
            }}
            placeholder={
              mode === "amino"
                ? "Find amino acids or motifs in sequence (Met, W, RGD, ATG)…"
                : mode === "nih"
                  ? "Fetch NIH GenBank accession (e.g. J01749, M77789)…"
                  : mode === "interpro"
                    ? "Search UniProt & InterPro domains (e.g. LIG1, P18858)…"
                    : "Open RCSB PDB or AlphaFold 3D (e.g. 1X9N, 8RUC, P18858)…"
            }
            aria-label="Search bio-libraries and amino acids"
            className="min-w-0 flex-1 bg-transparent text-xs text-frost outline-none placeholder:text-mist/55"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setError(null);
                setSearchHighlights([]);
              }}
              aria-label="Clear search"
              className="rounded-full p-0.5 text-mist/60 hover:bg-ink-950/5 hover:text-frost"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </form>

        {/* ── Search Popover Dropdown ──────────────────────────────────── */}
        {open && (
          <div className="glass-card absolute top-full left-1/2 z-50 mt-2 w-[min(600px,92vw)] -translate-x-1/2 overflow-hidden rounded-2xl border border-glow-violet/25 bg-white/95 p-4 shadow-2xl backdrop-blur-xl">
            {/* Mode switcher */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-ink-950/8 pb-3" role="tablist">
              {(
                [
                  { id: "amino", label: "Amino Acids & Motifs", icon: Sparkles },
                  { id: "nih", label: "NIH GenBank", icon: Database },
                  { id: "interpro", label: "UniProt / InterPro", icon: Globe },
                  { id: "pdb", label: "PDB / AlphaFold", icon: Layers },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setMode(tab.id);
                      setError(null);
                      inputRef.current?.focus();
                    }}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-glow-violet/15 text-frost ring-1 ring-glow-violet/40"
                        : "text-mist hover:bg-ink-950/5 hover:text-frost"
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0 text-glow-violet" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {error && (
              <p role="alert" className="mt-2.5 rounded-lg bg-[#c13b3b]/10 px-3 py-2 text-[11px] text-[#c13b3b]">
                {error}
              </p>
            )}
            {statusNote && (
              <p className="mt-2.5 rounded-lg bg-[#0ca30c]/10 px-3 py-2 text-[11px] text-[#0ca30c]">
                {statusNote}
              </p>
            )}

            {/* ── TAB 1: Amino Acid & Motif Finder ─────────────────────── */}
            {mode === "amino" && (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-mist/75">Quick amino acids:</span>
                  {QUICK_AA.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setQuery(name)}
                      className="chip px-2.5 py-0.5 text-[11px] whitespace-nowrap hover:border-glow-violet/40 hover:text-frost"
                    >
                      {name}
                    </button>
                  ))}
                </div>

                {!sequence ? (
                  <p className="py-4 text-center text-xs text-mist/70">
                    Open or create a DNA/RNA file first to search amino acids and motifs across reading frames.
                  </p>
                ) : !query.trim() ? (
                  <div className="grid max-h-52 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
                    {AMINO_ACIDS.map((aa) => (
                      <button
                        key={aa.code}
                        type="button"
                        onClick={() => setQuery(aa.name)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-ink-950/8 bg-white px-2.5 py-1.5 text-left text-[11px] transition-colors hover:border-glow-violet/40 hover:bg-glow-violet/5"
                      >
                        <span className="truncate font-semibold text-frost">
                          {aa.three} <span className="font-mono text-glow-violet">({aa.code})</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-mist/65">{aa.codons[0]}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-mist">
                        {aaResult.resolvedAa && (
                          <strong className="mr-1.5 text-frost">
                            {aaResult.resolvedAa.name} ({aaResult.resolvedAa.three}/{aaResult.resolvedAa.code}) ·{" "}
                            {aaResult.resolvedAa.codons.join(", ")}
                          </strong>
                        )}
                        <span className="stat-num">{aaResult.hits.length} match{aaResult.hits.length === 1 ? "" : "es"}</span>
                      </span>
                      {aaResult.hits.length > 0 && (
                        <button
                          type="button"
                          onClick={highlightAllHits}
                          className="btn-primary shrink-0 px-3 py-1 text-[11px] whitespace-nowrap"
                        >
                          Highlight all on map
                        </button>
                      )}
                    </div>
                    {aaResult.hits.length === 0 ? (
                      <p className="py-4 text-center text-xs text-mist/70">
                        No matches for “{query}” in {sequence.name}.
                      </p>
                    ) : (
                      <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                        {aaResult.hits.slice(0, 30).map((hit, idx) => (
                          <li key={`${hit.frame}:${hit.start}:${idx}`}>
                            <button
                              type="button"
                              onClick={() => jumpToHit(hit)}
                              className="flex w-full items-center justify-between gap-3 rounded-lg border border-ink-950/8 bg-white px-3 py-1.5 text-left text-xs transition-colors hover:border-glow-violet/40 hover:bg-glow-violet/5"
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <span className="shrink-0 rounded bg-glow-violet/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-glow-violet">
                                  {hit.frame}
                                </span>
                                <span className="shrink-0 font-mono text-[11px] text-frost">{hit.codon}</span>
                                <span className="truncate text-[11px] text-mist">{hit.label}</span>
                              </span>
                              <span className="stat-num shrink-0 text-[10px] text-mist/70">
                                {hit.start.toLocaleString()}–{hit.end.toLocaleString()}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── TAB 2: NIH / NCBI GenBank ────────────────────────────── */}
            {mode === "nih" && (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="min-w-0 flex-1 text-xs leading-snug text-mist">
                    Fetch curated DNA plasmids and genomes directly from NCBI Entrez GenBank into your project tree.
                  </p>
                  <button
                    type="button"
                    disabled={busy || !query.trim()}
                    onClick={() => void loadGenbank(query)}
                    className="btn-primary inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-40"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Fetch
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {NIH_PRESETS.map((p) => (
                    <button
                      key={p.acc}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setQuery(p.acc);
                        void loadGenbank(p.acc);
                      }}
                      className="chip px-2.5 py-1 text-[11px] whitespace-nowrap hover:border-glow-violet/40 hover:text-frost"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ── TAB 3: UniProt & InterPro Domains ────────────────────── */}
            {mode === "interpro" && (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-mist/75">Try:</span>
                    {["LIG1", "TP53", "P18858", "PNKP"].map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => {
                          setQuery(sym);
                          void searchUniProtInterPro(sym);
                        }}
                        className="chip px-2.5 py-0.5 text-[11px] whitespace-nowrap hover:border-glow-violet/40 hover:text-frost"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy || query.trim().length < 2}
                    onClick={() => void searchUniProtInterPro(query)}
                    className="btn-primary inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-40"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Search UniProt + InterPro
                  </button>
                </div>

                {uniprotHits.length > 0 && (
                  <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {uniprotHits.map((entry) => {
                      const domains = domainsByAcc[entry.accession];
                      return (
                        <li
                          key={entry.accession}
                          className="rounded-xl border border-ink-950/10 bg-white p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold text-frost">
                                {entry.gene ?? entry.accession} · {entry.name ?? "Reviewed entry"}
                              </p>
                              <p className="stat-num mt-0.5 text-[11px] text-mist/75">
                                {entry.accession} · {entry.length?.toLocaleString() ?? entry.sequence.length} aa ·{" "}
                                {entry.organism ?? ""}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  addBlockToActiveFile("structure", `AlphaFold · ${entry.gene ?? entry.accession}`, {
                                    source: "alphafold",
                                    ident: entry.accession,
                                  });
                                  focusDocument();
                                  setOpen(false);
                                }}
                                className="btn-primary px-3 py-1 text-[11px] whitespace-nowrap"
                              >
                                + 3D block
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  openPopup("variants");
                                  setOpen(false);
                                }}
                                className="btn-ghost px-3 py-1 text-[11px] whitespace-nowrap"
                              >
                                Variants
                              </button>
                            </div>
                          </div>

                          {/* InterPro domains */}
                          <div className="mt-2 border-t border-ink-950/8 pt-2">
                            {loadingDomains === entry.accession ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] text-mist/75">
                                <Loader2 className="h-3 w-3 animate-spin" /> Loading InterPro domains…
                              </span>
                            ) : domains ? (
                              domains.length > 0 ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-medium text-mist/75">InterPro:</span>
                                  {domains.slice(0, 8).map((d) => (
                                    <span
                                      key={`${d.accession}:${d.start}:${d.end}`}
                                      className="rounded-md bg-glow-violet/10 px-2 py-0.5 text-[10px] text-frost"
                                      title={`${d.accession} (${d.type})`}
                                    >
                                      {d.name}{" "}
                                      <span className="stat-num text-mist/70">
                                        {d.start}–{d.end}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[11px] text-mist/60">No InterPro domains annotated.</span>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => void loadDomainsFor(entry.accession)}
                                className="text-[11px] font-medium text-glow-violet hover:underline"
                              >
                                Fetch InterPro domains
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {/* ── TAB 4: RCSB PDB / AlphaFold ──────────────────────────── */}
            {mode === "pdb" && (
              <div className="mt-3 space-y-3">
                <p className="text-xs leading-snug text-mist">
                  Insert an interactive 3D structure card directly into your active document or open the 3D Structure popup.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: "1X9N", label: "LIG1 (1X9N · RCSB)", src: "pdb" },
                    { id: "8RUC", label: "RuBisCO (8RUC · RCSB)", src: "pdb" },
                    { id: "P18858", label: "LIG1 (P18858 · AlphaFold)", src: "alphafold" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        addBlockToActiveFile("structure", `3D Structure · ${item.id}`, {
                          source: item.src,
                          ident: item.id,
                        });
                        focusDocument();
                        setOpen(false);
                      }}
                      className="chip px-2.5 py-1 text-[11px] whitespace-nowrap hover:border-glow-violet/40 hover:text-frost"
                    >
                      + {item.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      openPopup("structure");
                      setOpen(false);
                    }}
                    className="btn-ghost ml-auto px-3 py-1 text-[11px] whitespace-nowrap"
                  >
                    Open 3D popup
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Right Controls: New File + Status + Panel & Popup Toggles ─── */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            createFile({
              name: `Sequence_${Date.now().toString(36).slice(-3)}.dna`,
              fileType: "dna",
              openImmediately: true,
            });
            focusDocument();
          }}
          title="Create a new editable DNA file in the center"
          className="btn-primary inline-flex shrink-0 items-center gap-1 px-3 py-1 text-[11px] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">New file</span>
        </button>

        {runActive && (
          <button
            type="button"
            onClick={() => openPopup("flows")}
            className="chip inline-flex items-center gap-1.5 border-glow-violet/40 text-[10px]"
            title={latestRun.name}
          >
            <StatusDot className="status-dot-pulse bg-glow-violet" />
            {latestRun.status}
          </button>
        )}

        <div className="ml-1 flex items-center gap-1 rounded-full border border-ink-950/10 bg-white/75 p-0.5">
          <button
            type="button"
            onClick={() => setShowExplorer((v) => !v)}
            aria-pressed={showExplorer}
            title="Toggle Project Explorer Tree (left)"
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium transition-colors ${
              showExplorer ? "bg-glow-violet/15 text-frost" : "text-mist hover:text-frost"
            }`}
          >
            <FolderTree className="h-3 w-3" />
            <span className="hidden lg:inline">Explorer</span>
          </button>
          <button
            type="button"
            onClick={() => setShowInspector((v) => !v)}
            aria-pressed={showInspector}
            title="Toggle Sequence Inspector (left)"
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium transition-colors ${
              showInspector ? "bg-glow-violet/15 text-frost" : "text-mist hover:text-frost"
            }`}
          >
            <PanelLeft className="h-3 w-3" />
            <span className="hidden lg:inline">Inspector</span>
          </button>
          <button
            type="button"
            onClick={() => togglePopup("flows")}
            aria-pressed={activePopup === "flows"}
            title="Open Workflow Builder popup"
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium transition-colors ${
              activePopup === "flows" ? "bg-glow-violet text-white" : "text-mist hover:text-frost"
            }`}
          >
            <Waypoints className="h-3 w-3" />
            <span className="hidden lg:inline">Workflow</span>
          </button>
          <button
            type="button"
            onClick={() => togglePopup("crispr")}
            aria-pressed={activePopup === "crispr"}
            title="Open CRISPR Design popup"
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium transition-colors ${
              activePopup === "crispr" ? "bg-glow-violet text-white" : "text-mist hover:text-frost"
            }`}
          >
            <Scissors className="h-3 w-3" />
            <span className="hidden lg:inline">CRISPR</span>
          </button>
        </div>

        {user ? (
          <button
            type="button"
            onClick={() => void logout()}
            title={`${user.name} (${user.email}) — click to sign out`}
            className="btn-ghost inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 text-[11px] whitespace-nowrap"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-glow-violet/20 text-[9px] font-bold text-glow-violet">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <LogOut className="h-3 w-3" />
          </button>
        ) : (
          <Link
            href="/login"
            title="Sign in or create account"
            className="btn-ghost inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[11px] whitespace-nowrap"
          >
            <LogIn className="h-3 w-3" />
            <span className="hidden sm:inline">Sign in</span>
          </Link>
        )}
      </div>
    </header>
  );
}

"use client";

/**
 * WorkspaceShowcase — interactive live demonstration of Protheon's actual
 * inner workings right on the landing page:
 *  1. Unified DNA/RNA editable file with real selection coordinates & edit popup
 *  2. Real 6-frame Amino Acid & Motif finder powered by lib/codon.ts
 *  3. Minimized Tool Popups & real connected scientific engines
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Database,
  Dna,
  FileText,
  FolderOpen,
  GitCompareArrows,
  Globe,
  Orbit,
  Pill,
  Scissors,
  Search,
  Sparkles,
  Waypoints,
  Workflow,
  Zap,
} from "lucide-react";
import { searchAminoAcidsInSequence, translate } from "@/lib/codon";
import { BASE_COLORS } from "@/lib/dna";
import { fmt } from "@/lib/format";
import { convertBases, gcPercent, meltingTemp } from "@/lib/sequences";

type ShowcaseTab = "editor" | "search" | "popups";

const DEMO_DNA = "ATGGCCATGGCGCCCAGAACTGAGATCAATAGTACCCGTATTAACGGGTGAATGGAGTAAGGGAGAAGAACTTTTCACTGGAGTTGTCC";

export function WorkspaceShowcase() {
  const [tab, setTab] = useState<ShowcaseTab>("editor");

  // Interactive Tab 1 state: live DNA/RNA sequence + selectable range + inline edit
  const [mol, setMol] = useState<"dna" | "rna">("dna");
  const [seq, setSeq] = useState(DEMO_DNA);
  const [selStart, setSelStart] = useState(19);
  const [selEnd, setSelEnd] = useState(36);
  const [editInput, setEditInput] = useState(DEMO_DNA.slice(18, 36));
  const [editToast, setEditToast] = useState<string | null>(null);

  // Interactive Tab 2 state: real 6-frame amino acid search via lib/codon.ts
  const [aaQuery, setAaQuery] = useState("Met");

  const displaySeq = useMemo(() => convertBases(seq, mol), [seq, mol]);
  const selectedSlice = displaySeq.slice(selStart - 1, selEnd);
  const aaHits = useMemo(() => searchAminoAcidsInSequence(displaySeq, aaQuery, 12), [displaySeq, aaQuery]);

  const selectRegion = (start: number, end: number) => {
    setSelStart(start);
    setSelEnd(end);
    setEditInput(displaySeq.slice(start - 1, end));
    setEditToast(null);
  };

  const applyDemoEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = convertBases(editInput.replace(/\s+/g, ""), mol);
    if (!/^[ACGTU]+$/.test(cleaned)) return;
    const before = displaySeq;
    const next = before.slice(0, selStart - 1) + cleaned + before.slice(selEnd);
    const oldLen = selEnd - selStart + 1;
    const newEnd = selStart + cleaned.length - 1;
    setSeq(convertBases(next, "dna"));
    setSelEnd(newEnd);
    setEditToast(
      `Edited pos ${selStart}–${selEnd} → ${selStart}–${newEnd} (${oldLen} → ${cleaned.length} ${mol === "rna" ? "nt" : "bp"})`,
    );
  };

  return (
    <section id="showcase" className="mx-auto w-full max-w-6xl px-6 py-24">
      <div className="mb-10 text-center">
        <span className="chip mb-4">INTERACTIVE PRODUCT PREVIEW</span>
        <h2 className="text-3xl font-semibold tracking-tight text-frost sm:text-4xl">
          Inside the unified workspace
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-mist">
          Try the actual engines below: toggle DNA and RNA, select and edit exact coordinates, search
          amino acids across all 6 reading frames, and see how heavy tools stay minimized as popups.
        </p>

        {/* Tab switcher */}
        <div className="mt-7 inline-flex flex-wrap justify-center gap-1.5 rounded-full border border-ink-950/10 bg-white/80 p-1">
          {(
            [
              { id: "editor", label: "1. Editable DNA/RNA File", icon: Dna },
              { id: "search", label: "2. Library & 6-Frame Search", icon: Search },
              { id: "popups", label: "3. Minimized Tool Popups", icon: Waypoints },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                  active ? "bg-glow-violet text-white shadow-sm" : "text-mist hover:text-frost"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── TAB 1: Interactive Unified DNA/RNA Document Preview ──────── */}
      {tab === "editor" && (
        <div className="glass-card overflow-hidden p-4 sm:p-6">
          <div className="grid gap-4 lg:grid-cols-[200px_1fr_52px]">
            {/* Mini Left Explorer */}
            <div className="glass-panel hidden flex-col p-3 lg:flex">
              <p className="mb-2 text-[10px] font-semibold tracking-widest text-mist/70 uppercase">
                Explorer Tree
              </p>
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-frost">
                  <FolderOpen className="h-3.5 w-3.5 text-glow-violet" /> DNA Constructs
                </div>
                <div className="ml-4 rounded-md bg-glow-violet/15 px-2 py-1 font-medium text-frost">
                  pBR322_Core.{mol}
                </div>
                <div className="ml-4 flex items-center gap-1.5 px-2 py-1 text-mist">
                  <Orbit className="h-3 w-3 text-[#c85a32]" /> GFP_mRNA.rna
                </div>
                <div className="mt-2 flex items-center gap-1.5 font-medium text-frost">
                  <FolderOpen className="h-3.5 w-3.5 text-glow-violet" /> Protocols
                </div>
                <div className="ml-4 flex items-center gap-1.5 px-2 py-1 text-mist">
                  <FileText className="h-3 w-3" /> Experiment_Log.md
                </div>
              </div>
            </div>

            {/* Center Interactive Editable File */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-frost">pBR322_Core.{mol}</h3>
                  <p className="stat-num text-[11px] text-mist">
                    {displaySeq.length} {mol === "rna" ? "nt" : "bp"} · GC {fmt(gcPercent(displaySeq), 1)}% · Tm{" "}
                    {fmt(meltingTemp(displaySeq), 1)} °C
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-full border border-ink-950/10 bg-white p-0.5">
                    {(["dna", "rna"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setMol(m);
                          setEditInput(convertBases(editInput, m));
                        }}
                        className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase ${
                          mol === m
                            ? m === "rna"
                              ? "bg-[#c85a32] text-white"
                              : "bg-glow-violet text-white"
                            : "text-mist hover:text-frost"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1">
                    {[
                      { label: "Pos 1–18", s: 1, e: 18 },
                      { label: "Pos 19–36", s: 19, e: 36 },
                      { label: "Pos 52–72", s: 52, e: 72 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => selectRegion(preset.s, preset.e)}
                        className={`chip px-2.5 py-0.5 text-[10px] ${
                          selStart === preset.s && selEnd === preset.e
                            ? "border-glow-violet bg-glow-violet/15 text-frost"
                            : "hover:border-glow-violet/40"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Clickable colored base map */}
              <div className="glass-panel p-3.5 font-mono text-xs leading-7 tracking-wider break-all">
                {displaySeq.split("").map((base, idx) => {
                  const pos = idx + 1;
                  const inSel = pos >= selStart && pos <= selEnd;
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => selectRegion(pos, Math.min(displaySeq.length, pos + 11))}
                      title={`Pos ${pos} (${base}) — click to select 12 bases`}
                      style={{ color: BASE_COLORS[base] ?? "#202a44" }}
                      className={`rounded-xs px-[1px] font-semibold transition-colors ${
                        inSel ? "bg-glow-violet/20 ring-1 ring-glow-violet/40" : "hover:bg-ink-950/5"
                      }`}
                    >
                      {base}
                    </button>
                  );
                })}
              </div>

              {/* Live Selection & Position Edit Popup Preview */}
              <form
                onSubmit={applyDemoEdit}
                className="rounded-2xl border border-glow-violet/35 bg-white p-3.5 shadow-lg"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-glow-violet px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                    Pos {selStart} → {selEnd}
                  </span>
                  <span className="stat-num font-semibold text-frost">
                    {selectedSlice.length} {mol === "rna" ? "nt" : "bp"}
                  </span>
                  <span className="stat-num text-mist">GC {fmt(gcPercent(selectedSlice), 1)}%</span>
                  <span className="rounded bg-glow-violet/10 px-1.5 py-0.5 font-mono text-[10px] text-glow-violet">
                    +1 aa: {translate(selectedSlice, 0) || "—"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={editInput}
                    onChange={(e) => setEditInput(e.target.value)}
                    aria-label="Try editing selected bases"
                    className="glass-panel min-w-[200px] flex-1 px-3 py-1.5 font-mono text-xs tracking-wider text-frost outline-none focus:border-glow-violet/50"
                  />
                  <button type="submit" className="btn-primary px-3.5 py-1.5 text-xs whitespace-nowrap">
                    <Check className="h-3.5 w-3.5" /> Apply Edit
                  </button>
                </div>
                {editToast && (
                  <p className="stat-num mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0ca30c]">
                    <Check className="h-3 w-3" /> {editToast}
                  </p>
                )}
              </form>
            </div>

            {/* Mini Far-Right Minimized Tool Rail */}
            <div className="glass-panel hidden flex-col items-center gap-2 py-3 lg:flex">
              {[Waypoints, Scissors, Dna, Zap, GitCompareArrows, Pill, Workflow].map((Icon, i) => (
                <span
                  key={i}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-glow-violet shadow-xs"
                >
                  <Icon className="h-4 w-4" />
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: Live 6-Frame Amino Acid & Bio-Library Search ──────── */}
      {tab === "search" && (
        <div className="glass-card p-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-frost">
                <Sparkles className="h-4 w-4 text-glow-violet" />
                Live 6-Frame Amino Acid & Motif Scanner (try it)
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  value={aaQuery}
                  onChange={(e) => setAaQuery(e.target.value)}
                  placeholder="Try Met, Trp, RGD, Stop, or ATG…"
                  className="glass-panel min-w-0 flex-1 px-3 py-2 text-xs text-frost outline-none focus:border-glow-violet/50"
                />
                {["Met", "Arg", "Trp", "Stop", "SKG"].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setAaQuery(q)}
                    className={`chip px-2.5 py-1 text-[11px] ${
                      aaQuery === q ? "border-glow-violet bg-glow-violet/15 text-frost" : ""
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {aaHits.hits.length === 0 ? (
                  <p className="py-4 text-center text-xs text-mist">No matches for “{aaQuery}”.</p>
                ) : (
                  aaHits.hits.map((h, i) => (
                    <div
                      key={`${h.frame}:${h.start}:${i}`}
                      className="flex items-center justify-between rounded-lg border border-ink-950/8 bg-white px-3 py-1.5 text-xs"
                    >
                      <span className="flex items-center gap-2">
                        <span className="rounded bg-glow-violet/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-glow-violet">
                          {h.frame}
                        </span>
                        <span className="font-mono font-semibold text-frost">{h.codon}</span>
                        <span className="text-mist">{h.label}</span>
                      </span>
                      <span className="stat-num text-[11px] text-mist">
                        Pos {h.start}–{h.end}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold text-frost">Connected Public Bio-Libraries (Keyless by Default)</p>
              {[
                {
                  icon: Database,
                  name: "NIH / NCBI Entrez GenBank",
                  route: "GET /api/dna/registry/{accession}",
                  detail: "Full GenBank parsing with features, topology, and restriction sites (e.g. J01749 pBR322, M77789 pUC19).",
                },
                {
                  icon: Globe,
                  name: "UniProtKB & InterPro Domains",
                  route: "GET /api/comparative/search · /api/ingest/interpro/{acc}",
                  detail: "Search by gene symbol or accession (LIG1, TP53, P18858) and fetch functional domain architectures live.",
                },
                {
                  icon: Dna,
                  name: "RCSB PDB & AlphaFold DB",
                  route: "GET /api/structure/rcsb/{pdb} · /api/structure/alphafold/{acc}",
                  detail: "Full-atom 3Dmol cartoons, catalytic metal markers, per-residue pLDDT confidence, and 200×200 PAE heatmaps.",
                },
              ].map((lib) => {
                const Icon = lib.icon;
                return (
                  <div key={lib.name} className="rounded-xl border border-ink-950/10 bg-white/90 p-3.5">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-glow-violet" />
                      <span className="text-xs font-semibold text-frost">{lib.name}</span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-glow-violet">{lib.route}</p>
                    <p className="mt-1 text-xs leading-relaxed text-mist">{lib.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: Minimized Tool Popups Overview ────────────────────── */}
      {tab === "popups" && (
        <div className="glass-card p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Waypoints,
                title: "Workflow Builder Popup",
                badge: "SSE Live DAG",
                body: "Wire project DNA/RNA files and CSV dataframes into CRISPR and Nextflow compute nodes on a React Flow canvas with live Server-Sent Event progress.",
              },
              {
                icon: Scissors,
                title: "CRISPR Design Popup",
                badge: "3 Engines",
                body: "CHOPCHOP, CRISPR-GATE, and CRISPR-P 2.0 sgRNA scoring directly on your selected sequence coordinates with PAM tracks and knockout planning.",
              },
              {
                icon: Dna,
                title: "3D Structure Popup",
                badge: "3Dmol + R3F",
                body: "Multi-tab RCSB PDB & AlphaFold viewer synced with per-residue sequence tracks, pLDDT line charts, PAE heatmaps, and Gauss-integral writhe.",
              },
              {
                icon: Zap,
                title: "Variant Impact Popup",
                badge: "Bulk + Single",
                body: "Concurrent AlphaFold pLDDT, AlphaMissense pathogenicity, and Ensembl VEP (SIFT/PolyPhen) scoring for single mutations or 500-residue scans.",
              },
              {
                icon: Pill,
                title: "Interactions Popup",
                badge: "Biophysics",
                body: "Empirical Vina-like ligand docking (ΔG, Kd, H-bond/VdW/clash table) and solvent denaturation curves paired with a 3D unfolding visualizer.",
              },
              {
                icon: GitCompareArrows,
                title: "Comparative & MSA Popup",
                badge: "NW + Clustal",
                body: "On-demand UniProt & FASTA sequence comparison with instant Needleman–Wunsch pairwise alignments and EBI Clustal Omega multi-sequence jobs.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-2xl border border-ink-950/10 bg-white/90 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-glow-violet/12 text-glow-violet">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="chip px-2 py-0.5 text-[10px]">{item.badge}</span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-frost">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-mist">{item.body}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-6 flex justify-center">
            <Link href="/workspace" className="btn-primary px-6 py-2.5 text-xs">
              Launch the Live Workspace <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

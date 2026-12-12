"use client";

/**
 * UnifiedDocumentCanvas — the Google Docs + Benchling editable bioinformatics file.
 *
 * One calm, free-form editable workspace document in the center of the IDE:
 *  - Supports DNA and RNA files with instant 1-click DNA ↔ RNA transcription
 *    conversion, Linear / Circular topology setup, editable title & notes.
 *  - Interactive sequence map (SeqViz linear/circular/both, classic maps, or
 *    a direct quick-setup base editor with 3-frame amino acid translation).
 *  - Embedded live analysis & note blocks inserted from the Left Tool Bar popup
 *    (3D Structure viewer, CRISPR design, Variant impact, Comparative/MSA,
 *    Interactions/Docking, Nextflow pipelines, Feature table, Digest, Notes).
 *  - Also renders clean editors for standalone Research Note (.md) and
 *    Dataframe (.csv/.tsv) files selected in the VS Code Project Explorer.
 *
 * Zero duplication: GenBank/UniProt/InterPro/AA search lives in TopSearchBar,
 * file tree & uploads live in ProjectExplorerColumn, Workflow Builder lives in
 * RightWorkflowDock, and Properties/Editor/History/Plasmid/Digest stay in
 * RightInspectorColumn.
 */
import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import {
  Check,
  Copy,
  Dna,
  Download,
  ExternalLink,
  FilePlus2,
  FlaskConical,
  GitCompareArrows,
  Loader2,
  Maximize2,
  Orbit,
  Pill,
  Plus,
  Printer,
  Scissors,
  Sparkles,
  StickyNote,
  Table2,
  Trash2,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { apiValidated } from "@/lib/api";
import { translate } from "@/lib/codon";
import { loadEnzymeCatalog, scanSites, type EnzymeDef } from "@/lib/enzymes";
import { downloadText } from "@/lib/export";
import { useIde, type WorkspaceTabId } from "@/lib/ide";
import { useProjectTree, type DocumentBlock, type DocumentBlockKind } from "@/lib/projectTree";
import {
  convertBases,
  inferMoleculeType,
  sliceRegion,
  viewerToRegistry,
  type MoleculeType,
} from "@/lib/sequences";
import type { StructureModel } from "@/lib/types";
import { StructureModelSchema } from "@/lib/validation";
import { useWorkspace } from "@/lib/workspaceStore";
import { CircularMap } from "@/components/workspace/dna/CircularMap";
import { DigestPanel } from "@/components/workspace/dna/DigestPanel";
import { FeatureTable } from "@/components/workspace/dna/FeatureTable";
import { LinearMap, type DnaSelection } from "@/components/workspace/dna/LinearMap";
import { SeqVizViewer } from "@/components/workspace/dna/SeqVizViewer";
import { SelectionEditPopup, type EditFeedback } from "@/components/workspace/document/SelectionEditPopup";
import { PanelBoundary } from "@/components/workspace/panels/PanelBoundary";
import { PanelSkeleton } from "@/components/workspace/panels/PanelSkeleton";
import { SplitPane } from "@/components/workspace/shell/SplitPane";

const MolViewer = dynamic(() => import("@/components/three/MolViewer"), {
  ssr: false,
  loading: () => <PanelSkeleton variant="viewer" caption="Mounting 3D viewer…" />,
});

const EMBEDDED_TOOLS: Partial<Record<DocumentBlockKind, ComponentType>> = {
  crispr: dynamic(() => import("@/app/workspace/crispr/page"), { ssr: false }),
  variants: dynamic(() => import("@/app/workspace/variants/page"), { ssr: false }),
  comparative: dynamic(() => import("@/app/workspace/comparative/page"), { ssr: false }),
  interactions: dynamic(() => import("@/app/workspace/interactions/page"), { ssr: false }),
  pipelines: dynamic(() => import("@/app/workspace/pipelines/page"), { ssr: false }),
};

type MapViewMode = "both" | "linear" | "circular" | "classic" | "setup";

const BLOCK_PICKER: { kind: DocumentBlockKind; label: string; icon: typeof Dna }[] = [
  { kind: "note", label: "Note", icon: StickyNote },
  { kind: "features", label: "Features", icon: Table2 },
  { kind: "structure", label: "3D Structure", icon: Dna },
  { kind: "crispr", label: "CRISPR", icon: Scissors },
  { kind: "variants", label: "Variants", icon: Zap },
  { kind: "comparative", label: "Alignment", icon: GitCompareArrows },
  { kind: "interactions", label: "Docking", icon: Pill },
  { kind: "pipelines", label: "Pipelines", icon: Workflow },
  { kind: "digest", label: "Digest & Gel", icon: FlaskConical },
];

export function UnifiedDocumentCanvas() {
  const {
    sequence,
    selection,
    setSelection,
    updateSequenceMeta,
    convertMolecule,
    editSequence,
    annotateSelection,
    editing,
  } = useWorkspace();
  const {
    activeFile,
    createFile,
    renameNode,
    updateFileNotes,
    addBlockToActiveFile,
    updateBlock,
    removeBlock,
  } = useProjectTree();
  const { selectTab, openPopup, searchHighlights, setSearchHighlights } = useIde();

  const [viewMode, setViewMode] = useState<MapViewMode>("linear");
  const [enzymes, setEnzymes] = useState<EnzymeDef[]>([]);
  const [copied, setCopied] = useState(false);
  const [insertMenuOpen, setInsertMenuOpen] = useState(false);
  const [lastEdit, setLastEdit] = useState<EditFeedback | null>(null);

  // Direct Quick-Setup / Free Base Editor draft inside the document
  const [setupDraft, setSetupDraft] = useState("");
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupNote, setSetupNote] = useState<string | null>(null);

  useEffect(() => {
    loadEnzymeCatalog().then(setEnzymes).catch(() => {});
  }, []);

  // Resolve the active sequence directly from the selected file first so
  // clicking another file in the Explorer updates the center immediately.
  const activeSeq = activeFile?.sequence ?? sequence;
  const molType: MoleculeType = activeSeq ? inferMoleculeType(activeSeq) : "dna";

  useEffect(() => {
    if (activeSeq) {
      setSetupDraft(activeSeq.seq);
      setSetupError(null);
      setSetupNote(null);
    }
  }, [activeFile?.id, activeSeq?.name, activeSeq?.revision, activeSeq?.seq]);

  const viewerRegistry = useMemo(() => {
    if (!activeSeq) return null;
    const sites = molType === "dna" ? scanSites(activeSeq.seq, activeSeq.circular, enzymes) : [];
    return viewerToRegistry(activeSeq, sites);
  }, [activeSeq, molType, enzymes]);

  // Live translation preview of selected region (or first 90 nt)
  const translationPreview = useMemo(() => {
    if (!activeSeq || activeSeq.seq.length < 3) return null;
    const region = selection ? sliceRegion(activeSeq.seq, selection) : activeSeq.seq.slice(0, 90);
    if (region.length < 3) return null;
    return {
      isSelection: Boolean(selection),
      ntLen: region.length,
      frame1: translate(region, 0),
    };
  }, [activeSeq, selection]);

  const copySequence = async () => {
    if (!activeSeq) return;
    try {
      await navigator.clipboard.writeText(activeSeq.seq);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  const downloadFasta = () => {
    if (!activeSeq) return;
    const chunks: string[] = [];
    for (let i = 0; i < activeSeq.seq.length; i += 80) chunks.push(activeSeq.seq.slice(i, i + 80));
    downloadText(`${activeSeq.name.replace(/\s+/g, "_")}.fasta`, `>${activeSeq.name} [${molType.toUpperCase()}]\n${chunks.join("\n")}`);
  };

  const applySetupDraft = useCallback(async () => {
    if (!activeSeq) return;
    const cleaned = convertBases(setupDraft.replace(/\s+/g, ""), molType);
    if (!cleaned) {
      setSetupError("Sequence cannot be empty.");
      return;
    }
    if (!/^[ACGTUNRYKMSWBDHV]+$/.test(cleaned)) {
      setSetupError("Only IUPAC nucleotide bases (A, C, G, T, U, N, etc.) are allowed.");
      return;
    }
    setSetupError(null);
    try {
      const oldLen = activeSeq.seq.length;
      await editSequence(
        { kind: "replace", start: 1, end: oldLen, text: cleaned },
        `updated ${molType.toUpperCase()} sequence (${cleaned.length.toLocaleString()} nt)`,
      );
      const unit = molType === "rna" ? "nt" : "bp";
      setSetupNote(`Applied (${cleaned.length.toLocaleString()} ${unit})`);
      setLastEdit({
        action: "replace",
        fromStart: 1,
        fromEnd: oldLen,
        toStart: 1,
        toEnd: cleaned.length,
        oldLen,
        newLen: cleaned.length,
        unit,
        summary: `Edited pos 1–${oldLen.toLocaleString()} → 1–${cleaned.length.toLocaleString()} (${oldLen.toLocaleString()} → ${cleaned.length.toLocaleString()} ${unit})`,
      });
    } catch (e) {
      setSetupError(e instanceof Error ? e.message : "Could not apply sequence edit.");
    }
  }, [activeSeq, setupDraft, molType, editSequence]);

  const handleTextareaSelect = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const rawStart = el.selectionStart ?? 0;
    const rawEnd = el.selectionEnd ?? 0;
    if (rawEnd <= rawStart) return;
    // Map raw textarea offsets to 1-based non-whitespace base coordinates
    const prefixBases = el.value.slice(0, rawStart).replace(/\s+/g, "").length;
    const selectedBases = el.value.slice(rawStart, rawEnd).replace(/\s+/g, "").length;
    if (selectedBases <= 0) return;
    const maxLen = activeSeq?.seq.length ?? 0;
    const start = Math.min(Math.max(1, prefixBases + 1), maxLen);
    const end = Math.min(start + selectedBases - 1, maxLen);
    if (end >= start) setSelection({ start, end });
  };

  // ── Case 1: No file selected ──────────────────────────────────────────
  if (!activeFile) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="glass-card max-w-lg p-8 text-center">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-glow-violet/15 text-glow-violet">
            <Sparkles className="h-6 w-6" />
          </span>
          <h1 className="text-xl font-semibold tracking-tight text-frost">New Workspace File</h1>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => createFile({ name: "New_Construct.dna", fileType: "dna", openImmediately: true })}
              className="btn-primary inline-flex items-center gap-1.5 text-xs"
            >
              <Dna className="h-3.5 w-3.5" /> New DNA File
            </button>
            <button
              type="button"
              onClick={() => createFile({ name: "New_Transcript.rna", fileType: "rna", openImmediately: true })}
              className="btn-ghost inline-flex items-center gap-1.5 text-xs"
            >
              <Orbit className="h-3.5 w-3.5 text-[#c85a32]" /> New RNA File
            </button>
            <button
              type="button"
              onClick={() => createFile({ name: "Lab_Notes.md", fileType: "note", openImmediately: true })}
              className="btn-ghost inline-flex items-center gap-1.5 text-xs"
            >
              <FilePlus2 className="h-3.5 w-3.5" /> New Research Note
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Case 2: Standalone Research Note / Protocol Document ──────────────
  if (activeFile.fileType === "note" || activeFile.fileType === "annotation") {
    return (
      <div className="h-full overflow-y-auto px-4 py-3">
        <div className="mx-auto max-w-4xl space-y-4 pb-10">
          <section className="glass-card p-6">
            <input
              value={activeFile.name}
              onChange={(e) => renameNode(activeFile.id, e.target.value)}
              aria-label="Document title"
              className="w-full bg-transparent text-2xl font-semibold tracking-tight text-frost outline-none"
            />
            <textarea
              value={activeFile.notes ?? ""}
              onChange={(e) => updateFileNotes(activeFile.id, e.target.value)}
              rows={14}
              placeholder="Write experiment protocols, sequence design rationale, mutation hypotheses…"
              className="glass-panel mt-4 w-full resize-y p-4 font-mono text-xs leading-6 text-frost outline-none focus:border-glow-violet/45"
            />
          </section>

          {(activeFile.blocks ?? []).map((block) => (
            <EmbeddedDocumentBlock
              key={block.id}
              fileId={activeFile.id}
              block={block}
              onUpdate={updateBlock}
              onRemove={removeBlock}
              onOpenFull={(tab) => selectTab(tab)}
            />
          ))}

          <InsertBlockBar
            open={insertMenuOpen}
            onToggle={() => setInsertMenuOpen((v) => !v)}
            onPick={(kind, label) => {
              addBlockToActiveFile(kind, label);
              setInsertMenuOpen(false);
            }}
          />
        </div>
      </div>
    );
  }

  // ── Case 3: Dataframe (.csv / .tsv) File ──────────────────────────────
  if (activeFile.fileType === "dataframe" && activeFile.dataframe) {
    const { columns, rows } = activeFile.dataframe;
    return (
      <div className="h-full overflow-y-auto px-4 py-3">
        <div className="mx-auto max-w-5xl space-y-4">
          <section className="glass-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-lg font-semibold text-frost">{activeFile.name}</h1>
                <p className="stat-num text-xs text-mist/70">
                  {rows.length.toLocaleString()} rows × {columns.length} columns
                </p>
              </div>
            </div>
            <div className="mt-4 max-h-[65vh] overflow-auto rounded-xl border border-ink-950/10 bg-white/80">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-[#f5f3fc] text-[10px] tracking-wide text-mist uppercase">
                  <tr>
                    {columns.map((c, i) => (
                      <th key={i} className="border-b border-ink-950/10 px-3 py-2 font-semibold">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 200).map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-ink-950/5 hover:bg-glow-violet/[0.04]">
                      {columns.map((_, cIdx) => (
                        <td key={cIdx} className="px-3 py-1.5 font-mono text-[11px] text-frost/90">
                          {row[cIdx] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ── Case 4: Unified Editable DNA / RNA Sequence File ──────────────────
  return (
    <div className="h-full overflow-y-auto px-3 py-2.5">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 pb-10">
        {/* ── Google Docs-style Editable Header Card ───────────────────── */}
        <section className="glass-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <input
                value={activeSeq?.name ?? activeFile.name}
                onChange={(e) => {
                  updateSequenceMeta({ name: e.target.value });
                  renameNode(activeFile.id, e.target.value);
                }}
                aria-label="Sequence document title"
                className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-xl font-semibold tracking-tight text-frost outline-none transition-colors hover:border-ink-950/10 focus:border-glow-violet/45 focus:bg-white/75"
              />
              <input
                value={activeFile.notes ?? ""}
                onChange={(e) => {
                  updateFileNotes(activeFile.id, e.target.value);
                  updateSequenceMeta({ description: e.target.value });
                }}
                placeholder="Add document summary, construct notes, or experimental context…"
                aria-label="Sequence summary notes"
                className="mt-0.5 w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-xs text-mist outline-none transition-colors hover:border-ink-950/10 focus:border-glow-violet/35 focus:bg-white/75"
              />
            </div>

            {/* DNA ↔ RNA & Topology Setup Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div
                className="inline-flex rounded-full border border-ink-950/10 bg-white/80 p-0.5"
                role="radiogroup"
                aria-label="Molecule type"
              >
                {(["dna", "rna"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={molType === m}
                    onClick={() => void convertMolecule(m)}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase transition-colors ${
                      molType === m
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

              {molType === "dna" && activeSeq && (
                <button
                  type="button"
                  onClick={() => updateSequenceMeta({ circular: !activeSeq.circular })}
                  className="chip py-1 text-[10px] whitespace-nowrap hover:border-glow-violet/40 hover:text-frost"
                  title="Toggle linear / circular topology"
                >
                  {activeSeq.circular ? "Circular plasmid" : "Linear DNA"}
                </button>
              )}

              <button
                type="button"
                onClick={copySequence}
                disabled={!activeSeq}
                className="btn-ghost inline-flex items-center gap-1 px-3 py-1 text-[11px] whitespace-nowrap"
              >
                {copied ? <Check className="h-3 w-3 text-[#0ca30c]" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={downloadFasta}
                disabled={!activeSeq}
                className="btn-ghost inline-flex items-center gap-1 px-3 py-1 text-[11px] whitespace-nowrap"
              >
                <Download className="h-3 w-3" /> FASTA
              </button>
              {activeSeq && (
                <form action="https://blast.ncbi.nlm.nih.gov/Blast.cgi" method="POST" target="_blank" rel="noreferrer">
                  <input type="hidden" name="PROGRAM" value="blastn" />
                  <input type="hidden" name="DATABASE" value="nt" />
                  <input type="hidden" name="QUERY" value={convertBases(activeSeq.seq, "dna")} />
                  <button type="submit" className="btn-ghost inline-flex items-center gap-1 px-3 py-1 text-[11px] whitespace-nowrap">
                    <ExternalLink className="h-3 w-3" /> BLAST
                  </button>
                </form>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-ghost inline-flex items-center gap-1 px-3 py-1 text-[11px] whitespace-nowrap"
              >
                <Printer className="h-3 w-3" /> PDF
              </button>
            </div>
          </div>

          {/* ── Sequence View Switcher Bar ─────────────────────────────── */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink-950/6 pt-2.5">
            <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Sequence canvas view">
              {(
                [
                  { id: "linear", label: "Linear Map" },
                  { id: "both", label: "Linear + Circular" },
                  { id: "circular", label: "Circular Map" },
                  { id: "classic", label: "Classic Dual" },
                  { id: "setup", label: "Direct Base Setup" },
                ] as { id: MapViewMode; label: string }[]
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={viewMode === v.id}
                  onClick={() => setViewMode(v.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    viewMode === v.id
                      ? "bg-glow-violet/15 text-frost ring-1 ring-glow-violet/40"
                      : "text-mist hover:bg-ink-950/5 hover:text-frost"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            {searchHighlights.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchHighlights([])}
                className="chip border-glow-violet/40 text-[10px] text-glow-violet hover:bg-glow-violet/10"
              >
                {searchHighlights.length} search highlight{searchHighlights.length === 1 ? "" : "s"} · Clear ×
              </button>
            )}
          </div>
        </section>

        {/* ── Primary Sequence Canvas / Direct Editor ──────────────────── */}
        <section className="glass-card overflow-hidden" aria-label="Unified sequence canvas">
          {!activeSeq ? (
            <div className="flex h-72 items-center justify-center p-6 text-sm text-mist/70">
              No sequence data loaded in this file.
            </div>
          ) : viewMode === "setup" ? (
            <div className="p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-frost">
                  {molType.toUpperCase()} Sequence ({activeSeq.seq.length.toLocaleString()} {molType === "rna" ? "nt" : "bp"})
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={editing}
                    onClick={() => void applySetupDraft()}
                    className="btn-primary px-3.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-40"
                  >
                    {editing ? "Applying…" : "Apply sequence"}
                  </button>
                </div>
              </div>
              <textarea
                value={setupDraft}
                onSelect={handleTextareaSelect}
                onChange={(e) => {
                  setSetupDraft(e.target.value);
                  setSetupError(null);
                  setSetupNote(null);
                }}
                rows={8}
                spellCheck={false}
                aria-label="Direct nucleotide editor"
                className="glass-panel w-full resize-y p-3 font-mono text-xs leading-6 tracking-wider text-frost outline-none focus:border-glow-violet/50"
              />
              {setupError && <p className="mt-1.5 text-xs text-[#c13b3b]">{setupError}</p>}
              {setupNote && <p className="mt-1.5 text-xs text-[#0ca30c]">{setupNote}</p>}
            </div>
          ) : viewMode === "classic" && viewerRegistry ? (
            <div className="h-[440px]">
              <SplitPane
                direction="row"
                storageKey="doc:classic:split"
                initial={60}
                minFirst={35}
                minSecond={28}
                className="h-full"
                first={
                  <PanelBoundary title="Linear sequence map" className="h-full">
                    <LinearMap
                      key={`lin:${activeFile.id}:${activeSeq.revision}`}
                      registry={viewerRegistry}
                      zoom={60}
                      showComplement
                      showOrfs
                      selection={selection ? ({ start: selection.start, end: selection.end } satisfies DnaSelection) : null}
                      hoverBp={null}
                      focusBp={null}
                      onSelect={(sel: DnaSelection) => setSelection({ start: sel.start, end: sel.end })}
                      onHover={() => {}}
                    />
                  </PanelBoundary>
                }
                second={
                  <PanelBoundary title="Circular plasmid map" className="h-full">
                    <CircularMap
                      key={`circ:${activeFile.id}:${activeSeq.revision}`}
                      registry={viewerRegistry}
                      selection={selection ? ({ start: selection.start, end: selection.end } satisfies DnaSelection) : null}
                      hoverBp={null}
                      focusBp={null}
                      onSelect={(sel: DnaSelection) => setSelection({ start: sel.start, end: sel.end })}
                      onHover={() => {}}
                    />
                  </PanelBoundary>
                }
              />
            </div>
          ) : (
            <div className="h-[440px]">
              <PanelBoundary title="SeqViz sequence map" className="h-full">
                <SeqVizViewer
                  key={`${activeFile.id}:${molType}:${activeSeq.revision}:${viewMode}`}
                  name={activeSeq.name}
                  seq={activeSeq.seq}
                  seqType={molType}
                  annotations={activeSeq.annotations}
                  enzymes={activeSeq.enzymes}
                  viewer={viewMode === "both" || viewMode === "linear" || viewMode === "circular" ? viewMode : "linear"}
                  selection={selection}
                  highlights={searchHighlights}
                  onSelection={setSelection}
                />
              </PanelBoundary>
            </div>
          )}

          {/* Live Translation Strip */}
          {translationPreview && (
            <div className="flex flex-wrap items-center gap-2 border-t border-ink-950/6 bg-white/60 px-4 py-2 text-[11px]">
              <span className="font-semibold text-mist">
                {translationPreview.isSelection ? "Selected (+1):" : "Translation (+1):"}
              </span>
              <code className="min-w-0 flex-1 truncate font-mono text-[11px] tracking-widest text-glow-violet">
                {translationPreview.frame1.slice(0, 80)}
                {translationPreview.frame1.length > 80 ? "…" : ""}
              </code>
              <span className="stat-num text-[10px] text-mist/65">
                {translationPreview.ntLen.toLocaleString()} {molType === "rna" ? "nt" : "bp"} → {translationPreview.frame1.length} aa
              </span>
            </div>
          )}
        </section>

        {/* ── Floating Inline Selection & Position Edit Popup (works across ALL views!) ── */}
        {activeSeq && selection && (
          <SelectionEditPopup
            sequence={activeSeq}
            selection={selection}
            editing={editing}
            onClearSelection={() => setSelection(null)}
            onApplyEdit={editSequence}
            onAnnotate={annotateSelection}
            onOpenCrispr={() => openPopup("crispr")}
            onEditFeedback={(fb) => setLastEdit(fb)}
          />
        )}

        {/* ── Last Edited Positions Confirmation Banner ────────────────── */}
        {lastEdit && (
          <div
            role="status"
            className="glass-card flex flex-wrap items-center justify-between gap-2 border-[#0ca30c]/30 bg-[#0ca30c]/[0.06] px-4 py-2 text-xs text-frost"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#0ca30c]" />
              <span className="stat-num">{lastEdit.summary}</span>
            </span>
            <button
              type="button"
              onClick={() => setLastEdit(null)}
              aria-label="Dismiss edit notification"
              className="rounded-full p-1 text-mist hover:bg-ink-950/5 hover:text-frost"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* ── Embedded Document Blocks (User-Chosen via Left Tool Bar) ─── */}
        {(activeFile.blocks ?? []).map((block) => (
          <EmbeddedDocumentBlock
            key={block.id}
            fileId={activeFile.id}
            block={block}
            onUpdate={updateBlock}
            onRemove={removeBlock}
            onOpenFull={(tab) => selectTab(tab)}
          />
        ))}

        {/* ── Inline + Insert Block Bar ────────────────────────────────── */}
        <InsertBlockBar
          open={insertMenuOpen}
          onToggle={() => setInsertMenuOpen((v) => !v)}
          onPick={(kind, label) => {
            addBlockToActiveFile(kind, label);
            setInsertMenuOpen(false);
          }}
        />
      </div>
    </div>
  );
}

/* ── Insert Block Strip ─────────────────────────────────────────────────── */

function InsertBlockBar({
  open,
  onToggle,
  onPick,
}: {
  open: boolean;
  onToggle: () => void;
  onPick: (kind: DocumentBlockKind, label: string) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-1">
      <button
        type="button"
        onClick={onToggle}
        className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-glow-violet/35 bg-white/75 px-4 py-1.5 text-xs font-medium text-mist transition-colors hover:border-glow-violet hover:bg-white hover:text-frost"
      >
        <Plus className="h-3.5 w-3.5 text-glow-violet" />
        Insert block
      </button>

      {open && (
        <div className="glass-card flex flex-wrap justify-center gap-1.5 p-2.5">
          {BLOCK_PICKER.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.kind}
                type="button"
                onClick={() => onPick(item.kind, item.label)}
                className="chip inline-flex items-center gap-1.5 hover:border-glow-violet/45 hover:text-frost"
              >
                <Icon className="h-3 w-3 text-glow-violet" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Embedded Live Document Block Renderer ──────────────────────────────── */

function EmbeddedDocumentBlock({
  fileId,
  block,
  onUpdate,
  onRemove,
  onOpenFull,
}: {
  fileId: string;
  block: DocumentBlock;
  onUpdate: (fileId: string, blockId: string, patch: Partial<Pick<DocumentBlock, "title" | "content" | "config">>) => void;
  onRemove: (fileId: string, blockId: string) => void;
  onOpenFull: (tab: WorkspaceTabId) => void;
}) {
  const fullTabMap: Partial<Record<DocumentBlockKind, WorkspaceTabId>> = {
    structure: "structure",
    crispr: "crispr",
    variants: "variants",
    comparative: "comparative",
    interactions: "interactions",
    pipelines: "pipelines",
  };
  const fullTab = fullTabMap[block.kind];
  const EmbeddedComp = EMBEDDED_TOOLS[block.kind];

  return (
    <section className="glass-card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-ink-950/6 bg-white/70 px-4 py-2">
        <input
          value={block.title}
          onChange={(e) => onUpdate(fileId, block.id, { title: e.target.value })}
          aria-label="Block title"
          className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-frost outline-none"
        />
        <div className="flex shrink-0 items-center gap-1">
          {fullTab && (
            <button
              type="button"
              onClick={() => onOpenFull(fullTab)}
              title="Open full canvas view"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium text-mist hover:bg-ink-950/5 hover:text-frost"
            >
              <Maximize2 className="h-3 w-3" /> Expand
            </button>
          )}
          <button
            type="button"
            onClick={() => onRemove(fileId, block.id)}
            title="Remove block"
            className="rounded-lg p-1 text-mist/60 hover:bg-[#c13b3b]/10 hover:text-[#c13b3b]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {block.kind === "note" && (
        <div className="p-3">
          <textarea
            value={block.content ?? ""}
            onChange={(e) => onUpdate(fileId, block.id, { content: e.target.value })}
            rows={4}
            placeholder="Write observations, primer notes, mutation plans…"
            className="glass-panel w-full resize-y p-3 text-xs leading-relaxed text-frost outline-none focus:border-glow-violet/45"
          />
        </div>
      )}

      {block.kind === "features" && (
        <div className="h-52 px-4 py-2">
          <PanelBoundary title="Feature annotations" className="h-full">
            <FeatureTable />
          </PanelBoundary>
        </div>
      )}

      {block.kind === "digest" && (
        <div className="h-72 overflow-hidden">
          <PanelBoundary title="Restriction digest" className="h-full">
            <DigestPanel />
          </PanelBoundary>
        </div>
      )}

      {block.kind === "structure" && (
        <EmbeddedStructureBlock
          initialSource={(block.config?.source as "pdb" | "alphafold") ?? "pdb"}
          initialIdent={block.config?.ident ?? "1X9N"}
        />
      )}

      {EmbeddedComp && (
        <div className="max-h-[540px] overflow-y-auto">
          <PanelBoundary title={block.title} className="h-full">
            <Suspense fallback={<PanelSkeleton variant="viewer" caption={`Loading ${block.title}…`} />}>
              <EmbeddedComp />
            </Suspense>
          </PanelBoundary>
        </div>
      )}
    </section>
  );
}

/* ── Live Embedded 3D Structure Block ───────────────────────────────────── */

function EmbeddedStructureBlock({
  initialSource,
  initialIdent,
}: {
  initialSource: "pdb" | "alphafold";
  initialIdent: string;
}) {
  const [source, setSource] = useState<"pdb" | "alphafold">(initialSource);
  const [ident, setIdent] = useState(initialIdent);
  const [model, setModel] = useState<StructureModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchModel = useCallback(async (src: "pdb" | "alphafold", id: string) => {
    const clean = id.trim().toUpperCase();
    setLoading(true);
    setError(null);
    try {
      const m = await apiValidated<StructureModel>(
        src === "pdb" ? `/structure/rcsb/${clean}` : `/structure/alphafold/${clean}`,
        StructureModelSchema,
      );
      setModel(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load 3D structure.");
      setModel(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchModel(initialSource, initialIdent);
  }, [fetchModel, initialSource, initialIdent]);

  return (
    <div className="p-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchModel(source, ident);
        }}
        className="mb-2 flex flex-wrap items-center gap-2"
      >
        <select
          value={source}
          onChange={(e) => setSource(e.target.value as "pdb" | "alphafold")}
          aria-label="3D structure source"
          className="glass-panel px-2 py-1 text-xs text-frost outline-none"
        >
          <option value="pdb">RCSB PDB</option>
          <option value="alphafold">AlphaFold DB</option>
        </select>
        <input
          value={ident}
          onChange={(e) => setIdent(e.target.value)}
          placeholder={source === "pdb" ? "1X9N or 8RUC" : "P18858"}
          className="glass-panel w-32 px-2.5 py-1 font-mono text-xs text-frost outline-none"
        />
        <button type="submit" disabled={loading} className="btn-primary inline-flex items-center gap-1 px-3 py-1 text-xs whitespace-nowrap">
          {loading && <Loader2 className="h-3 w-3 animate-spin" />}
          Load 3D
        </button>
        {model && (
          <span className="stat-num ml-auto text-[10px] text-mist/70">
            {model.source.toUpperCase()} · {model.full_residue_count ?? model.residue_count} residues
          </span>
        )}
      </form>

      {error ? (
        <div className="flex h-56 items-center justify-center rounded-xl border border-[#c13b3b]/20 bg-[#c13b3b]/5 p-4 text-xs text-[#c13b3b]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchModel(source, ident)}
            className="btn-ghost ml-3 px-3 py-1 text-[11px] whitespace-nowrap"
          >
            <X className="hidden" /> Retry
          </button>
        </div>
      ) : (
        <div className="relative h-72 overflow-hidden rounded-xl border border-ink-950/10 bg-white">
          <PanelBoundary title="Embedded 3D viewer" className="h-full">
            <MolViewer
              model={model}
              colorMode={source === "alphafold" ? "plddt" : "chain"}
              renderStyle="tube"
              showActiveSite
              showMetals
              mutations={[]}
              highlightResi={null}
              selectedResi={null}
              onResidueHover={() => {}}
              onResidueSelect={() => {}}
            />
          </PanelBoundary>
        </div>
      )}
    </div>
  );
}

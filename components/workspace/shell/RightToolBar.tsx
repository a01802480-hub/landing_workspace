"use client";

/**
 * RightToolBar — far-right compact tool rail (inverted orientation).
 *
 * Every heavy tool (Workflow Builder, CRISPR Design, 3D Structure, Variants,
 * Comparative/MSA, Ligand Docking, Nextflow Pipelines) stays minimized as a
 * single icon button here and launches inside a floating interactive popup
 * (`ToolPopupHost`), leaving the center editable file completely unobstructed.
 *
 * Clicking `+` opens a floating launcher popover to the LEFT of the rail so
 * the user can create new DNA/RNA/Note files, insert document blocks, or open
 * any tool popup.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Database,
  Dna,
  ExternalLink,
  FilePlus2,
  FlaskConical,
  GitCompareArrows,
  Globe,
  Orbit,
  PanelLeft,
  Pill,
  Plus,
  Scissors,
  Search,
  StickyNote,
  Table2,
  Waypoints,
  Workflow,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useDagRunsLive } from "@/lib/dagContext";
import { useIde, type ToolPopupId } from "@/lib/ide";
import { useProjectTree, type DocumentBlockKind } from "@/lib/projectTree";
import { StatusDot } from "./StatusDot";

type PopoverCategory = "all" | "create" | "blocks" | "tools" | "sources";

interface QuickEntry {
  id: string;
  label: string;
  description: string;
  category: Exclude<PopoverCategory, "all" | "sources">;
  icon: LucideIcon;
  popupId?: ToolPopupId;
  blockKind?: DocumentBlockKind;
  action?: "new_dna" | "new_rna" | "new_note";
}

const TOOL_CATALOG: QuickEntry[] = [
  {
    id: "new-dna",
    label: "New DNA File",
    description: "Create a fresh editable DNA file right in the center.",
    category: "create",
    icon: Dna,
    action: "new_dna",
  },
  {
    id: "new-rna",
    label: "New RNA File",
    description: "Create a fresh editable RNA file (A/C/G/U) in the center.",
    category: "create",
    icon: Orbit,
    action: "new_rna",
  },
  {
    id: "new-note",
    label: "New Research Note",
    description: "Blank protocol or lab note document in the center.",
    category: "create",
    icon: FilePlus2,
    action: "new_note",
  },
  {
    id: "blk-note",
    label: "Research Note Block",
    description: "Insert a free-form text block inside the active file.",
    category: "blocks",
    icon: StickyNote,
    blockKind: "note",
  },
  {
    id: "blk-features",
    label: "Feature Annotations Table",
    description: "Insert a live feature annotation table into the file.",
    category: "blocks",
    icon: Table2,
    blockKind: "features",
  },
  {
    id: "blk-digest",
    label: "Restriction Digest & Gel",
    description: "Insert an interactive digest & agarose gel block.",
    category: "blocks",
    icon: FlaskConical,
    blockKind: "digest",
  },
  {
    id: "tool-flows",
    label: "Workflow Builder",
    description: "Open visual DAG pipeline canvas & live SSE monitor popup.",
    category: "tools",
    icon: Waypoints,
    popupId: "flows",
  },
  {
    id: "tool-crispr",
    label: "CRISPR Design",
    description: "CHOPCHOP, CRISPR-GATE & CRISPR-P 2.0 sgRNA designer popup.",
    category: "tools",
    icon: Scissors,
    popupId: "crispr",
    blockKind: "crispr",
  },
  {
    id: "tool-structure",
    label: "3D Structure Viewer",
    description: "RCSB PDB & AlphaFold 3D viewer, pLDDT & PAE heatmap popup.",
    category: "tools",
    icon: Dna,
    popupId: "structure",
    blockKind: "structure",
  },
  {
    id: "tool-variants",
    label: "Variant Impact & Scan",
    description: "AlphaFold pLDDT, AlphaMissense & SIFT/PolyPhen popup.",
    category: "tools",
    icon: Zap,
    popupId: "variants",
    blockKind: "variants",
  },
  {
    id: "tool-comparative",
    label: "Comparative & Clustal MSA",
    description: "UniProt search, pairwise alignment & Clustal Omega popup.",
    category: "tools",
    icon: GitCompareArrows,
    popupId: "comparative",
    blockKind: "comparative",
  },
  {
    id: "tool-interactions",
    label: "Ligand Docking & Solvent",
    description: "Empirical protein–drug docking & 3D solvent unfolding popup.",
    category: "tools",
    icon: Pill,
    popupId: "interactions",
    blockKind: "interactions",
  },
  {
    id: "tool-pipelines",
    label: "Nextflow Pipelines",
    description: "Trigger & monitor Nextflow runs and live log tails popup.",
    category: "tools",
    icon: Workflow,
    popupId: "pipelines",
    blockKind: "pipelines",
  },
];

const EXTERNAL_LIBRARIES = [
  { href: "https://www.ncbi.nlm.nih.gov", label: "NIH / NCBI Entrez", desc: "GenBank nucleotide & gene records" },
  { href: "https://www.ebi.ac.uk/interpro/", label: "InterPro", desc: "Protein families & functional domains" },
  { href: "https://www.uniprot.org", label: "UniProtKB", desc: "Reviewed protein sequences & annotations" },
  { href: "https://alphafold.ebi.ac.uk", label: "AlphaFold DB", desc: "Predicted 3D structures & PAE matrices" },
  { href: "https://www.rcsb.org", label: "RCSB PDB", desc: "Experimental macromolecular structures" },
];

export function RightToolBar() {
  const { activePopup, togglePopup, openPopup, closePopup, showInspector, setShowInspector } = useIde();
  const { createFile, addBlockToActiveFile } = useProjectTree();
  const { runs } = useDagRunsLive();
  const router = useRouter();
  const pathname = usePathname();

  const [popover, setPopover] = useState<PopoverCategory | null>(null);
  const [filter, setFilter] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const latestRun = runs[0];
  const dagRunning = Boolean(latestRun && (latestRun.status === "queued" || latestRun.status === "running"));

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopover(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopover(null);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const togglePopover = (cat: PopoverCategory) => {
    setFilter("");
    setPopover((prev) => (prev === cat ? null : cat));
  };

  const filteredTools = useMemo(() => {
    if (!popover || popover === "sources") return [];
    const q = filter.trim().toLowerCase();
    return TOOL_CATALOG.filter((item) => {
      const catOk = popover === "all" || item.category === popover;
      const qOk = !q || item.label.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [popover, filter]);

  const handlePrimary = (entry: QuickEntry) => {
    if (entry.action === "new_dna") {
      createFile({ name: `Construct_${Date.now().toString(36).slice(-3)}.dna`, fileType: "dna", openImmediately: true });
      closePopup();
      if (pathname !== "/workspace") router.push("/workspace");
    } else if (entry.action === "new_rna") {
      createFile({ name: `Transcript_${Date.now().toString(36).slice(-3)}.rna`, fileType: "rna", openImmediately: true });
      closePopup();
      if (pathname !== "/workspace") router.push("/workspace");
    } else if (entry.action === "new_note") {
      createFile({ name: `Note_${Date.now().toString(36).slice(-3)}.md`, fileType: "note", openImmediately: true });
      closePopup();
      if (pathname !== "/workspace") router.push("/workspace");
    } else if (entry.popupId) {
      openPopup(entry.popupId);
    } else if (entry.blockKind) {
      addBlockToActiveFile(entry.blockKind, entry.label);
      closePopup();
      if (pathname !== "/workspace") router.push("/workspace");
    }
    setPopover(null);
  };

  return (
    <div ref={containerRef} className="relative z-30 flex shrink-0">
      {/* ── Floating Tool Picker Popover (opens to the LEFT of the right rail) ── */}
      {popover !== null && (
        <div
          role="dialog"
          aria-label="Tool and block picker"
          className="glass-card absolute top-2 right-full z-50 mr-2 flex max-h-[calc(100dvh-5.5rem)] w-[360px] max-w-[calc(100vw-5.5rem)] flex-col overflow-hidden rounded-2xl border border-glow-violet/25 bg-white/95 p-4 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-start justify-between gap-3 pb-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-frost">
                {popover === "sources"
                  ? "Reference Bio-Libraries"
                  : popover === "create"
                    ? "Create New Center File"
                    : popover === "blocks"
                      ? "Insert Document Block"
                      : "Tools & Modules"}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-mist/75">
                {popover === "sources"
                  ? "Open external public reference databases"
                  : "Launch tool popups or add blocks to your active file"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPopover(null)}
              aria-label="Close picker"
              className="shrink-0 rounded-lg p-1.5 text-mist hover:bg-ink-950/5 hover:text-frost"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {popover !== "sources" ? (
            <>
              <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-ink-950/12 bg-white px-3 py-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-mist/60" />
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filter tools & blocks…"
                  autoFocus
                  className="min-w-0 flex-1 bg-transparent text-xs text-frost outline-none placeholder:text-mist/50"
                />
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "tools", label: "Tool Popups" },
                    { id: "create", label: "New File" },
                    { id: "blocks", label: "Doc Blocks" },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setPopover(c.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      popover === c.id
                        ? "bg-glow-violet/15 text-frost"
                        : "text-mist hover:bg-ink-950/5 hover:text-frost"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {filteredTools.map((entry) => {
                  const Icon = entry.icon;
                  return (
                    <li
                      key={entry.id}
                      className="rounded-xl border border-ink-950/10 bg-white/90 p-3 transition-colors hover:border-glow-violet/35 hover:bg-glow-violet/[0.03]"
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-glow-violet/12 text-glow-violet">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-frost">{entry.label}</p>
                          <p className="mt-0.5 text-[11px] leading-snug text-mist/80">{entry.description}</p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handlePrimary(entry)}
                              className="btn-primary px-3 py-1 text-[11px] whitespace-nowrap"
                            >
                              {entry.action ? "Create" : entry.popupId ? "Open popup" : "+ Insert"}
                            </button>
                            {entry.popupId && entry.blockKind && (
                              <button
                                type="button"
                                onClick={() => {
                                  addBlockToActiveFile(entry.blockKind!, entry.label);
                                  closePopup();
                                  if (pathname !== "/workspace") router.push("/workspace");
                                  setPopover(null);
                                }}
                                className="btn-ghost px-3 py-1 text-[11px] whitespace-nowrap"
                              >
                                + Pin to doc
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <ul className="space-y-1.5 overflow-y-auto">
              {EXTERNAL_LIBRARIES.map((src) => (
                <li key={src.href}>
                  <a
                    href={src.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-2.5 rounded-xl border border-ink-950/8 bg-white/80 p-2.5 transition-colors hover:border-glow-violet/35 hover:bg-glow-violet/5"
                  >
                    <Globe className="h-4 w-4 shrink-0 text-glow-violet" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-frost">{src.label}</span>
                      <span className="block text-[10px] text-mist/70">{src.desc}</span>
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-mist/50" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ── Far-Right Slim Vertical Tool Rail (Minimized Popup Buttons) ── */}
      <aside
        className="glass-card m-2 ml-0 flex w-13 shrink-0 flex-col items-center gap-1.5 rounded-2xl py-2.5"
        aria-label="Workspace tool buttons"
      >
        <button
          type="button"
          onClick={() => togglePopover("all")}
          aria-expanded={popover === "all"}
          title="Tools, blocks & new file menu"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 ${
            popover === "all"
              ? "bg-glow-violet text-white shadow-[0_6px_16px_rgba(109,90,224,0.35)]"
              : "bg-glow-violet/15 text-glow-violet hover:bg-glow-violet hover:text-white"
          }`}
        >
          <Plus className="h-4.5 w-4.5" strokeWidth={2.4} />
        </button>

        <div className="my-0.5 h-px w-6 bg-ink-950/10" />

        {/* Minimized Tool Popup Launchers */}
        <RailButton
          icon={Waypoints}
          label="Workflow Builder (popup)"
          active={activePopup === "flows"}
          badge={dagRunning}
          onClick={() => {
            setPopover(null);
            togglePopup("flows");
          }}
        />
        <RailButton
          icon={Scissors}
          label="CRISPR Design (popup)"
          active={activePopup === "crispr"}
          onClick={() => {
            setPopover(null);
            togglePopup("crispr");
          }}
        />
        <RailButton
          icon={Dna}
          label="3D Structure Viewer (popup)"
          active={activePopup === "structure"}
          onClick={() => {
            setPopover(null);
            togglePopup("structure");
          }}
        />
        <RailButton
          icon={Zap}
          label="Variant Impact & Scan (popup)"
          active={activePopup === "variants"}
          onClick={() => {
            setPopover(null);
            togglePopup("variants");
          }}
        />
        <RailButton
          icon={GitCompareArrows}
          label="Comparative & Clustal MSA (popup)"
          active={activePopup === "comparative"}
          onClick={() => {
            setPopover(null);
            togglePopup("comparative");
          }}
        />
        <RailButton
          icon={Pill}
          label="Ligand Docking & Solvent (popup)"
          active={activePopup === "interactions"}
          onClick={() => {
            setPopover(null);
            togglePopup("interactions");
          }}
        />
        <RailButton
          icon={Workflow}
          label="Nextflow Pipelines (popup)"
          active={activePopup === "pipelines"}
          onClick={() => {
            setPopover(null);
            togglePopup("pipelines");
          }}
        />

        <div className="mt-auto flex flex-col items-center gap-1.5 pt-2">
          <div className="h-px w-6 bg-ink-950/10" />
          <RailButton
            icon={PanelLeft}
            label={showInspector ? "Hide Sequence Inspector" : "Show Sequence Inspector (left)"}
            active={showInspector}
            onClick={() => {
              setPopover(null);
              setShowInspector((v) => !v);
            }}
          />
          <RailButton
            icon={Database}
            label="External Bio-Libraries"
            active={popover === "sources"}
            onClick={() => togglePopover("sources")}
          />
        </div>
      </aside>
    </div>
  );
}

function RailButton({
  icon: Icon,
  label,
  active,
  badge = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  badge?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-200 ${
        active
          ? "bg-glow-violet text-white shadow-[0_4px_14px_rgba(109,90,224,0.3)]"
          : "text-mist hover:bg-ink-950/6 hover:text-frost"
      }`}
    >
      <Icon className="h-4 w-4" strokeWidth={2} />
      {badge && (
        <span className="absolute top-1 right-1">
          <StatusDot className="status-dot-pulse bg-[#0ca30c]" />
        </span>
      )}
    </button>
  );
}

"use client";

/**
 * ToolPopupHost — keep-alive floating modal/popup for minimized workspace tools.
 *
 * Clean two-row header (Row 1: Title + Minimize/Close; Row 2: scrollable quick
 * tool switcher pills) so text and buttons NEVER overlap at any screen size.
 */
import dynamic from "next/dynamic";
import { Suspense, useEffect, useState, type ComponentType } from "react";
import {
  Dna,
  GitCompareArrows,
  Minimize2,
  Pill,
  Scissors,
  Waypoints,
  Workflow,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { PanelBoundary } from "@/components/workspace/panels/PanelBoundary";
import { PanelSkeleton } from "@/components/workspace/panels/PanelSkeleton";
import { useIde, type ToolPopupId } from "@/lib/ide";

interface PopupMeta {
  id: ToolPopupId;
  label: string;
  subtitle: string;
  icon: LucideIcon;
}

const POPUP_META: PopupMeta[] = [
  { id: "flows", label: "Workflow Builder", subtitle: "DAG canvas · drag resources · run & stream", icon: Waypoints },
  { id: "crispr", label: "CRISPR Design", subtitle: "CHOPCHOP · CRISPR-GATE · CRISPR-P 2.0", icon: Scissors },
  { id: "structure", label: "3D Structure", subtitle: "RCSB PDB · AlphaFold · pLDDT · PAE", icon: Dna },
  { id: "variants", label: "Variant Impact", subtitle: "pLDDT · AlphaMissense · SIFT / PolyPhen", icon: Zap },
  { id: "comparative", label: "Comparative & MSA", subtitle: "UniProt · Pairwise NW · Clustal Omega", icon: GitCompareArrows },
  { id: "interactions", label: "Interactions", subtitle: "Empirical docking · solvent unfolding", icon: Pill },
  { id: "pipelines", label: "Pipelines", subtitle: "Nextflow compute templates & live logs", icon: Workflow },
];

const POPUP_VIEWS: Record<ToolPopupId, ComponentType> = {
  flows: dynamic(() => import("@/app/workspace/flows/page"), { ssr: false }),
  crispr: dynamic(() => import("@/app/workspace/crispr/page"), { ssr: false }),
  structure: dynamic(() => import("@/app/workspace/structure/page"), { ssr: false }),
  variants: dynamic(() => import("@/app/workspace/variants/page"), { ssr: false }),
  comparative: dynamic(() => import("@/app/workspace/comparative/page"), { ssr: false }),
  interactions: dynamic(() => import("@/app/workspace/interactions/page"), { ssr: false }),
  pipelines: dynamic(() => import("@/app/workspace/pipelines/page"), { ssr: false }),
};

export function ToolPopupHost() {
  const { activePopup, openPopup, closePopup } = useIde();
  const [mounted, setMounted] = useState<ToolPopupId[]>([]);

  useEffect(() => {
    if (!activePopup) return;
    setMounted((prev) => (prev.includes(activePopup) ? prev : [...prev, activePopup]));
  }, [activePopup]);

  useEffect(() => {
    if (!activePopup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePopup();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePopup, closePopup]);

  if (mounted.length === 0) return null;

  const currentMeta = POPUP_META.find((m) => m.id === activePopup) ?? POPUP_META[0];
  const CurrentIcon = currentMeta.icon;

  return (
    <div
      className={
        activePopup
          ? "fixed inset-0 z-50 flex items-center justify-center bg-ink-950/30 p-3 backdrop-blur-[3px] sm:p-5"
          : "hidden"
      }
      role="dialog"
      aria-modal="true"
      aria-label={currentMeta.label}
      onClick={(e) => {
        if (e.target === e.currentTarget) closePopup();
      }}
    >
      <div className="glass-card flex h-[min(88dvh,900px)] w-[min(1260px,95vw)] flex-col overflow-hidden rounded-3xl border border-glow-violet/30 bg-white/95 shadow-2xl backdrop-blur-xl">
        {/* ── Row 1: Title + Minimize / Close (zero collisions) ────────── */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-ink-950/8 bg-white px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-glow-violet/15 text-glow-violet">
              <CurrentIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-frost">{currentMeta.label}</h2>
              <p className="truncate text-[11px] text-mist/75">{currentMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={closePopup}
              className="btn-ghost inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap"
              title="Minimize back to button (state preserved)"
            >
              <Minimize2 className="h-3.5 w-3.5" /> Minimize
            </button>
            <button
              type="button"
              onClick={closePopup}
              aria-label="Close popup"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink-950/10 text-mist transition-colors hover:bg-ink-950/5 hover:text-frost"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* ── Row 2: Dedicated Scrollable Tool Switcher Bar ────────────── */}
        <nav
          aria-label="Switch tool popup"
          className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-ink-950/8 bg-[#f7f6fd] px-5 py-2"
        >
          {POPUP_META.map((item) => {
            const Icon = item.icon;
            const active = item.id === activePopup;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openPopup(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-glow-violet text-white shadow-sm"
                    : "border border-ink-950/10 bg-white/85 text-mist hover:border-glow-violet/40 hover:text-frost"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* ── Keep-Alive Mounted Tool Bodies ────────────────────────────── */}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#faf9fe]/80">
          {mounted.map((id) => {
            const View = POPUP_VIEWS[id];
            const visible = id === activePopup;
            return (
              <div key={id} className={visible ? "h-full min-h-0 overflow-hidden" : "hidden"}>
                <PanelBoundary title={id} className="h-full">
                  <Suspense fallback={<PanelSkeleton variant="viewer" caption={`Loading ${id}…`} />}>
                    <View />
                  </Suspense>
                </PanelBoundary>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

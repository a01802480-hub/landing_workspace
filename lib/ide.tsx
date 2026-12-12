"use client";

/**
 * ide.tsx — unified workspace state (inverted orientation + minimized tool popups).
 *
 * The center canvas ALWAYS stays focused on the user's editable DNA/RNA/Note file.
 * Heavy tools (Workflow Builder, CRISPR Design, 3D Structure, Variants,
 * Comparative/MSA, Ligand Docking, Nextflow Pipelines) stay minimized as clean
 * icon buttons on the far-right rail and open inside a floating interactive
 * popup (`activePopup`) on demand — never blocking the user from working.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePersistentState } from "@/lib/persistence";

export type WorkspaceTabId =
  | "document"
  | "overview"
  | "structure"
  | "dna"
  | "crispr"
  | "pipelines"
  | "flows"
  | "interactions"
  | "comparative"
  | "variants";

export type ToolPopupId =
  | "flows"
  | "crispr"
  | "structure"
  | "variants"
  | "comparative"
  | "interactions"
  | "pipelines";

const POPUP_IDS: ToolPopupId[] = [
  "flows",
  "crispr",
  "structure",
  "variants",
  "comparative",
  "interactions",
  "pipelines",
];

export interface SearchHighlight {
  start: number;
  end: number;
  color?: string;
}

interface IdeState {
  /** Legacy tab id (maps document/dna/overview → "document"; tool ids open popups). */
  activeTab: WorkspaceTabId;
  selectTab: (id: WorkspaceTabId) => void;
  /** Currently open floating tool popup (null = minimized, full center canvas free). */
  activePopup: ToolPopupId | null;
  openPopup: (id: ToolPopupId) => void;
  closePopup: () => void;
  togglePopup: (id: ToolPopupId) => void;
  /** Left-side collapsible panels (inverted orientation). */
  showExplorer: boolean;
  setShowExplorer: (v: boolean | ((prev: boolean) => boolean)) => void;
  /** Inspector defaults to collapsed so the center file has maximum room. */
  showInspector: boolean;
  setShowInspector: (v: boolean | ((prev: boolean) => boolean)) => void;
  /** Highlight ranges from the top Amino Acid / Motif search bar. */
  searchHighlights: SearchHighlight[];
  setSearchHighlights: (ranges: SearchHighlight[]) => void;
  /** Legacy compatibility fields */
  splitView: boolean;
  setSplitView: (v: boolean | ((prev: boolean) => boolean)) => void;
  showWorkflow: boolean;
  setShowWorkflow: (v: boolean | ((prev: boolean) => boolean)) => void;
}

const IdeContext = createContext<IdeState | null>(null);

function readHashPopup(): ToolPopupId | null {
  if (typeof window === "undefined") return null;
  const raw = window.location.hash.replace(/^#/, "");
  return (POPUP_IDS as string[]).includes(raw) ? (raw as ToolPopupId) : null;
}

const boolGuard = (v: unknown) => (typeof v === "boolean" ? v : null);

export function IdeProvider({ children }: { children: ReactNode }) {
  const [activePopup, setActivePopup] = useState<ToolPopupId | null>(null);
  const [showExplorer, setShowExplorer] = usePersistentState<boolean>("pane:explorer:v2", true, boolGuard);
  const [showInspector, setShowInspector] = usePersistentState<boolean>("pane:inspector:v2", false, boolGuard);
  const [searchHighlights, setSearchHighlights] = useState<SearchHighlight[]>([]);
  const [splitView, setSplitView] = useState(false);

  useEffect(() => {
    const sync = () => setActivePopup(readHashPopup());
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  const openPopup = useCallback((id: ToolPopupId) => {
    setActivePopup(id);
    if (typeof window !== "undefined" && window.location.hash !== `#${id}`) {
      window.location.hash = id;
    }
  }, []);

  const closePopup = useCallback(() => {
    setActivePopup(null);
    if (typeof window !== "undefined" && window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  const togglePopup = useCallback(
    (id: ToolPopupId) => {
      if (activePopup === id) closePopup();
      else openPopup(id);
    },
    [activePopup, openPopup, closePopup],
  );

  const selectTab = useCallback(
    (id: WorkspaceTabId) => {
      if (id === "document" || id === "dna" || id === "overview") {
        closePopup();
        return;
      }
      if ((POPUP_IDS as string[]).includes(id)) {
        openPopup(id as ToolPopupId);
      }
    },
    [openPopup, closePopup],
  );

  const setShowWorkflow = useCallback(
    (v: boolean | ((prev: boolean) => boolean)) => {
      const next = typeof v === "function" ? v(activePopup === "flows") : v;
      if (next) openPopup("flows");
      else if (activePopup === "flows") closePopup();
    },
    [activePopup, openPopup, closePopup],
  );

  // Trigger resize so SeqViz / React Flow recalibrate cleanly when panels toggle.
  useEffect(() => {
    if (typeof window !== "undefined") {
      const id = window.setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
      return () => window.clearTimeout(id);
    }
  }, [activePopup, showExplorer, showInspector]);

  const activeTab: WorkspaceTabId = activePopup ?? "document";
  const showWorkflow = activePopup === "flows";

  const value = useMemo<IdeState>(
    () => ({
      activeTab,
      selectTab,
      activePopup,
      openPopup,
      closePopup,
      togglePopup,
      showExplorer,
      setShowExplorer,
      showInspector,
      setShowInspector,
      searchHighlights,
      setSearchHighlights,
      splitView,
      setSplitView,
      showWorkflow,
      setShowWorkflow,
    }),
    [
      activeTab,
      selectTab,
      activePopup,
      openPopup,
      closePopup,
      togglePopup,
      showExplorer,
      setShowExplorer,
      showInspector,
      setShowInspector,
      searchHighlights,
      splitView,
      showWorkflow,
      setShowWorkflow,
    ],
  );

  return <IdeContext.Provider value={value}>{children}</IdeContext.Provider>;
}

export function useIde(): IdeState {
  const ctx = useContext(IdeContext);
  if (!ctx) throw new Error("useIde must be used inside IdeProvider.");
  return ctx;
}

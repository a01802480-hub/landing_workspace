"use client";

/**
 * RightInspectorColumn — the far-right properties & sequence tools column.
 *
 * Preserves the original far-right inspector mostly as-is:
 *   Top:    SequenceProperties (length, GC, Tm, annotations, enzymes, selection → CRISPR)
 *   Bottom: Tabbed tools [Editor | History | Plasmid | Digest]
 *
 * No duplicate upload dropzone or GenBank search bar — those live cleanly in
 * the Project Explorer and Top Search Bar respectively.
 */
import { useState } from "react";
import { X } from "lucide-react";
import { DigestPanel } from "@/components/workspace/dna/DigestPanel";
import { HistoryPanel } from "@/components/workspace/dna/HistoryPanel";
import { PlasmidBuilder } from "@/components/workspace/dna/PlasmidBuilder";
import { SequenceEditor } from "@/components/workspace/dna/SequenceEditor";
import { SequenceProperties } from "@/components/workspace/dna/SequenceProperties";
import { PanelBoundary } from "@/components/workspace/panels/PanelBoundary";
import { useIde } from "@/lib/ide";

type RailPanel = "editor" | "history" | "plasmid" | "digest";

export function RightInspectorColumn() {
  const { showInspector, setShowInspector } = useIde();
  const [railPanel, setRailPanel] = useState<RailPanel>("editor");

  if (!showInspector) return null;

  return (
    <aside
      aria-label="Sequence properties and tools"
      className="glass-card m-2 mr-0 flex w-72 shrink-0 flex-col overflow-hidden rounded-2xl"
    >
      <div className="relative max-h-60 shrink-0 overflow-y-auto border-b border-ink-950/5">
        <button
          type="button"
          onClick={() => setShowInspector(false)}
          title="Hide Inspector"
          aria-label="Hide Inspector"
          className="absolute top-2 right-2 z-10 rounded-md p-1 text-mist/60 hover:bg-ink-950/5 hover:text-frost"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        <PanelBoundary title="Sequence properties" className="h-full">
          <SequenceProperties />
        </PanelBoundary>
      </div>

      <div
        className="flex shrink-0 gap-1 border-b border-ink-950/5 px-2 py-1.5"
        role="tablist"
        aria-label="Sequence tools"
      >
        {(
          [
            { id: "editor", label: "Editor" },
            { id: "history", label: "History" },
            { id: "plasmid", label: "Plasmid" },
            { id: "digest", label: "Digest" },
          ] as { id: RailPanel; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={railPanel === tab.id}
            onClick={() => setRailPanel(tab.id)}
            className={`flex-1 rounded-full border px-2 py-1 text-[10px] whitespace-nowrap transition-colors duration-300 ease-out ${
              railPanel === tab.id
                ? "border-glow-violet/50 bg-glow-violet/15 font-medium text-frost"
                : "border-transparent text-mist hover:bg-ink-950/5 hover:text-frost"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {railPanel === "editor" && <SequenceEditor />}
        {railPanel === "history" && <HistoryPanel />}
        {railPanel === "plasmid" && <PlasmidBuilder />}
        {railPanel === "digest" && <DigestPanel />}
      </div>
    </aside>
  );
}

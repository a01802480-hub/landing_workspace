"use client";

/**
 * SelectionEditPopup — floating inline popup for ANY sequence selection across
 * Linear Map, Circular Map, Classic Dual, and Direct Base Setup.
 *
 * Shows exact 1-based coordinates (from → to), length, GC%, Tm, +1 translation,
 * and lets the user directly replace, insert before/after, delete, annotate,
 * or send the selected range to CRISPR — reporting exact edited positions.
 */
import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Scissors, Tag, Trash2, X } from "lucide-react";
import { EDIT_ALPHABET_RE } from "@/lib/audit";
import { translate } from "@/lib/codon";
import { fmt } from "@/lib/format";
import {
  convertBases,
  gcPercent,
  inferMoleculeType,
  meltingTemp,
  sliceRegion,
  type SequenceSelection,
  type WorkspaceSequence,
} from "@/lib/sequences";

export interface EditFeedback {
  action: "replace" | "insert" | "delete" | "annotate";
  fromStart: number;
  fromEnd: number;
  toStart: number;
  toEnd: number;
  oldLen: number;
  newLen: number;
  unit: "bp" | "nt";
  summary: string;
}

type PopupMode = "replace" | "insert_before" | "insert_after" | "annotate";

export function SelectionEditPopup({
  sequence,
  selection,
  editing,
  onClearSelection,
  onApplyEdit,
  onAnnotate,
  onOpenCrispr,
  onEditFeedback,
}: {
  sequence: WorkspaceSequence;
  selection: SequenceSelection;
  editing: boolean;
  onClearSelection: () => void;
  onApplyEdit: (
    op: { kind: "replace"; start: number; end: number; text: string } | { kind: "insert"; at: number; text: string },
    summary: string,
  ) => Promise<void>;
  onAnnotate: (name: string, type: string, direction: 1 | -1) => void;
  onOpenCrispr: () => void;
  onEditFeedback: (fb: EditFeedback) => void;
}) {
  const molType = inferMoleculeType(sequence);
  const unit: "bp" | "nt" = molType === "rna" ? "nt" : "bp";
  const selectedBases = useMemo(() => sliceRegion(sequence.seq, selection), [sequence.seq, selection]);

  const [mode, setMode] = useState<PopupMode>("replace");
  const [draft, setDraft] = useState(selectedBases);
  const [annoName, setAnnoName] = useState("");
  const [annoType, setAnnoType] = useState("feature");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(mode === "replace" ? selectedBases : "");
    setError(null);
  }, [selection.start, selection.end, selectedBases, mode]);

  const cleanDraft = useMemo(
    () => convertBases(draft.replace(/\s+/g, ""), molType),
    [draft, molType],
  );
  const draftValid = cleanDraft === "" || EDIT_ALPHABET_RE.test(cleanDraft);

  const selLen = Math.max(0, selection.end - selection.start + 1);
  const aaPreview = useMemo(() => (selectedBases.length >= 3 ? translate(selectedBases, 0) : ""), [selectedBases]);

  // Live position projection preview
  const projection = useMemo(() => {
    if (mode === "replace") {
      const nextLen = cleanDraft.length;
      const delta = nextLen - selLen;
      const toEnd = nextLen > 0 ? selection.start + nextLen - 1 : selection.start;
      return {
        label:
          nextLen === 0
            ? `Deletes ${selection.start.toLocaleString()}–${selection.end.toLocaleString()} (-${selLen} ${unit})`
            : `Edits ${selection.start.toLocaleString()}–${selection.end.toLocaleString()} → ${selection.start.toLocaleString()}–${toEnd.toLocaleString()} (${delta >= 0 ? `+${delta}` : delta} ${unit})`,
      };
    }
    if (mode === "insert_before") {
      const n = cleanDraft.length;
      const toEnd = n > 0 ? selection.start + n - 1 : selection.start;
      return {
        label:
          n > 0
            ? `Inserts ${n} ${unit} at pos ${selection.start.toLocaleString()}–${toEnd.toLocaleString()}`
            : `Insert bases before pos ${selection.start.toLocaleString()}`,
      };
    }
    if (mode === "insert_after") {
      const at = selection.end + 1;
      const n = cleanDraft.length;
      const toEnd = n > 0 ? at + n - 1 : at;
      return {
        label:
          n > 0
            ? `Inserts ${n} ${unit} at pos ${at.toLocaleString()}–${toEnd.toLocaleString()}`
            : `Insert bases after pos ${selection.end.toLocaleString()}`,
      };
    }
    return {
      label: `Annotates pos ${selection.start.toLocaleString()}–${selection.end.toLocaleString()} (${selLen} ${unit})`,
    };
  }, [mode, cleanDraft.length, selLen, selection.start, selection.end, unit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "annotate") {
      const name = annoName.trim();
      if (!name) {
        setError("Enter an annotation label.");
        return;
      }
      onAnnotate(name, annoType, 1);
      onEditFeedback({
        action: "annotate",
        fromStart: selection.start,
        fromEnd: selection.end,
        toStart: selection.start,
        toEnd: selection.end,
        oldLen: selLen,
        newLen: selLen,
        unit,
        summary: `Annotated pos ${selection.start.toLocaleString()}–${selection.end.toLocaleString()} as "${name}"`,
      });
      setAnnoName("");
      return;
    }

    if (!draftValid) {
      setError(`Only valid ${molType.toUpperCase()} IUPAC bases are allowed.`);
      return;
    }

    try {
      if (mode === "replace") {
        if (cleanDraft === selectedBases) {
          setError("Modify the bases above before applying.");
          return;
        }
        const nextLen = cleanDraft.length;
        const toEnd = nextLen > 0 ? selection.start + nextLen - 1 : selection.start;
        await onApplyEdit(
          { kind: "replace", start: selection.start, end: selection.end, text: cleanDraft },
          nextLen === 0
            ? `deleted ${selection.start}–${selection.end} (${selLen} ${unit})`
            : `edited ${selection.start}–${selection.end} (${selLen} → ${nextLen} ${unit})`,
        );
        onEditFeedback({
          action: nextLen === 0 ? "delete" : "replace",
          fromStart: selection.start,
          fromEnd: selection.end,
          toStart: selection.start,
          toEnd,
          oldLen: selLen,
          newLen: nextLen,
          unit,
          summary:
            nextLen === 0
              ? `Deleted pos ${selection.start.toLocaleString()}–${selection.end.toLocaleString()} (${selLen} ${unit})`
              : `Edited pos ${selection.start.toLocaleString()}–${selection.end.toLocaleString()} → ${selection.start.toLocaleString()}–${toEnd.toLocaleString()} (${selLen} → ${nextLen} ${unit})`,
        });
      } else {
        if (!cleanDraft) {
          setError("Enter bases to insert.");
          return;
        }
        const at = mode === "insert_before" ? selection.start : selection.end + 1;
        const toEnd = at + cleanDraft.length - 1;
        await onApplyEdit(
          { kind: "insert", at, text: cleanDraft },
          `inserted ${cleanDraft.length} ${unit} at pos ${at}`,
        );
        onEditFeedback({
          action: "insert",
          fromStart: at,
          fromEnd: at,
          toStart: at,
          toEnd,
          oldLen: 0,
          newLen: cleanDraft.length,
          unit,
          summary: `Inserted ${cleanDraft.length} ${unit} at pos ${at.toLocaleString()}–${toEnd.toLocaleString()}`,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Edit failed.");
    }
  };

  const handleDelete = async () => {
    setError(null);
    try {
      await onApplyEdit(
        { kind: "replace", start: selection.start, end: selection.end, text: "" },
        `deleted pos ${selection.start}–${selection.end} (${selLen} ${unit})`,
      );
      onEditFeedback({
        action: "delete",
        fromStart: selection.start,
        fromEnd: selection.end,
        toStart: selection.start,
        toEnd: selection.start,
        oldLen: selLen,
        newLen: 0,
        unit,
        summary: `Deleted pos ${selection.start.toLocaleString()}–${selection.end.toLocaleString()} (${selLen} ${unit})`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Edit selected sequence region"
      className="glass-card border-glow-violet/35 bg-white/95 p-3.5 shadow-2xl backdrop-blur-xl"
    >
      {/* ── Top Row: Exact Selection From → To + Metrics + Quick Actions ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-glow-violet px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
            Pos {selection.start.toLocaleString()} → {selection.end.toLocaleString()}
          </span>
          <span className="stat-num text-xs font-semibold text-frost">
            {selLen.toLocaleString()} {unit}
          </span>
          <span className="stat-num text-[11px] text-mist">GC {fmt(gcPercent(selectedBases), 1)}%</span>
          <span className="stat-num text-[11px] text-mist">Tm {fmt(meltingTemp(selectedBases), 1)} °C</span>
          {aaPreview && (
            <span className="rounded bg-glow-violet/10 px-1.5 py-0.5 font-mono text-[10px] text-glow-violet">
              {aaPreview.slice(0, 18)}
              {aaPreview.length > 18 ? "…" : ""}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenCrispr}
            className="btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-[11px] whitespace-nowrap"
          >
            <Scissors className="h-3 w-3 text-glow-violet" /> CRISPR
          </button>
          <button
            type="button"
            onClick={onClearSelection}
            aria-label="Clear selection"
            className="flex h-7 w-7 items-center justify-center rounded-full text-mist hover:bg-ink-950/6 hover:text-frost"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* ── Mode Tabs ─────────────────────────────────────────────────── */}
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5 border-y border-ink-950/8 py-2">
        {(
          [
            { id: "replace", label: "Edit / Replace" },
            { id: "insert_before", label: `Insert before ${selection.start}` },
            { id: "insert_after", label: `Insert after ${selection.end}` },
            { id: "annotate", label: "Annotate" },
          ] as { id: PopupMode; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMode(t.id)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
              mode === t.id
                ? "bg-glow-violet/15 text-frost ring-1 ring-glow-violet/40"
                : "text-mist hover:bg-ink-950/5 hover:text-frost"
            }`}
          >
            {t.label}
          </button>
        ))}
        <span className="stat-num ml-auto text-[11px] text-mist/85">{projection.label}</span>
      </div>

      {/* ── Action Form ───────────────────────────────────────────────── */}
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-wrap items-center gap-2">
        {mode === "annotate" ? (
          <>
            <input
              value={annoName}
              onChange={(e) => setAnnoName(e.target.value)}
              placeholder="Feature label (e.g. Promoter, Kozak, CDS)"
              className="glass-panel min-w-[200px] flex-1 px-3 py-1.5 text-xs text-frost outline-none focus:border-glow-violet/50"
            />
            <select
              value={annoType}
              onChange={(e) => setAnnoType(e.target.value)}
              aria-label="Annotation type"
              className="glass-panel px-2.5 py-1.5 text-xs text-frost outline-none"
            >
              <option value="feature">Feature</option>
              <option value="CDS">CDS</option>
              <option value="promoter">Promoter</option>
              <option value="primer_bind">Primer</option>
              <option value="misc_feature">Misc</option>
            </select>
            <button
              type="submit"
              disabled={editing}
              className="btn-primary inline-flex shrink-0 items-center gap-1 px-3.5 py-1.5 text-xs whitespace-nowrap"
            >
              <Tag className="h-3.5 w-3.5" /> Add Annotation
            </button>
          </>
        ) : (
          <>
            <input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setError(null);
              }}
              spellCheck={false}
              placeholder={
                mode === "replace"
                  ? `Edit selected ${molType.toUpperCase()} bases…`
                  : `Type ${molType.toUpperCase()} bases to insert…`
              }
              aria-label="Edit selected sequence bases"
              className="glass-panel min-w-[220px] flex-1 px-3 py-1.5 font-mono text-xs tracking-wider text-frost outline-none focus:border-glow-violet/50"
            />
            <button
              type="submit"
              disabled={editing || !draftValid}
              className="btn-primary inline-flex shrink-0 items-center gap-1 px-3.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-40"
            >
              {mode === "replace" ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {editing ? "Applying…" : mode === "replace" ? "Apply Edit" : "Insert"}
            </button>
            {mode === "replace" && (
              <button
                type="button"
                disabled={editing}
                onClick={() => void handleDelete()}
                title="Delete selected bases"
                className="btn-ghost inline-flex shrink-0 items-center gap-1 border-[#c13b3b]/30 px-3 py-1.5 text-xs text-[#c13b3b] whitespace-nowrap hover:border-[#c13b3b]/60 hover:text-[#c13b3b]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            )}
          </>
        )}
      </form>

      {error && (
        <p role="alert" className="mt-2 text-[11px] text-[#c13b3b]">
          {error}
        </p>
      )}
    </div>
  );
}

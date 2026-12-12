"use client";

/**
 * Unified Workspace Center (/workspace).
 *
 * Keeps the active editable DNA/RNA/Note file front and center at all times.
 * Heavy specialized tools (Workflow Builder, CRISPR Design, 3D Structure,
 * Variants, Comparative/MSA, Ligand Docking, Nextflow Pipelines) open on
 * demand inside ToolPopupHost via the minimized buttons on the far-right rail.
 */
import { UnifiedDocumentCanvas } from "@/components/workspace/document/UnifiedDocumentCanvas";

export default function WorkspaceIde() {
  return <UnifiedDocumentCanvas />;
}

"use client";

/**
 * /workspace/dna — renders the unified editable DNA/RNA document canvas
 * directly inside the shared workspace shell (zero duplicate inspector or toolbar).
 */
import { UnifiedDocumentCanvas } from "@/components/workspace/document/UnifiedDocumentCanvas";

export default function DnaPage() {
  return <UnifiedDocumentCanvas />;
}

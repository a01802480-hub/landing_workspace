import Link from "next/link";
import {
  ArrowRight,
  Dna,
  FolderTree,
  GitCompareArrows,
  Orbit,
  Pill,
  Scissors,
  Waypoints,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { FloatIn } from "@/components/antigravity/FloatIn";
import { GlassCard } from "@/components/antigravity/GlassCard";
import { IsometricTilt } from "@/components/antigravity/IsometricTilt";

const TOOLS: { href: string; icon: LucideIcon; title: string; body: string; tags: string[] }[] = [
  {
    href: "/workspace",
    icon: Orbit,
    title: "Unified DNA & RNA Editor",
    body: "Linear/circular SeqViz maps, 1-click DNA ↔ RNA transcription, inline selection & coordinate editing popup, restriction digests, and SHA-256 edit provenance.",
    tags: ["DNA", "RNA", "SeqViz", "SHA-256"],
  },
  {
    href: "/workspace",
    icon: FolderTree,
    title: "VS Code Project Explorer",
    body: "Multi-project nested folder trees for DNA, RNA, notes, dataframes, and expandable sequence annotations with browser-local .gb/.dna/.fa/.csv parsing.",
    tags: ["Projects", "Nested Folders", "SnapGene"],
  },
  {
    href: "/workspace#structure",
    icon: Dna,
    title: "3D Structure Viewer",
    body: "3Dmol full-atom cartoons & AlphaFold pLDDT spheres synced with sequence tracks, PAE heatmaps, catalytic metal markers, and Gauss-integral writhe.",
    tags: ["RCSB PDB", "AlphaFold", "PAE", "Writhe"],
  },
  {
    href: "/workspace#crispr",
    icon: Scissors,
    title: "CRISPR sgRNA Design",
    body: "CHOPCHOP, CRISPR-GATE, and CRISPR-P 2.0 guide scoring directly on selected sequence coordinates with PAM tracks and knockout planning.",
    tags: ["CHOPCHOP", "CRISPR-GATE", "CRISPR-P"],
  },
  {
    href: "/workspace#flows",
    icon: Waypoints,
    title: "Visual DAG Workflows",
    body: "Node-based React Flow builder chaining project sequences & dataframes into CRISPR tools and Nextflow pipelines with live Server-Sent Event telemetry.",
    tags: ["React Flow", "SSE Stream", "Nextflow"],
  },
  {
    href: "/workspace#variants",
    icon: Zap,
    title: "Variant Impact & Scan",
    body: "Concurrent AlphaFold pLDDT, AlphaMissense pathogenicity, and Ensembl VEP (SIFT/PolyPhen) for single substitutions or 500-position bulk scans.",
    tags: ["AlphaMissense", "VEP SIFT", "pLDDT"],
  },
  {
    href: "/workspace#comparative",
    icon: GitCompareArrows,
    title: "Comparative & Clustal MSA",
    body: "Live UniProtKB search and FASTA ingestion paired with instant Needleman–Wunsch pairwise alignments and EBI Clustal Omega multi-sequence jobs.",
    tags: ["UniProt", "InterPro", "Clustal Omega"],
  },
  {
    href: "/workspace#interactions",
    icon: Pill,
    title: "Docking & Solvent Unfolding",
    body: "Empirical Vina-like protein–drug docking (ΔG, Kd, H-bond/VdW/clash table) and temperature-coupled solvent denaturation with 3D unfolding.",
    tags: ["ΔG / Kd", "Contacts", "3D Unfolding"],
  },
];

export function ToolGrid() {
  return (
    <section id="capabilities" className="mx-auto w-full max-w-6xl px-6 py-24">
      <FloatIn className="mb-14 text-center">
        <span className="chip mb-4">CAPABILITIES</span>
        <h2 className="text-3xl font-semibold tracking-tight text-frost sm:text-4xl">
          Eight scientific engines, one coherent file
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-mist">
          Every module shares the same active sequence, coordinates, and project tree — minimized
          when you are editing, full-powered when you click.
        </p>
      </FloatIn>
      <FloatIn stagger={0.07} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {TOOLS.map((tool) => (
          <IsometricTilt key={tool.title} className="h-full">
            <Link href={tool.href} className="block h-full">
              <GlassCard className="flex h-full flex-col p-6">
                <div className="mb-4 flex items-center justify-between">
                  <span
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink-950/10 bg-glow-violet/10 text-glow-violet"
                    aria-hidden
                  >
                    <tool.icon className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <ArrowRight aria-hidden className="h-4 w-4 text-mist/60" />
                </div>
                <h3 className="text-base font-semibold text-frost">{tool.title}</h3>
                <p className="mt-2 flex-1 text-xs leading-relaxed text-mist">{tool.body}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {tool.tags.map((t) => (
                    <span key={t} className="chip px-2 py-0.5 text-[10px]">
                      {t}
                    </span>
                  ))}
                </div>
              </GlassCard>
            </Link>
          </IsometricTilt>
        ))}
      </FloatIn>
    </section>
  );
}

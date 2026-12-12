import { FloatIn } from "@/components/antigravity/FloatIn";
import { GlassCard } from "@/components/antigravity/GlassCard";
import { Parallax } from "@/components/antigravity/Parallax";

const STEPS = [
  {
    n: "01",
    title: "Local-First Client Workspace",
    body: "Next.js 16 + React 19 + SeqViz + 3Dmol + @teselagen/bio-parsers. Sequences, edits, 6-frame amino acid scans, and .gb/.dna/.fa/.csv imports run instantaneously in your browser with Zod payload validation.",
  },
  {
    n: "02",
    title: "Hardened FastAPI Engine (36 Endpoints)",
    body: "Outermost CORS allowlisting, CSRF double-submit cookies with automatic bootstrap, strict regex/size gates, fail-closed 422 handlers, Needleman–Wunsch alignment, Gauss-integral writhe, empirical docking, and SSE DAG execution.",
  },
  {
    n: "03",
    title: "8 Live Public Bio-Databases",
    body: "24-hour TTL-cached server-side connectors for NIH NCBI Entrez, UniProtKB, InterPro, RCSB PDB, AlphaFold DB (model + PAE), AlphaMissense, Ensembl VEP, and EBI Clustal Omega — plus optional Nextflow Tower compute.",
  },
];

export function PipelineBand() {
  return (
    <section id="architecture" className="relative overflow-hidden py-24">
      <Parallax speed={0.35} className="pointer-events-none absolute inset-0 -z-10">
        <div
          className="absolute top-1/3 left-1/2 h-[42vmax] w-[42vmax] -translate-x-1/2 rounded-full opacity-50"
          style={{ background: "radial-gradient(closest-side, rgba(109,90,224,0.08), transparent 70%)" }}
        />
      </Parallax>
      <div className="mx-auto w-full max-w-6xl px-6">
        <FloatIn className="mb-14 text-center">
          <span className="chip mb-4">ARCHITECTURE</span>
          <h2 className="text-3xl font-semibold tracking-tight text-frost sm:text-4xl">
            How Protheon works under the hood
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-mist">
            A clean two-tier stack designed for speed, reproducibility, and strict security boundaries.
          </p>
        </FloatIn>
        <FloatIn stagger={0.1} className="grid gap-6 md:grid-cols-3">
          {STEPS.map((s) => (
            <GlassCard key={s.n} className="p-7" hover>
              <span className="stat-num text-gradient text-4xl font-semibold">{s.n}</span>
              <h3 className="mt-4 text-lg font-semibold text-frost">{s.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-mist">{s.body}</p>
            </GlassCard>
          ))}
        </FloatIn>
      </div>
    </section>
  );
}

import Link from "next/link";
import { Dna } from "lucide-react";

export function Footer() {
  return (
    <footer className="mx-auto w-full max-w-6xl px-6 pb-14">
      <div className="glass-card p-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 text-frost">
              <Dna className="h-5 w-5 text-glow-violet" />
              <span className="text-base font-semibold tracking-tight">Protheon</span>
            </div>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-mist">
              Unified bioinformatics workspace for DNA &amp; RNA sequence engineering, 3D structural
              analysis, CRISPR guide design, variant impact assessment, and DAG workflow execution.
            </p>
            <p className="mt-3 text-[11px] text-mist/70">
              Research preview — aggregations of public annotations and empirical models are intended
              for exploratory research and do not constitute clinical interpretation.
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold text-frost">Platform</p>
            <ul className="mt-3 space-y-2 text-xs text-mist">
              <li><Link href="/workspace" className="hover:text-frost">Unified Workspace</Link></li>
              <li><a href="#showcase" className="hover:text-frost">Interactive Preview</a></li>
              <li><a href="#capabilities" className="hover:text-frost">Capabilities</a></li>
              <li><a href="#documentation" className="hover:text-frost">Documentation</a></li>
              <li><a href="#pricing" className="hover:text-frost">Pricing</a></li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold text-frost">Connected Libraries</p>
            <ul className="mt-3 space-y-2 text-xs text-mist">
              <li><a href="https://www.ncbi.nlm.nih.gov" target="_blank" rel="noreferrer noopener" className="hover:text-frost">NIH / NCBI Entrez</a></li>
              <li><a href="https://www.uniprot.org" target="_blank" rel="noreferrer noopener" className="hover:text-frost">UniProtKB</a></li>
              <li><a href="https://www.ebi.ac.uk/interpro/" target="_blank" rel="noreferrer noopener" className="hover:text-frost">InterPro</a></li>
              <li><a href="https://alphafold.ebi.ac.uk" target="_blank" rel="noreferrer noopener" className="hover:text-frost">AlphaFold DB</a></li>
              <li><a href="https://www.rcsb.org" target="_blank" rel="noreferrer noopener" className="hover:text-frost">RCSB PDB</a></li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}

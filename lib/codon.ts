/**
 * codon.ts — DNA/RNA ↔ amino-acid helpers (standard genetic code) +
 * multi-frame amino acid & motif search engine.
 */

const DNA_COMPLEMENT: Record<string, string> = {
  A: "T", T: "A", U: "A", G: "C", C: "G",
  R: "Y", Y: "R", S: "S", W: "W", K: "M", M: "K",
  B: "V", V: "B", D: "H", H: "D", N: "N",
};

const RNA_COMPLEMENT: Record<string, string> = {
  A: "U", U: "A", T: "A", G: "C", C: "G",
  R: "Y", Y: "R", S: "S", W: "W", K: "M", M: "K",
  B: "V", V: "B", D: "H", H: "D", N: "N",
};

const CODON_TABLE: Record<string, string> = {
  TTT: "F", TTC: "F", TTA: "L", TTG: "L",
  TCT: "S", TCC: "S", TCA: "S", TCG: "S",
  TAT: "Y", TAC: "Y", TAA: "*", TAG: "*",
  TGT: "C", TGC: "C", TGA: "*", TGG: "W",
  CTT: "L", CTC: "L", CTA: "L", CTG: "L",
  CCT: "P", CCC: "P", CCA: "P", CCG: "P",
  CAT: "H", CAC: "H", CAA: "Q", CAG: "Q",
  CGT: "R", CGC: "R", CGA: "R", CGG: "R",
  ATT: "I", ATC: "I", ATA: "I", ATG: "M",
  ACT: "T", ACC: "T", ACA: "T", ACG: "T",
  AAT: "N", AAC: "N", AAA: "K", AAG: "K",
  AGT: "S", AGC: "S", AGA: "R", AGG: "R",
  GTT: "V", GTC: "V", GTA: "V", GTG: "V",
  GCT: "A", GCC: "A", GCA: "A", GCG: "A",
  GAT: "D", GAC: "D", GAA: "E", GAG: "E",
  GGT: "G", GGC: "G", GGA: "G", GGG: "G",
};

export interface AminoAcidInfo {
  code: string;
  three: string;
  name: string;
  property: "hydrophobic" | "polar" | "positive" | "negative" | "special" | "stop";
  codons: string[];
}

export const AMINO_ACIDS: AminoAcidInfo[] = [
  { code: "A", three: "Ala", name: "Alanine", property: "hydrophobic", codons: ["GCT", "GCC", "GCA", "GCG"] },
  { code: "R", three: "Arg", name: "Arginine", property: "positive", codons: ["CGT", "CGC", "CGA", "CGG", "AGA", "AGG"] },
  { code: "N", three: "Asn", name: "Asparagine", property: "polar", codons: ["AAT", "AAC"] },
  { code: "D", three: "Asp", name: "Aspartic acid", property: "negative", codons: ["GAT", "GAC"] },
  { code: "C", three: "Cys", name: "Cysteine", property: "special", codons: ["TGT", "TGC"] },
  { code: "Q", three: "Gln", name: "Glutamine", property: "polar", codons: ["CAA", "CAG"] },
  { code: "E", three: "Glu", name: "Glutamic acid", property: "negative", codons: ["GAA", "GAG"] },
  { code: "G", three: "Gly", name: "Glycine", property: "special", codons: ["GGT", "GGC", "GGA", "GGG"] },
  { code: "H", three: "His", name: "Histidine", property: "positive", codons: ["CAT", "CAC"] },
  { code: "I", three: "Ile", name: "Isoleucine", property: "hydrophobic", codons: ["ATT", "ATC", "ATA"] },
  { code: "L", three: "Leu", name: "Leucine", property: "hydrophobic", codons: ["TTA", "TTG", "CTT", "CTC", "CTA", "CTG"] },
  { code: "K", three: "Lys", name: "Lysine", property: "positive", codons: ["AAA", "AAG"] },
  { code: "M", three: "Met", name: "Methionine", property: "hydrophobic", codons: ["ATG"] },
  { code: "F", three: "Phe", name: "Phenylalanine", property: "hydrophobic", codons: ["TTT", "TTC"] },
  { code: "P", three: "Pro", name: "Proline", property: "special", codons: ["CCT", "CCC", "CCA", "CCG"] },
  { code: "S", three: "Ser", name: "Serine", property: "polar", codons: ["TCT", "TCC", "TCA", "TCG", "AGT", "AGC"] },
  { code: "T", three: "Thr", name: "Threonine", property: "polar", codons: ["ACT", "ACC", "ACA", "ACG"] },
  { code: "W", three: "Trp", name: "Tryptophan", property: "hydrophobic", codons: ["TGG"] },
  { code: "Y", three: "Tyr", name: "Tyrosine", property: "polar", codons: ["TAT", "TAC"] },
  { code: "V", three: "Val", name: "Valine", property: "hydrophobic", codons: ["GTT", "GTC", "GTA", "GTG"] },
  { code: "*", three: "Stop", name: "Stop codon", property: "stop", codons: ["TAA", "TAG", "TGA"] },
];

const AA_BY_LOOKUP = new Map<string, AminoAcidInfo>();
for (const aa of AMINO_ACIDS) {
  AA_BY_LOOKUP.set(aa.code.toLowerCase(), aa);
  AA_BY_LOOKUP.set(aa.three.toLowerCase(), aa);
  AA_BY_LOOKUP.set(aa.name.toLowerCase(), aa);
}

/** Resolve a single amino acid by 1-letter code, 3-letter code, or full name. */
export function resolveAminoAcid(query: string): AminoAcidInfo | null {
  const clean = query.trim().toLowerCase();
  if (!clean) return null;
  const exact = AA_BY_LOOKUP.get(clean);
  if (exact) return exact;
  if (clean.length >= 3) {
    return AMINO_ACIDS.find((aa) => aa.name.toLowerCase().startsWith(clean)) ?? null;
  }
  return null;
}

/** Reverse complement of a DNA or RNA sequence (unknown bases pass through). */
export function reverseComplement(seq: string, isRna?: boolean): string {
  const rna = isRna ?? (seq.toUpperCase().includes("U") && !seq.toUpperCase().includes("T"));
  const table = rna ? RNA_COMPLEMENT : DNA_COMPLEMENT;
  return seq
    .split("")
    .reverse()
    .map((b) => table[b.toUpperCase()] ?? b)
    .join("");
}

/**
 * Translate a DNA or RNA nucleotide sequence from `offset` (0-based frame) to the end.
 * Unknown/ambiguous codons render as "X"; stop codons as "*".
 */
export function translate(seq: string, offset: number): string {
  const dna = seq.toUpperCase().replace(/U/g, "T");
  const out: string[] = [];
  for (let i = offset; i + 2 < dna.length; i += 3) {
    out.push(CODON_TABLE[dna.slice(i, i + 3)] ?? "X");
  }
  return out.join("");
}

export interface SequenceSearchHit {
  /** 1-based inclusive coordinates on the forward strand. */
  start: number;
  end: number;
  strand: 1 | -1;
  /** Reading frame ("+1", "+2", "+3", "-1", "-2", "-3") or "nt" for nucleotide hits. */
  frame: string;
  kind: "amino_acid" | "peptide" | "nucleotide";
  label: string;
  codon: string;
}

/**
 * Search a DNA or RNA sequence for a specific amino acid (by 1-letter, 3-letter,
 * or full name like "Methionine" / "Met" / "M"), a peptide motif (e.g. "RGD",
 * "MKT"), or a nucleotide motif across all 6 reading frames.
 */
export function searchAminoAcidsInSequence(
  seq: string,
  rawQuery: string,
  maxHits = 60,
): { resolvedAa: AminoAcidInfo | null; hits: SequenceSearchHit[] } {
  const query = rawQuery.trim();
  if (!query || seq.length < 3) return { resolvedAa: null, hits: [] };

  const upperSeq = seq.toUpperCase();
  const isRna = upperSeq.includes("U") && !upperSeq.includes("T");
  const dna = upperSeq.replace(/U/g, "T");
  const rc = reverseComplement(dna, false);
  const hits: SequenceSearchHit[] = [];

  const aa = resolveAminoAcid(query);
  const peptideTarget = aa ? aa.code : query.toUpperCase().replace(/[^A-Z*]/g, "");

  // 1. Six-frame amino acid / peptide scan
  if (peptideTarget.length > 0 && (aa !== null || /^[ACDEFGHIKLMNPQRSTVWY*]{2,30}$/.test(peptideTarget))) {
    const k = peptideTarget.length;
    const label = aa ? `${aa.name} (${aa.three}/${aa.code})` : peptideTarget;
    const kind: "amino_acid" | "peptide" = k === 1 ? "amino_acid" : "peptide";

    // Forward frames (+1, +2, +3)
    for (let offset = 0; offset < 3 && hits.length < maxHits; offset++) {
      const prot = translate(dna, offset);
      let idx = prot.indexOf(peptideTarget);
      while (idx !== -1 && hits.length < maxHits) {
        const start = offset + idx * 3 + 1;
        const end = start + k * 3 - 1;
        const rawCodon = upperSeq.slice(start - 1, end);
        hits.push({ start, end, strand: 1, frame: `+${offset + 1}`, kind, label, codon: rawCodon });
        idx = prot.indexOf(peptideTarget, idx + 1);
      }
    }

    // Reverse frames (-1, -2, -3)
    for (let offset = 0; offset < 3 && hits.length < maxHits; offset++) {
      const prot = translate(rc, offset);
      let idx = prot.indexOf(peptideTarget);
      while (idx !== -1 && hits.length < maxHits) {
        const rcStart0 = offset + idx * 3;
        const rcEnd0 = rcStart0 + k * 3;
        const start = dna.length - rcEnd0 + 1;
        const end = dna.length - rcStart0;
        const rawCodon = rc.slice(rcStart0, rcEnd0);
        hits.push({
          start,
          end,
          strand: -1,
          frame: `-${offset + 1}`,
          kind,
          label,
          codon: isRna ? rawCodon.replace(/T/g, "U") : rawCodon,
        });
        idx = prot.indexOf(peptideTarget, idx + 1);
      }
    }
  }

  // 2. Direct nucleotide/codon match when query is ≥3 nt of [ACGTU]
  const ntQuery = query.toUpperCase().replace(/\s+/g, "");
  if (ntQuery.length >= 3 && /^[ACGTU]{3,60}$/.test(ntQuery) && hits.length < maxHits) {
    const ntDna = ntQuery.replace(/U/g, "T");
    let pos = dna.indexOf(ntDna);
    while (pos !== -1 && hits.length < maxHits) {
      const start = pos + 1;
      const end = pos + ntDna.length;
      hits.push({
        start,
        end,
        strand: 1,
        frame: "nt+",
        kind: "nucleotide",
        label: ntQuery,
        codon: upperSeq.slice(pos, pos + ntDna.length),
      });
      pos = dna.indexOf(ntDna, pos + 1);
    }
  }

  hits.sort((a, b) => a.start - b.start);
  return { resolvedAa: aa, hits };
}

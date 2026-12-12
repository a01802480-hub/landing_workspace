"use client";

/**
 * projectTree.tsx — VS Code-style project, folder, file & annotation tree store.
 *
 * Manages multiple projects, arbitrarily nested folders, editable files
 * (DNA, RNA, notes, annotations, workflows, dataframes), and per-document
 * interactive blocks (Google Docs / Benchling feel). Synchronizes
 * bidirectionally with WorkspaceProvider so every sequence edit, DNA↔RNA
 * conversion, or annotation update persists back into the active tree file
 * and registers into `resources` for drag-and-drop into the Workflow Builder.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { storageRead, storageWrite } from "@/lib/persistence";
import {
  createBlankSequence,
  inferMoleculeType,
  type MoleculeType,
  type WorkspaceSequence,
} from "@/lib/sequences";
import {
  MAX_PERSIST_BP,
  validateDataframePayload,
  validateSequencePayload,
  type DataframeData,
  type Resource,
} from "@/lib/resources";
import { useWorkspace } from "@/lib/workspaceStore";

export type TreeFileType = "dna" | "rna" | "note" | "annotation" | "workflow" | "dataframe";

export type DocumentBlockKind =
  | "note"
  | "structure"
  | "crispr"
  | "variants"
  | "comparative"
  | "interactions"
  | "pipelines"
  | "features"
  | "digest";

export interface DocumentBlock {
  id: string;
  kind: DocumentBlockKind;
  title: string;
  /** Editable body text for note blocks. */
  content?: string;
  /** Optional parameter hints (e.g., pdbId, uniprotId, query). */
  config?: Record<string, string>;
}

export interface ProjectMeta {
  id: string;
  name: string;
  createdAt: number;
}

export interface TreeNode {
  id: string;
  projectId: string;
  parentId: string | null;
  kind: "folder" | "file";
  name: string;
  fileType?: TreeFileType;
  createdAt: number;
  updatedAt: number;
  /** Linked WorkspaceSequence for dna/rna files. */
  sequence?: WorkspaceSequence;
  /** Free-form document notes / protocol text (Google Docs style). */
  notes?: string;
  /** Embedded live tool/note blocks inside this document. */
  blocks?: DocumentBlock[];
  /** Tabular payload for dataframe files. */
  dataframe?: DataframeData;
  /** Linked resource ID for drag-and-drop onto FlowCanvas. */
  resourceId?: string;
}

interface PersistedTree {
  version: 1;
  projects: ProjectMeta[];
  activeProjectId: string;
  nodes: TreeNode[];
  activeFileId: string | null;
}

const TREE_KEY = "workspace:projectTree:v1";

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeStarterTree(): PersistedTree {
  const now = Date.now();
  const projectId = "proj-default";
  const fConstructs = "folder-constructs";
  const fRna = "folder-rna";
  const fNotes = "folder-notes";

  const dnaSeq = createBlankSequence(
    "pBR322_Starter",
    "dna",
    "TTCTCATGTTTGACAGCTTATCATCGATAAGCTTTAATGCGGTAGTTTATCACAGTTAAATTGCTAACGCAGTCAGGCACCGTGTATGAAATCTAACAATGCGCTCATCGTCATCCTCGGCACCGTCACCCTGGATGCTGTAGGCATAGGCTTGGTTATGCCGGTACTGCCGGGCCTCTTGCGGGATATCGTCCATTCCGACAGCATCGCCAGTCACTATGGCGTGCTGCTAGCGCTATATGCGTTGATGCAATTTCTATGCGCACCCGTTCTCGGAGCACTGTCCGACCGCTTTGGCCGCCGCCCAGTCCTGCTCGCTTCGCTACTTGGAGCCACTATCGACTACGCGATCATGGCGACCACACCCGTCCTGTGG",
    true,
  );
  dnaSeq.accession = "J01749";
  dnaSeq.description = "Starter editable plasmid region (load full J01749 or any NCBI GenBank entry from the top search bar).";
  dnaSeq.annotations = [
    { name: "TetR Promoter", start: 1, end: 42, direction: 1, color: "#2a78d6", type: "promoter" },
    { name: "tetA Coding Region", start: 86, end: 360, direction: 1, color: "#0e9e7a", type: "CDS" },
  ];
  dnaSeq.features = [
    { key: "promoter:1:42:0", name: "TetR Promoter", type: "promoter", start: 1, end: 42, strand: 1, color: "#2a78d6" },
    { key: "CDS:86:360:1", name: "tetA Coding Region", type: "CDS", start: 86, end: 360, strand: 1, color: "#0e9e7a" },
  ];

  const rnaSeq = createBlankSequence(
    "GFP_mRNA_Transcript",
    "rna",
    "AUGAGUAAGGGAGAAGAACUUUUCACUGGAGUUGUCCCAUUUCUUGUUGAAUUAGAUGGUGAUGUUAAUGGGCACAAAUUUUCUGUCAGUGGAGAGGGUGAAGGUGAUGCAACAUACGGAAAACUUACCCUUAAAUUUAUUUGCACUACUGGAAAACUACCUGUUCCAUGGCCAACACUUGUCACUACUUUCUCUUAUGGUGUUCAAUGCUUUUCAAGAUACCCAGAUCAUAUGAAGCGUCACGACUUCUUCAAGAGCGCCAUGCCUGAAGGUUAUGUGCAGGAAAGAACUAUAUUUUUCAAAGAUGACGGGAACUACAAGACACGUGCUGAAGUCAAGUUUGAAGGUGA",
    false,
  );
  rnaSeq.description = "Editable synthetic GFP mRNA transcript (RNA mode with U bases and 6-frame amino acid search).";
  rnaSeq.annotations = [
    { name: "5' Start Codon (AUG)", start: 1, end: 3, direction: 1, color: "#8e5bd8", type: "misc_feature" },
    { name: "Chromophore Motif (SYG)", start: 193, end: 201, direction: 1, color: "#d17a2a", type: "misc_feature" },
  ];
  rnaSeq.features = [
    { key: "misc_feature:1:3:0", name: "5' Start Codon (AUG)", type: "misc_feature", start: 1, end: 3, strand: 1, color: "#8e5bd8" },
    { key: "misc_feature:193:201:1", name: "Chromophore Motif (SYG)", type: "misc_feature", start: 193, end: 201, strand: 1, color: "#d17a2a" },
  ];

  const fileDna = "file-pbr322";
  const fileRna = "file-gfp-rna";
  const fileNote = "file-protocol";

  return {
    version: 1,
    projects: [{ id: projectId, name: "Genome Engineering", createdAt: now }],
    activeProjectId: projectId,
    activeFileId: fileDna,
    nodes: [
      { id: fConstructs, projectId, parentId: null, kind: "folder", name: "DNA Constructs", createdAt: now, updatedAt: now },
      { id: fRna, projectId, parentId: null, kind: "folder", name: "RNA Transcripts", createdAt: now, updatedAt: now },
      { id: fNotes, projectId, parentId: null, kind: "folder", name: "Notes & Annotations", createdAt: now, updatedAt: now },
      {
        id: fileDna,
        projectId,
        parentId: fConstructs,
        kind: "file",
        fileType: "dna",
        name: "pBR322_Starter.dna",
        createdAt: now,
        updatedAt: now,
        sequence: dnaSeq,
        notes: "Edit bases directly, switch between DNA and RNA, highlight regions to annotate or send to CRISPR, and insert analysis blocks from the left toolbar.",
        blocks: [{ id: "blk-features-1", kind: "features", title: "Feature Annotations" }],
        resourceId: "res-file-pbr322",
      },
      {
        id: fileRna,
        projectId,
        parentId: fRna,
        kind: "file",
        fileType: "rna",
        name: "GFP_mRNA_Transcript.rna",
        createdAt: now,
        updatedAt: now,
        sequence: rnaSeq,
        notes: "Synthetic GFP mRNA transcript. Try searching 'Met', 'SYG', or 'Trp' in the top Amino Acid search bar.",
        blocks: [{ id: "blk-features-2", kind: "features", title: "Feature Annotations" }],
        resourceId: "res-file-gfp-rna",
      },
      {
        id: fileNote,
        projectId,
        parentId: fNotes,
        kind: "file",
        fileType: "note",
        name: "Design_Protocol.md",
        createdAt: now,
        updatedAt: now,
        notes: "# Experiment Protocol\n\n1. Load or create a DNA/RNA sequence in the explorer tree.\n2. Use the top search bar to fetch records from NIH GenBank, UniProt, or InterPro, or locate amino acids across reading frames.\n3. Insert 3D Structure, CRISPR, Variant Scan, or Docking blocks from the left toolbar popup.\n4. Drag any file from the Project Explorer onto the Workflow Builder on the right to orchestrate a DAG run.",
        blocks: [],
      },
    ],
  };
}

function validatePersistedTree(raw: unknown): PersistedTree | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<PersistedTree>;
  if (obj.version !== 1 || !Array.isArray(obj.projects) || !Array.isArray(obj.nodes)) return null;
  const projects = obj.projects
    .filter((p): p is ProjectMeta => Boolean(p && typeof p.id === "string" && typeof p.name === "string"))
    .slice(0, 30);
  if (projects.length === 0) return null;

  const nodes: TreeNode[] = [];
  for (const rawNode of obj.nodes.slice(0, 400)) {
    if (!rawNode || typeof rawNode !== "object") continue;
    const n = rawNode as Partial<TreeNode>;
    if (typeof n.id !== "string" || typeof n.projectId !== "string" || typeof n.name !== "string") continue;
    if (n.kind !== "folder" && n.kind !== "file") continue;
    const seq = n.sequence ? validateSequencePayload(n.sequence) ?? undefined : undefined;
    const df = n.dataframe ? validateDataframePayload(n.dataframe) ?? undefined : undefined;
    const blocks = Array.isArray(n.blocks)
      ? n.blocks
          .filter((b): b is DocumentBlock => Boolean(b && typeof b.id === "string" && typeof b.kind === "string" && typeof b.title === "string"))
          .slice(0, 30)
      : undefined;
    nodes.push({
      id: n.id,
      projectId: n.projectId,
      parentId: typeof n.parentId === "string" ? n.parentId : null,
      kind: n.kind,
      name: n.name.slice(0, 120),
      fileType: n.fileType,
      createdAt: typeof n.createdAt === "number" ? n.createdAt : Date.now(),
      updatedAt: typeof n.updatedAt === "number" ? n.updatedAt : Date.now(),
      sequence: seq,
      notes: typeof n.notes === "string" ? n.notes.slice(0, 50_000) : undefined,
      blocks,
      dataframe: df,
      resourceId: typeof n.resourceId === "string" ? n.resourceId : undefined,
    });
  }

  const activeProjectId = projects.some((p) => p.id === obj.activeProjectId) ? obj.activeProjectId! : projects[0].id;
  const activeFileId =
    typeof obj.activeFileId === "string" && nodes.some((n) => n.id === obj.activeFileId && n.kind === "file")
      ? obj.activeFileId
      : nodes.find((n) => n.projectId === activeProjectId && n.kind === "file")?.id ?? null;

  return { version: 1, projects, activeProjectId, nodes, activeFileId };
}

interface ProjectTreeContextValue {
  projects: ProjectMeta[];
  activeProjectId: string;
  activeProject: ProjectMeta | null;
  nodes: TreeNode[];
  projectNodes: TreeNode[];
  activeFileId: string | null;
  activeFile: TreeNode | null;
  hydrated: boolean;
  /** Project CRUD */
  createProject: (name: string) => string;
  selectProject: (projectId: string) => void;
  renameProject: (projectId: string, name: string) => void;
  deleteProject: (projectId: string) => void;
  /** Folder & File CRUD */
  createFolder: (name: string, parentId?: string | null) => string;
  createFile: (opts: {
    name: string;
    fileType: TreeFileType;
    parentId?: string | null;
    sequence?: WorkspaceSequence;
    notes?: string;
    dataframe?: DataframeData;
    openImmediately?: boolean;
  }) => string;
  openFile: (fileId: string) => void;
  renameNode: (nodeId: string, name: string) => void;
  moveNode: (nodeId: string, newParentId: string | null) => void;
  deleteNode: (nodeId: string) => void;
  /** Document content & blocks */
  updateFileNotes: (fileId: string, notes: string) => void;
  addBlockToActiveFile: (kind: DocumentBlockKind, title: string, config?: Record<string, string>) => void;
  updateBlock: (fileId: string, blockId: string, patch: Partial<Pick<DocumentBlock, "title" | "content" | "config">>) => void;
  removeBlock: (fileId: string, blockId: string) => void;
  /** Register/ensure a tree file is available in WorkspaceProvider.resources for workflow drag-and-drop. */
  ensureFileResource: (node: TreeNode) => string | null;
}

const ProjectTreeContext = createContext<ProjectTreeContextValue | null>(null);

export function ProjectTreeProvider({ children }: { children: ReactNode }) {
  const { sequence, setSequence, addResource, resources, hydrated: workspaceHydrated } = useWorkspace();
  const [tree, setTree] = useState<PersistedTree>(() => makeStarterTree());
  const [hydrated, setHydrated] = useState(false);
  const skipPersist = useRef(true);
  const syncingFromTree = useRef(false);

  // Hydrate persisted tree after mount (static-export hydration safe).
  useEffect(() => {
    const stored = storageRead<unknown>(TREE_KEY);
    const valid = validatePersistedTree(stored);
    if (valid) {
      setTree(valid);
    }
    skipPersist.current = false;
    setHydrated(true);
  }, []);

  // Persist tree changes (guarding huge sequence payloads).
  useEffect(() => {
    if (!hydrated || skipPersist.current) return;
    const safeNodes = tree.nodes.map((n) =>
      n.sequence && n.sequence.seq.length > MAX_PERSIST_BP ? { ...n, sequence: undefined } : n,
    );
    storageWrite(TREE_KEY, { ...tree, nodes: safeNodes });
  }, [tree, hydrated]);

  // On initial hydration, if WorkspaceProvider has no sequence yet, push the active tree file's sequence into it.
  const seededRef = useRef(false);
  useEffect(() => {
    if (!hydrated || !workspaceHydrated || seededRef.current) return;
    seededRef.current = true;
    const active = tree.nodes.find((n) => n.id === tree.activeFileId);
    if (!sequence && active?.sequence) {
      syncingFromTree.current = true;
      setSequence(active.sequence);
    }
    // Register all starter sequence/dataframe files into resources so workflow drag works right away.
    for (const n of tree.nodes) {
      if (n.kind === "file" && n.sequence && n.resourceId && !resources.some((r) => r.id === n.resourceId)) {
        addResource({
          id: n.resourceId,
          kind: "sequence",
          name: n.name,
          createdAt: n.createdAt,
          payload: n.sequence,
        });
      }
    }
  }, [hydrated, workspaceHydrated, tree, sequence, setSequence, addResource, resources]);

  // Sync edits made in WorkspaceProvider back into the active DNA/RNA file node.
  useEffect(() => {
    if (!hydrated || !sequence) return;
    if (syncingFromTree.current) {
      syncingFromTree.current = false;
      return;
    }
    setTree((prev) => {
      if (!prev.activeFileId) return prev;
      const idx = prev.nodes.findIndex((n) => n.id === prev.activeFileId);
      if (idx === -1) return prev;
      const cur = prev.nodes[idx];
      if (cur.kind !== "file" || (cur.fileType !== "dna" && cur.fileType !== "rna")) return prev;
      const nextMol = inferMoleculeType(sequence);
      if (
        cur.sequence?.seq === sequence.seq &&
        cur.sequence?.revision === sequence.revision &&
        cur.sequence?.name === sequence.name &&
        cur.sequence?.circular === sequence.circular &&
        cur.sequence?.description === sequence.description &&
        cur.sequence?.annotations.length === sequence.annotations.length &&
        cur.fileType === nextMol
      ) {
        return prev;
      }
      const nextNodes = [...prev.nodes];
      nextNodes[idx] = {
        ...cur,
        fileType: nextMol,
        sequence,
        updatedAt: Date.now(),
      };
      return { ...prev, nodes: nextNodes };
    });
  }, [sequence, hydrated]);

  const ensureFileResource = useCallback(
    (node: TreeNode): string | null => {
      if (node.kind !== "file") return null;
      const resId = node.resourceId ?? `res-${node.id}`;
      if (node.sequence) {
        const res: Resource = {
          id: resId,
          kind: "sequence",
          name: node.name,
          createdAt: node.createdAt,
          payload: node.sequence,
        };
        addResource(res);
        return resId;
      }
      if (node.dataframe) {
        const res: Resource = {
          id: resId,
          kind: "dataframe",
          name: node.name,
          createdAt: node.createdAt,
          dataframe: node.dataframe,
        };
        addResource(res);
        return resId;
      }
      return null;
    },
    [addResource],
  );

  const createProject = useCallback((name: string): string => {
    const id = uid("proj");
    const folderId = uid("folder");
    const now = Date.now();
    const clean = name.trim().slice(0, 80) || "Untitled Project";
    setTree((prev) => ({
      ...prev,
      projects: [...prev.projects, { id, name: clean, createdAt: now }],
      activeProjectId: id,
      activeFileId: null,
      nodes: [
        ...prev.nodes,
        { id: folderId, projectId: id, parentId: null, kind: "folder", name: "Sequences", createdAt: now, updatedAt: now },
      ],
    }));
    return id;
  }, []);

  const selectProject = useCallback((projectId: string) => {
    setTree((prev) => {
      if (!prev.projects.some((p) => p.id === projectId)) return prev;
      const firstFile = prev.nodes.find((n) => n.projectId === projectId && n.kind === "file") ?? null;
      if (firstFile?.sequence) {
        syncingFromTree.current = true;
        setSequence(firstFile.sequence);
      }
      return { ...prev, activeProjectId: projectId, activeFileId: firstFile?.id ?? null };
    });
  }, [setSequence]);

  const renameProject = useCallback((projectId: string, name: string) => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    setTree((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, name: clean } : p)),
    }));
  }, []);

  const deleteProject = useCallback((projectId: string) => {
    setTree((prev) => {
      if (prev.projects.length <= 1) return prev;
      const remaining = prev.projects.filter((p) => p.id !== projectId);
      const nodes = prev.nodes.filter((n) => n.projectId !== projectId);
      const nextProj = prev.activeProjectId === projectId ? remaining[0].id : prev.activeProjectId;
      const nextFile =
        prev.activeProjectId === projectId
          ? nodes.find((n) => n.projectId === nextProj && n.kind === "file")?.id ?? null
          : prev.activeFileId;
      return { ...prev, projects: remaining, nodes, activeProjectId: nextProj, activeFileId: nextFile };
    });
  }, []);

  const createFolder = useCallback((name: string, parentId: string | null = null): string => {
    const id = uid("folder");
    const now = Date.now();
    const clean = name.trim().slice(0, 80) || "New Folder";
    setTree((prev) => ({
      ...prev,
      nodes: [
        ...prev.nodes,
        { id, projectId: prev.activeProjectId, parentId, kind: "folder", name: clean, createdAt: now, updatedAt: now },
      ],
    }));
    return id;
  }, []);

  const createFile = useCallback(
    (opts: {
      name: string;
      fileType: TreeFileType;
      parentId?: string | null;
      sequence?: WorkspaceSequence;
      notes?: string;
      dataframe?: DataframeData;
      openImmediately?: boolean;
    }): string => {
      const id = uid("file");
      const now = Date.now();
      const resourceId = `res-${id}`;
      const cleanName = opts.name.trim().slice(0, 100) || `Untitled.${opts.fileType}`;
      let seq = opts.sequence;
      if (!seq && (opts.fileType === "dna" || opts.fileType === "rna")) {
        seq = createBlankSequence(cleanName.replace(/\.(dna|rna|fa|gb)$/i, ""), opts.fileType as MoleculeType);
      }
      const newNode: TreeNode = {
        id,
        projectId: tree.activeProjectId,
        parentId: opts.parentId ?? null,
        kind: "file",
        fileType: opts.fileType,
        name: cleanName,
        createdAt: now,
        updatedAt: now,
        sequence: seq,
        notes: opts.notes ?? (opts.fileType === "note" ? "# Research Note\n\n" : ""),
        blocks: seq ? [{ id: uid("blk"), kind: "features", title: "Feature Annotations" }] : [],
        dataframe: opts.dataframe,
        resourceId: seq || opts.dataframe ? resourceId : undefined,
      };
      setTree((prev) => ({
        ...prev,
        nodes: [...prev.nodes, { ...newNode, projectId: prev.activeProjectId }],
        activeFileId: opts.openImmediately !== false ? id : prev.activeFileId,
      }));
      if (seq && opts.openImmediately !== false) {
        syncingFromTree.current = true;
        setSequence(seq);
      }
      if (seq) {
        addResource({ id: resourceId, kind: "sequence", name: cleanName, createdAt: now, payload: seq });
      } else if (opts.dataframe) {
        addResource({ id: resourceId, kind: "dataframe", name: cleanName, createdAt: now, dataframe: opts.dataframe });
      }
      return id;
    },
    [tree.activeProjectId, setSequence, addResource],
  );

  const openFile = useCallback(
    (fileId: string) => {
      const target = tree.nodes.find((n) => n.id === fileId && n.kind === "file");
      if (!target) return;
      setTree((prev) => ({ ...prev, activeFileId: fileId }));
      if (target.sequence) {
        syncingFromTree.current = true;
        setSequence(target.sequence);
      }
    },
    [tree.nodes, setSequence],
  );

  const renameNode = useCallback((nodeId: string, name: string) => {
    const clean = name.trim().slice(0, 100);
    if (!clean) return;
    setTree((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              name: clean,
              sequence: n.sequence ? { ...n.sequence, name: clean.replace(/\.(dna|rna|fa|gb)$/i, "") } : undefined,
              updatedAt: Date.now(),
            }
          : n,
      ),
    }));
  }, []);

  const moveNode = useCallback((nodeId: string, newParentId: string | null) => {
    setTree((prev) => {
      if (nodeId === newParentId) return prev;
      // Prevent dropping a folder into its own descendant
      let cursor = newParentId;
      while (cursor) {
        if (cursor === nodeId) return prev;
        const parent = prev.nodes.find((n) => n.id === cursor);
        cursor = parent?.parentId ?? null;
      }
      return {
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, parentId: newParentId, updatedAt: Date.now() } : n)),
      };
    });
  }, []);

  const deleteNode = useCallback((nodeId: string) => {
    setTree((prev) => {
      const toRemove = new Set<string>([nodeId]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const n of prev.nodes) {
          if (n.parentId && toRemove.has(n.parentId) && !toRemove.has(n.id)) {
            toRemove.add(n.id);
            grew = true;
          }
        }
      }
      const nextNodes = prev.nodes.filter((n) => !toRemove.has(n.id));
      const nextActive =
        prev.activeFileId && toRemove.has(prev.activeFileId)
          ? nextNodes.find((n) => n.projectId === prev.activeProjectId && n.kind === "file")?.id ?? null
          : prev.activeFileId;
      return { ...prev, nodes: nextNodes, activeFileId: nextActive };
    });
  }, []);

  const updateFileNotes = useCallback((fileId: string, notes: string) => {
    setTree((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === fileId ? { ...n, notes, updatedAt: Date.now() } : n)),
    }));
  }, []);

  const addBlockToActiveFile = useCallback(
    (kind: DocumentBlockKind, title: string, config?: Record<string, string>) => {
      setTree((prev) => {
        if (!prev.activeFileId) return prev;
        const block: DocumentBlock = {
          id: uid("blk"),
          kind,
          title,
          content: kind === "note" ? "" : undefined,
          config,
        };
        return {
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === prev.activeFileId
              ? { ...n, blocks: [...(n.blocks ?? []), block], updatedAt: Date.now() }
              : n,
          ),
        };
      });
    },
    [],
  );

  const updateBlock = useCallback(
    (fileId: string, blockId: string, patch: Partial<Pick<DocumentBlock, "title" | "content" | "config">>) => {
      setTree((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === fileId
            ? {
                ...n,
                blocks: (n.blocks ?? []).map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
                updatedAt: Date.now(),
              }
            : n,
        ),
      }));
    },
    [],
  );

  const removeBlock = useCallback((fileId: string, blockId: string) => {
    setTree((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === fileId
          ? { ...n, blocks: (n.blocks ?? []).filter((b) => b.id !== blockId), updatedAt: Date.now() }
          : n,
      ),
    }));
  }, []);

  const activeProject = useMemo(
    () => tree.projects.find((p) => p.id === tree.activeProjectId) ?? null,
    [tree.projects, tree.activeProjectId],
  );

  const projectNodes = useMemo(
    () => tree.nodes.filter((n) => n.projectId === tree.activeProjectId),
    [tree.nodes, tree.activeProjectId],
  );

  const activeFile = useMemo(
    () => tree.nodes.find((n) => n.id === tree.activeFileId) ?? null,
    [tree.nodes, tree.activeFileId],
  );

  const value = useMemo<ProjectTreeContextValue>(
    () => ({
      projects: tree.projects,
      activeProjectId: tree.activeProjectId,
      activeProject,
      nodes: tree.nodes,
      projectNodes,
      activeFileId: tree.activeFileId,
      activeFile,
      hydrated,
      createProject,
      selectProject,
      renameProject,
      deleteProject,
      createFolder,
      createFile,
      openFile,
      renameNode,
      moveNode,
      deleteNode,
      updateFileNotes,
      addBlockToActiveFile,
      updateBlock,
      removeBlock,
      ensureFileResource,
    }),
    [
      tree,
      activeProject,
      projectNodes,
      activeFile,
      hydrated,
      createProject,
      selectProject,
      renameProject,
      deleteProject,
      createFolder,
      createFile,
      openFile,
      renameNode,
      moveNode,
      deleteNode,
      updateFileNotes,
      addBlockToActiveFile,
      updateBlock,
      removeBlock,
      ensureFileResource,
    ],
  );

  return <ProjectTreeContext.Provider value={value}>{children}</ProjectTreeContext.Provider>;
}

export function useProjectTree(): ProjectTreeContextValue {
  const ctx = useContext(ProjectTreeContext);
  if (!ctx) throw new Error("useProjectTree must be used inside ProjectTreeProvider.");
  return ctx;
}

"use client";

/**
 * ProjectExplorerColumn — VS Code-style project, folder, file & annotation tree.
 *
 * Sits on the right side next to the Workflow Builder and the far-right
 * Inspector. Supports:
 *  - Switching & creating projects
 *  - Arbitrarily nested folders (create, rename, drag-to-move, delete)
 *  - Creating new DNA, RNA, Note, Annotation, and Workflow files anywhere in the tree
 *  - Importing .gb / .dna / .fa / .csv / .tsv files by browse or drag-and-drop
 *  - Expanding any DNA/RNA file to inspect, click, or add sequence annotations
 *  - Dragging any file directly onto the Workflow Builder canvas (RESOURCE_DROP_MIME)
 */
import { useCallback, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Dna,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Orbit,
  Pencil,
  Plus,
  Table2,
  Tag,
  Trash2,
  Upload,
  Waypoints,
  X,
} from "lucide-react";
import { useIde } from "@/lib/ide";
import { useProjectTree, type TreeFileType, type TreeNode } from "@/lib/projectTree";
import { RESOURCE_DROP_MIME, parseFileToResources } from "@/lib/resources";
import { inferMoleculeType } from "@/lib/sequences";
import { useWorkspace } from "@/lib/workspaceStore";

const TREE_MOVE_MIME = "application/protheon-tree-node";

type CreatePrompt = {
  kind: "folder" | "project" | "file" | "annotation";
  fileType?: TreeFileType;
  parentId: string | null;
  targetFileId?: string;
};

export function ProjectExplorerColumn() {
  const {
    projects,
    activeProjectId,
    projectNodes,
    activeFileId,
    createProject,
    selectProject,
    createFolder,
    createFile,
    openFile,
    renameNode,
    moveNode,
    deleteNode,
    ensureFileResource,
  } = useProjectTree();
  const { setSelection, annotateSelection, sequence } = useWorkspace();
  const { showExplorer, setShowExplorer, closePopup } = useIde();
  const router = useRouter();
  const pathname = usePathname();

  const focusDocument = useCallback(() => {
    closePopup();
    if (pathname !== "/workspace") {
      router.push("/workspace");
    }
  }, [closePopup, pathname, router]);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    "folder-constructs": true,
    "folder-rna": true,
    "folder-notes": true,
    "file-pbr322": false,
  });
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<CreatePrompt | null>(null);
  const [promptValue, setPromptValue] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [dropTargetId, setDropTargetId] = useState<string | "root" | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openCreatePrompt = (next: CreatePrompt, defaultText = "") => {
    setPrompt(next);
    setPromptValue(defaultText);
    if (next.parentId) {
      setExpanded((prev) => ({ ...prev, [next.parentId!]: true }));
    }
  };

  const submitPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt) return;
    const val = promptValue.trim();
    if (!val) {
      setPrompt(null);
      return;
    }
    if (prompt.kind === "project") {
      createProject(val);
    } else if (prompt.kind === "folder") {
      const id = createFolder(val, prompt.parentId);
      setExpanded((prev) => ({ ...prev, [id]: true }));
      setSelectedFolderId(id);
    } else if (prompt.kind === "file") {
      const fType = prompt.fileType ?? "dna";
      const ext =
        fType === "dna"
          ? ".dna"
          : fType === "rna"
            ? ".rna"
            : fType === "note"
              ? ".md"
              : fType === "workflow"
                ? ".flow"
                : ".ann";
      const finalName = val.includes(".") ? val : `${val}${ext}`;
      createFile({
        name: finalName,
        fileType: fType,
        parentId: prompt.parentId,
        openImmediately: true,
      });
      focusDocument();
    } else if (prompt.kind === "annotation" && prompt.targetFileId) {
      openFile(prompt.targetFileId);
      // If no range is currently selected, annotate positions 1..min(30, len)
      const len = sequence?.seq.length ?? 30;
      setSelection({ start: 1, end: Math.min(30, len) });
      // Defer annotateSelection slightly or apply immediately if selection exists
      setTimeout(() => {
        annotateSelection(val, "feature", 1);
      }, 0);
    }
    setPrompt(null);
    setPromptValue("");
  };

  const importFilesInto = useCallback(
    async (files: FileList | File[], parentId: string | null) => {
      setImportError(null);
      for (const file of Array.from(files)) {
        try {
          const { resources: parsed } = await parseFileToResources(file);
          for (const res of parsed) {
            if (res.dataframe) {
              createFile({
                name: res.name,
                fileType: "dataframe",
                parentId,
                dataframe: res.dataframe,
                openImmediately: true,
              });
            } else if (res.payload) {
              const mol = inferMoleculeType(res.payload);
              createFile({
                name: res.name,
                fileType: mol,
                parentId,
                sequence: res.payload,
                openImmediately: true,
              });
            }
          }
          focusDocument();
        } catch (err) {
          setImportError(err instanceof Error ? err.message : `Could not import ${file.name}.`);
        }
      }
    },
    [createFile, focusDocument],
  );

  const handleDropOnTarget = (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);
    const draggedNodeId = e.dataTransfer.getData(TREE_MOVE_MIME);
    if (draggedNodeId) {
      moveNode(draggedNodeId, targetFolderId);
      if (targetFolderId) setExpanded((prev) => ({ ...prev, [targetFolderId]: true }));
      return;
    }
    if (e.dataTransfer.files.length > 0) {
      void importFilesInto(e.dataTransfer.files, targetFolderId);
    }
  };

  if (!showExplorer) return null;

  const childrenOf = (parentId: string | null) =>
    projectNodes
      .filter((n) => n.parentId === parentId)
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

  const renderIcon = (node: TreeNode, isOpen: boolean) => {
    if (node.kind === "folder") {
      return isOpen ? (
        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-glow-violet" />
      ) : (
        <Folder className="h-3.5 w-3.5 shrink-0 text-glow-violet/80" />
      );
    }
    switch (node.fileType) {
      case "rna":
        return <Orbit className="h-3.5 w-3.5 shrink-0 text-[#c85a32]" />;
      case "dna":
        return <Dna className="h-3.5 w-3.5 shrink-0 text-glow-violet" />;
      case "dataframe":
        return <Table2 className="h-3.5 w-3.5 shrink-0 text-[#0e9e7a]" />;
      case "workflow":
        return <Waypoints className="h-3.5 w-3.5 shrink-0 text-[#3987e5]" />;
      case "annotation":
        return <Tag className="h-3.5 w-3.5 shrink-0 text-[#d17a2a]" />;
      default:
        return <FileText className="h-3.5 w-3.5 shrink-0 text-mist" />;
    }
  };

  const renderBranch = (parentId: string | null, depth: number) => {
    const items = childrenOf(parentId);
    return items.map((node) => {
      const isFolder = node.kind === "folder";
      const isOpen = !!expanded[node.id];
      const isActive = node.id === activeFileId;
      const isFolderSelected = isFolder && selectedFolderId === node.id;
      const annotations = node.sequence?.annotations ?? [];
      const hasSubItems = isFolder || annotations.length > 0;

      return (
        <div key={node.id}>
          <div
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(TREE_MOVE_MIME, node.id);
              const resId = ensureFileResource(node);
              if (resId) e.dataTransfer.setData(RESOURCE_DROP_MIME, resId);
              e.dataTransfer.effectAllowed = "copyMove";
            }}
            onDragOver={(e) => {
              if (isFolder) {
                e.preventDefault();
                setDropTargetId(node.id);
              }
            }}
            onDragLeave={() => {
              if (dropTargetId === node.id) setDropTargetId(null);
            }}
            onDrop={(e) => {
              if (isFolder) handleDropOnTarget(e, node.id);
            }}
            onClick={() => {
              if (isFolder) {
                setSelectedFolderId(node.id);
                toggleExpand(node.id);
              } else {
                setSelectedFolderId(node.parentId);
                openFile(node.id);
                focusDocument();
              }
            }}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className={`group flex cursor-pointer items-center gap-1 rounded-lg pr-1.5 py-1 text-xs transition-colors ${
              dropTargetId === node.id
                ? "bg-glow-violet/20 ring-1 ring-glow-violet/50"
                : isActive
                  ? "bg-glow-violet/15 font-medium text-frost"
                  : isFolderSelected
                    ? "bg-ink-950/[0.06] text-frost"
                    : "text-mist hover:bg-ink-950/5 hover:text-frost"
            }`}
            title={
              isFolder
                ? `${node.name} — drop files here or click + to add inside`
                : `${node.name} — click to open, drag to Workflow Builder or another folder`
            }
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (hasSubItems) toggleExpand(node.id);
              }}
              aria-label={isOpen ? "Collapse" : "Expand"}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                hasSubItems ? "text-mist/70 hover:text-frost" : "opacity-0 pointer-events-none"
              }`}
            >
              {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </button>

            {renderIcon(node, isOpen)}

            {renamingId === node.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  renameNode(node.id, renameDraft);
                  setRenamingId(null);
                }}
                onClick={(e) => e.stopPropagation()}
                className="min-w-0 flex-1"
              >
                <input
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => {
                    renameNode(node.id, renameDraft);
                    setRenamingId(null);
                  }}
                  autoFocus
                  className="w-full rounded border border-glow-violet/50 bg-white px-1 py-0.5 text-[11px] text-frost outline-none"
                />
              </form>
            ) : (
              <span className="min-w-0 flex-1 truncate">{node.name}</span>
            )}

            {/* Hover action icons */}
            <div
              className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
              onClick={(e) => e.stopPropagation()}
            >
              {isFolder && (
                <>
                  <button
                    type="button"
                    title="New file inside folder"
                    onClick={() => openCreatePrompt({ kind: "file", fileType: "dna", parentId: node.id })}
                    className="rounded p-0.5 text-mist/70 hover:bg-white hover:text-glow-violet"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="New subfolder"
                    onClick={() => openCreatePrompt({ kind: "folder", parentId: node.id })}
                    className="rounded p-0.5 text-mist/70 hover:bg-white hover:text-glow-violet"
                  >
                    <FolderPlus className="h-3 w-3" />
                  </button>
                </>
              )}
              <button
                type="button"
                title="Rename"
                onClick={() => {
                  setRenamingId(node.id);
                  setRenameDraft(node.name);
                }}
                className="rounded p-0.5 text-mist/70 hover:bg-white hover:text-frost"
              >
                <Pencil className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                title="Delete"
                onClick={() => deleteNode(node.id)}
                className="rounded p-0.5 text-mist/70 hover:bg-white hover:text-[#c13b3b]"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          </div>

          {/* Nested folder children */}
          {isFolder && isOpen && <div>{renderBranch(node.id, depth + 1)}</div>}

          {/* Expandable sequence annotations inside a DNA/RNA file */}
          {!isFolder && isOpen && node.sequence && (
            <div className="space-y-0.5 py-0.5">
              {annotations.map((ann, idx) => (
                <button
                  key={`${ann.name}:${ann.start}:${ann.end}:${idx}`}
                  type="button"
                  onClick={() => {
                    openFile(node.id);
                    setSelection({ start: ann.start, end: ann.end });
                    focusDocument();
                  }}
                  style={{ paddingLeft: `${26 + depth * 12}px` }}
                  className="flex w-full items-center gap-1.5 rounded-md pr-2 py-0.5 text-left text-[11px] text-mist hover:bg-ink-950/5 hover:text-frost"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: ann.color ?? "#6d5ae0" }}
                  />
                  <span className="min-w-0 flex-1 truncate">{ann.name}</span>
                  <span className="stat-num shrink-0 text-[9px] text-mist/60">
                    {ann.start}–{ann.end}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => openCreatePrompt({ kind: "annotation", parentId: node.parentId, targetFileId: node.id })}
                style={{ paddingLeft: `${26 + depth * 12}px` }}
                className="flex w-full items-center gap-1 pr-2 py-0.5 text-left text-[10px] text-glow-violet/80 hover:text-glow-violet"
              >
                <Plus className="h-2.5 w-2.5" /> Add annotation
              </button>
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <aside
      aria-label="Project Explorer"
      className="glass-card m-2 mr-0 flex w-56 shrink-0 flex-col overflow-hidden rounded-2xl"
    >
      {/* ── Project Selector Header ────────────────────────────────────── */}
      <div className="border-b border-ink-950/8 px-3 py-2.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold tracking-[0.16em] text-mist/65 uppercase">
            Explorer
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => openCreatePrompt({ kind: "project", parentId: null })}
              title="New Project"
              className="rounded p-1 text-mist hover:bg-ink-950/5 hover:text-glow-violet"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowExplorer(false)}
              title="Hide Explorer"
              className="rounded p-1 text-mist hover:bg-ink-950/5 hover:text-frost"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <select
          value={activeProjectId}
          onChange={(e) => {
            selectProject(e.target.value);
            setSelectedFolderId(null);
          }}
          aria-label="Active project"
          className="glass-panel mt-1.5 w-full px-2 py-1 text-xs font-semibold text-frost outline-none"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* ── VS Code-Style Creation Toolbar ─────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-1 border-b border-ink-950/8 bg-white/60 px-2 py-1.5">
        <button
          type="button"
          onClick={() => openCreatePrompt({ kind: "file", fileType: "dna", parentId: selectedFolderId })}
          title="New DNA file"
          className="inline-flex items-center gap-1 rounded-md border border-ink-950/10 bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-frost hover:border-glow-violet/40"
        >
          <Dna className="h-3 w-3 text-glow-violet" /> DNA
        </button>
        <button
          type="button"
          onClick={() => openCreatePrompt({ kind: "file", fileType: "rna", parentId: selectedFolderId })}
          title="New RNA file"
          className="inline-flex items-center gap-1 rounded-md border border-ink-950/10 bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-frost hover:border-[#c85a32]/50"
        >
          <Orbit className="h-3 w-3 text-[#c85a32]" /> RNA
        </button>
        <button
          type="button"
          onClick={() => openCreatePrompt({ kind: "file", fileType: "note", parentId: selectedFolderId })}
          title="New Note / Protocol"
          className="inline-flex items-center gap-1 rounded-md border border-ink-950/10 bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-frost hover:border-glow-violet/40"
        >
          <FilePlus2 className="h-3 w-3 text-mist" /> Note
        </button>
        <button
          type="button"
          onClick={() => openCreatePrompt({ kind: "folder", parentId: selectedFolderId })}
          title="New Folder"
          className="inline-flex items-center gap-1 rounded-md border border-ink-950/10 bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-frost hover:border-glow-violet/40"
        >
          <FolderPlus className="h-3 w-3 text-glow-violet" />
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Import .gb / .dna / .fa / .csv file"
          className="ml-auto inline-flex items-center gap-1 rounded-md border border-ink-950/10 bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-mist hover:border-glow-violet/40 hover:text-frost"
        >
          <Upload className="h-3 w-3" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".gb,.gbk,.dna,.fa,.fasta,.txt,.csv,.tsv"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void importFilesInto(e.target.files, selectedFolderId);
            e.target.value = "";
          }}
        />
      </div>

      {/* ── Inline Creation Input ──────────────────────────────────────── */}
      {prompt && (
        <form onSubmit={submitPrompt} className="border-b border-glow-violet/25 bg-glow-violet/[0.06] px-2.5 py-2">
          <p className="mb-1 text-[10px] font-semibold text-frost">
            {prompt.kind === "project"
              ? "New project name"
              : prompt.kind === "folder"
                ? "New folder name"
                : prompt.kind === "annotation"
                  ? "New annotation label"
                  : `New ${prompt.fileType?.toUpperCase()} file name`}
          </p>
          <div className="flex items-center gap-1">
            <input
              value={promptValue}
              onChange={(e) => setPromptValue(e.target.value)}
              placeholder={
                prompt.kind === "folder"
                  ? "e.g. CRISPR_Guides"
                  : prompt.kind === "project"
                    ? "e.g. Enzyme_Design"
                    : prompt.kind === "annotation"
                      ? "e.g. Promoter"
                      : "e.g. Cas9_target"
              }
              autoFocus
              className="min-w-0 flex-1 rounded-md border border-glow-violet/40 bg-white px-2 py-1 text-xs text-frost outline-none"
            />
            <button type="submit" className="btn-primary shrink-0 px-3 py-1 text-[11px] whitespace-nowrap">
              Add
            </button>
            <button
              type="button"
              onClick={() => setPrompt(null)}
              className="rounded p-1 text-mist hover:text-frost"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </form>
      )}

      {importError && (
        <p role="alert" className="border-b border-[#c13b3b]/20 bg-[#c13b3b]/5 px-2.5 py-1.5 text-[10px] text-[#c13b3b]">
          {importError}
        </p>
      )}

      {/* ── Nested Tree Viewport (also root dropzone) ──────────────────── */}
      <div
        className={`min-h-0 flex-1 overflow-y-auto px-1.5 py-2 transition-colors ${
          dropTargetId === "root" ? "bg-glow-violet/10" : ""
        }`}
        onClick={() => setSelectedFolderId(null)}
        onDragOver={(e) => {
          e.preventDefault();
          setDropTargetId("root");
        }}
        onDragLeave={() => {
          if (dropTargetId === "root") setDropTargetId(null);
        }}
        onDrop={(e) => handleDropOnTarget(e, null)}
      >
        {renderBranch(null, 0)}
        {projectNodes.length === 0 && (
          <p className="px-2 py-4 text-center text-[11px] text-mist/65">
            Empty project. Create a file or folder above.
          </p>
        )}
      </div>
    </aside>
  );
}

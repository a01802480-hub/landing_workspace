import { ClinicalBackdrop } from "@/components/bits/ClinicalBackdrop";
import { ProjectExplorerColumn } from "@/components/workspace/shell/ProjectExplorerColumn";
import { RightInspectorColumn } from "@/components/workspace/shell/RightInspectorColumn";
import { RightToolBar } from "@/components/workspace/shell/RightToolBar";
import { ToolPopupHost } from "@/components/workspace/shell/ToolPopupHost";
import { TopSearchBar } from "@/components/workspace/shell/TopSearchBar";
import { DagRunsProvider } from "@/lib/dagContext";
import { IdeProvider } from "@/lib/ide";
import { ProjectTreeProvider } from "@/lib/projectTree";
import { WorkspaceProvider } from "@/lib/workspaceStore";

/**
 * Unified Workspace Shell — Inverted Orientation + Minimized Tool Popups:
 *
 *  - Top:       TopSearchBar (NIH GenBank, UniProt/InterPro, PDB, Amino Acid search + New File)
 *  - Far Left:  ProjectExplorerColumn (VS Code-style projects, folders, files & annotations tree)
 *  - Left:      RightInspectorColumn (Properties + Editor/History/Plasmid/Digest; collapsed by default)
 *  - Center:    Wide-open editable DNA/RNA/Note file canvas (unobstructed working area)
 *  - Far Right: RightToolBar (minimized icon buttons for Workflow Builder, CRISPR, 3D Structure,
 *               Variants, Comparative, Docking, Pipelines + floating `+` picker)
 *  - Overlay:   ToolPopupHost (spacious keep-alive floating popups opened only when clicked)
 */
export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceProvider>
      <ProjectTreeProvider>
        <IdeProvider>
          <DagRunsProvider>
            <div className="relative flex h-dvh flex-col overflow-hidden">
              <ClinicalBackdrop />
              <TopSearchBar />
              <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
                <ProjectExplorerColumn />
                <RightInspectorColumn />
                <main className="min-w-0 flex-1 overflow-hidden">{children}</main>
                <RightToolBar />
              </div>
              <ToolPopupHost />
            </div>
          </DagRunsProvider>
        </IdeProvider>
      </ProjectTreeProvider>
    </WorkspaceProvider>
  );
}

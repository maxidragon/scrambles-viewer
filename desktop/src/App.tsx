import { useCallback, useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Sidebar } from "./components/Sidebar";
import { useZipImport } from "./import/useZipImport";
import { hasTauriBridge } from "./platform/tauri";
import { CompetitionProvider, useCompetition } from "./store/CompetitionContext";
import { Viewer } from "./viewer/Viewer";
import { actionForKey } from "./viewer/keyboard";
import {
  INITIAL_LAYOUT,
  closePane,
  focusPane,
  focusedPane,
  resetZoom,
  showSet,
  split,
  visibleSetIndexes,
  wantsSidebarHidden,
  zoomPane,
  type PaneLayout,
} from "./viewer/panes";
import { EMPTY_VIEWER_STATE, applyVisibleSets, lockAll, type ViewerState } from "./viewer/viewerState";
import { findParallelRoundSetIndex } from "@shared/utils/schedule";

const ZOOM_STEP = 1.25;

function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

function Layout(): React.JSX.Element {
  const { sets, wcif } = useCompetition();
  const [layout, setLayout] = useState<PaneLayout>(INITIAL_LAYOUT);
  const [viewer, setViewer] = useState<ViewerState>(EMPTY_VIEWER_STATE);
  const [fullscreen, setFullscreen] = useState(false);
  // Follows the layout on every change of what is on screen; the toggle overrides it
  // until the next change.
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [dragging, setDragging] = useState(false);
  const zipImport = useZipImport();

  // Every change of what is on screen goes through here, so the lock rules apply: a set
  // that left the last pane showing it starts its timer, and a set that came on screen is
  // either still unlocked, expired (forget it), or locked (SPEC-004, SPEC-006).
  const changeLayout = useCallback(
    (next: PaneLayout) => {
      const names = (l: PaneLayout) => visibleSetIndexes(l).flatMap((i) => sets[i]?.name ?? []);
      const before = names(layout);
      const after = names(next);
      const now = Date.now();
      setViewer((state) => applyVisibleSets(state, before, after, now));
      setLayout(next);
      setSidebarHidden(wantsSidebarHidden(next));
    },
    [sets, layout],
  );

  const navigatePane = useCallback(
    (pane: number, index: number) => {
      if (sets[index] === undefined) return;
      changeLayout(showSet(layout, index, pane));
    },
    [sets, layout, changeLayout],
  );

  const openInFocusedPane = useCallback(
    (index: number) => navigatePane(layout.focused, index),
    [layout.focused, navigatePane],
  );

  const splitView = useCallback(() => {
    const current = focusedPane(layout).setIndex;
    const parallel = current === null || wcif === null ? null : findParallelRoundSetIndex(wcif, sets, current);
    changeLayout(split(layout, parallel));
  }, [layout, wcif, sets, changeLayout]);

  const closePaneAt = useCallback((pane: number) => changeLayout(closePane(layout, pane)), [layout, changeLayout]);

  const focusPaneAt = useCallback((pane: number) => setLayout((l) => focusPane(l, pane)), []);

  const zoomPaneBy = useCallback((pane: number, factor: number) => setLayout((l) => zoomPane(l, pane, factor)), []);

  const toggleFullscreen = useCallback(() => setFullscreen((f) => !f), []);
  const toggleSidebar = useCallback(() => setSidebarHidden((h) => !h), []);

  useEffect(() => {
    if (!hasTauriBridge()) return;
    void getCurrentWindow().setFullscreen(fullscreen);
  }, [fullscreen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = actionForKey({
        key: e.key,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        inTextField: isTextField(e.target),
      });
      if (action === null) return;
      if (action === "escape") {
        if (fullscreen) setFullscreen(false);
        return;
      }
      e.preventDefault();
      const focused = focusedPane(layout).setIndex;
      if (action === "next-set" && focused !== null) navigatePane(layout.focused, focused + 1);
      if (action === "prev-set" && focused !== null) navigatePane(layout.focused, focused - 1);
      if (action === "zoom-in") zoomPaneBy(layout.focused, ZOOM_STEP);
      if (action === "zoom-out") zoomPaneBy(layout.focused, 1 / ZOOM_STEP);
      if (action === "zoom-reset") setLayout((l) => resetZoom(l, l.focused));
      if (action === "focus-pane-1") focusPaneAt(0);
      if (action === "focus-pane-2") focusPaneAt(1);
      if (action === "toggle-sidebar") toggleSidebar();
      if (action === "toggle-fullscreen") toggleFullscreen();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [layout, fullscreen, navigatePane, zoomPaneBy, focusPaneAt, toggleSidebar, toggleFullscreen]);

  const onPdfsCleared = useCallback(() => {
    setViewer(lockAll());
    setLayout(INITIAL_LAYOUT);
    setSidebarHidden(false);
  }, []);

  // Tauri's own drag-drop handler is off (tauri.conf.json), so the webview gets the
  // file's bytes directly and no file-system permission is needed for the picked ZIP.
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file !== undefined && e.dataTransfer.files.length === 1) void zipImport.importFile(file);
  };

  // Held passcodes, as on mobile; expiry is applied when a set comes on screen.
  const unlockedSetNames = new Set(Object.keys(viewer.passwords));
  const onlyPane = layout.panes.length === 1 ? layout.panes[0] : undefined;

  return (
    <div
      className={`layout${dragging ? " layout-dragging" : ""}${fullscreen ? " layout-fullscreen" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      {!fullscreen && !sidebarHidden && (
        <Sidebar
          focusedIndex={focusedPane(layout).setIndex}
          visibleIndexes={visibleSetIndexes(layout)}
          onOpenSet={openInFocusedPane}
          zipImport={zipImport}
          unlockedSetNames={unlockedSetNames}
          onPdfsCleared={onPdfsCleared}
        />
      )}
      {onlyPane !== undefined && onlyPane.setIndex === null ? (
        <main className="main-pane">
          <div className="empty">Select a scramble set.</div>
        </main>
      ) : (
        <Viewer
          sets={sets}
          layout={layout}
          viewer={viewer}
          onViewerChange={setViewer}
          onNavigate={navigatePane}
          onFocusPane={focusPaneAt}
          onSplit={splitView}
          onClosePane={closePaneAt}
          onZoomBy={zoomPaneBy}
          fullscreen={fullscreen}
          onToggleFullscreen={toggleFullscreen}
          sidebarHidden={sidebarHidden}
          onToggleSidebar={toggleSidebar}
          onLockAll={() => setViewer(lockAll())}
        />
      )}
      {dragging && <div className="drop-hint">Drop the scrambles ZIP to import it</div>}
    </div>
  );
}

export function App(): React.JSX.Element {
  return (
    <CompetitionProvider>
      <Layout />
    </CompetitionProvider>
  );
}

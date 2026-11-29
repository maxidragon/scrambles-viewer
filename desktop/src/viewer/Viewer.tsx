import { useCallback, useEffect, useState } from "react";
import type { ScrambleSet } from "@shared/types/wcif";
import { pdfFiles } from "../platform/pdfFiles";
import type { Pane, PaneLayout } from "./panes";
import { PasswordPrompt } from "./PasswordPrompt";
import { PdfPane } from "./PdfPane";
import { openPdf, type OpenOutcome } from "./pdfDocument";
import { forgetPassword, rememberPassword, type ViewerState } from "./viewerState";

interface Props {
  sets: ScrambleSet[];
  layout: PaneLayout;
  viewer: ViewerState;
  onViewerChange(update: (state: ViewerState) => ViewerState): void;
  onNavigate(pane: number, index: number): void;
  onFocusPane(pane: number): void;
  onSplit(): void;
  onClosePane(pane: number): void;
  onZoomBy(pane: number, factor: number): void;
  fullscreen: boolean;
  onToggleFullscreen(): void;
  sidebarHidden: boolean;
  onToggleSidebar(): void;
  onLockAll(): void;
}

export function Viewer(props: Props): React.JSX.Element {
  const { sets, layout, fullscreen, onSplit, onToggleFullscreen, onLockAll, sidebarHidden, onToggleSidebar } = props;
  const isSplit = layout.panes.length > 1;
  const onlyPane = isSplit ? undefined : layout.panes[0];
  const [panesElement, setPanesElement] = useState<HTMLDivElement | null>(null);
  const wide = useIsWide(panesElement);

  return (
    <main className={`main-pane${fullscreen ? " main-pane-fullscreen" : ""}`}>
      {!fullscreen && (
        <div className="viewer-toolbar">
          <button
            type="button"
            className={`btn btn-quiet${sidebarHidden ? "" : " btn-active"}`}
            onClick={onToggleSidebar}
            aria-pressed={!sidebarHidden}
            title={`${sidebarHidden ? "Show" : "Hide"} the set list (Ctrl/Cmd+B)`}
          >
            ☰ Sets
          </button>
          {onlyPane !== undefined ? (
            <PaneControls {...props} pane={onlyPane} index={0} />
          ) : (
            <span className="viewer-toolbar-title">Split view</span>
          )}
          {!isSplit && (
            <button
              type="button"
              className="btn btn-quiet"
              onClick={onSplit}
              disabled={onlyPane?.setIndex == null || sets.length < 2}
              title="Show a second set next to this one (the round running at the same time)"
            >
              Split
            </button>
          )}
          <button type="button" className="btn btn-quiet" onClick={onLockAll} title="Forget every password">
            Lock all
          </button>
          <button type="button" className="btn btn-quiet" onClick={onToggleFullscreen} title="Fullscreen (F11)">
            ⛶
          </button>
        </div>
      )}
      <div ref={setPanesElement} className={`viewer-panes ${wide ? "viewer-panes-row" : "viewer-panes-column"}`}>
        {layout.panes.map((pane, index) => (
          <PaneView
            // Panes are positional: the first is always the left (or top) one.
            key={index}
            {...props}
            pane={pane}
            index={index}
            focused={isSplit && index === layout.focused}
            showHeader={isSplit && !fullscreen}
          />
        ))}
      </div>
    </main>
  );
}

/** Whether the panes area is wider than tall: side by side if so, stacked if not (SPEC-006). */
function useIsWide(element: HTMLElement | null): boolean {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    if (element === null) return;
    const observer = new ResizeObserver(() => setWide(element.clientWidth >= element.clientHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return wide;
}

type PaneProps = Props & { pane: Pane; index: number };

function PaneView(props: PaneProps & { focused: boolean; showHeader: boolean }): React.JSX.Element {
  const { sets, pane, index, focused, showHeader, fullscreen, viewer, onViewerChange, onFocusPane, onClosePane, onZoomBy } = props;
  const set = pane.setIndex === null ? undefined : sets[pane.setIndex];
  const zoomBy = useCallback((factor: number) => onZoomBy(index, factor), [onZoomBy, index]);

  return (
    <section
      className={`viewer-pane${focused ? " viewer-pane-focused" : ""}`}
      onMouseDown={() => onFocusPane(index)}
      aria-label={set === undefined ? `Pane ${index + 1}` : set.name}
    >
      {showHeader && (
        <div className="viewer-toolbar pane-header">
          <PaneControls {...props} />
          <button type="button" className="btn btn-quiet" onClick={() => onClosePane(index)} title="Close this pane">
            ✕
          </button>
        </div>
      )}
      {fullscreen && set !== undefined && pane.setIndex !== null && (
        <div className="fullscreen-overlay">
          <span className="viewer-set-name">{set.name}</span>
          <span className="viewer-counter">
            {pane.setIndex + 1} / {sets.length}
          </span>
        </div>
      )}
      {set === undefined ? (
        <div className="empty">Pick a set in the sidebar.</div>
      ) : (
        <SetView
          key={pane.setIndex}
          set={set}
          viewer={viewer}
          onViewerChange={onViewerChange}
          zoom={pane.zoom}
          onZoomBy={zoomBy}
        />
      )}
    </section>
  );
}

function PaneControls({ sets, pane, index, viewer, onViewerChange, onNavigate }: PaneProps): React.JSX.Element {
  const setIndex = pane.setIndex;
  const set = setIndex === null ? undefined : sets[setIndex];
  if (setIndex === null || set === undefined) return <span className="viewer-set-name viewer-set-none">No set selected</span>;
  const unlocked = viewer.passwords[set.name] !== undefined;

  return (
    <>
      <span className="viewer-set-name" title={set.name}>
        {set.name}
      </span>
      <span className="viewer-counter">
        {setIndex + 1} / {sets.length}
      </span>
      <button type="button" className="btn btn-quiet" onClick={() => onNavigate(index, setIndex - 1)} disabled={setIndex === 0}>
        ← Prev
      </button>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() => onNavigate(index, setIndex + 1)}
        disabled={setIndex === sets.length - 1}
      >
        Next →
      </button>
      <button
        type="button"
        className="btn btn-quiet"
        title={unlocked ? "Forget this set's password" : "No password held"}
        disabled={!unlocked}
        onClick={() => onViewerChange((s) => forgetPassword(s, set.name))}
      >
        {unlocked ? "🔑 Lock" : "🔒"}
      </button>
    </>
  );
}

type Loaded = { kind: "loading" } | { kind: "error"; message: string } | Exclude<OpenOutcome, { kind: "wrong-password" }>;

interface SetViewProps {
  set: ScrambleSet;
  viewer: ViewerState;
  onViewerChange(update: (state: ViewerState) => ViewerState): void;
  zoom: number;
  onZoomBy(factor: number): void;
}

function SetView({ set, viewer, onViewerChange, zoom, onZoomBy }: SetViewProps): React.JSX.Element {
  const password = viewer.passwords[set.name] ?? null;
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [wrongAttempt, setWrongAttempt] = useState(false);
  const pdfPath = set.pdfPath;

  useEffect(() => {
    if (pdfPath == null) return;
    let cancelled = false;
    let outcome: OpenOutcome | null = null;
    pdfFiles()
      .read(pdfPath)
      .then((bytes) => openPdf(bytes, password))
      .then((result) => {
        if (cancelled) {
          if (result.kind === "open") void result.close();
          return;
        }
        if (result.kind === "wrong-password") {
          // Forget the bad passcode so the list stops showing the set as unlocked; that
          // reruns this effect without a password, which ends in the prompt with the error.
          setWrongAttempt(true);
          onViewerChange((s) => forgetPassword(s, set.name));
          return;
        }
        outcome = result;
        setLoaded(result);
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoaded({ kind: "error", message: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      cancelled = true;
      if (outcome?.kind === "open") void outcome.close();
    };
  }, [pdfPath, password, set.name, onViewerChange]);

  const submitPassword = useCallback(
    (entered: string) => {
      setWrongAttempt(false);
      setPromptDismissed(false);
      setLoaded({ kind: "loading" });
      onViewerChange((s) => rememberPassword(s, set.name, entered));
    },
    [onViewerChange, set.name],
  );

  if (pdfPath == null) {
    return (
      <div className="empty">
        No PDF loaded for this set.
        <br />
        Load the scrambles ZIP from the sidebar.
      </div>
    );
  }
  if (loaded.kind === "loading") return <div className="empty">Loading…</div>;
  if (loaded.kind === "error") return <div className="empty">Could not open this PDF: {loaded.message}</div>;
  if (loaded.kind === "open") return <PdfPane document={loaded.document} zoom={zoom} onZoomBy={onZoomBy} />;

  return (
    <div className="empty">
      Enter the password to view this set.
      <button type="button" className="btn prompt-reopen" onClick={() => setPromptDismissed(false)}>
        Enter password
      </button>
      {!promptDismissed && (
        <PasswordPrompt
          setName={set.name}
          wrongPassword={wrongAttempt}
          onSubmit={submitPassword}
          onCancel={() => setPromptDismissed(true)}
        />
      )}
    </div>
  );
}

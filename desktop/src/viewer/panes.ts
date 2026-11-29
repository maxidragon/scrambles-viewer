/**
 * Which sets the viewer shows: one pane, or two in split-screen (SPEC-006). Pure state;
 * the lock rules are applied by the caller from the visible sets before and after.
 */

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 4;

export interface Pane {
  /** Index into the set list; null for a pane waiting for a set to be picked. */
  setIndex: number | null;
  /** 1 is fit-to-width. Kept per pane, across sets. */
  zoom: number;
}

export interface PaneLayout {
  panes: readonly Pane[];
  /** The pane the sidebar and the keyboard act on. */
  focused: number;
}

export const INITIAL_LAYOUT: PaneLayout = { panes: [{ setIndex: null, zoom: 1 }], focused: 0 };

function replacePane(layout: PaneLayout, index: number, pane: Pane): PaneLayout {
  return { ...layout, panes: layout.panes.map((p, i) => (i === index ? pane : p)) };
}

export function focusedPane(layout: PaneLayout): Pane {
  return layout.panes[layout.focused] ?? { setIndex: null, zoom: 1 };
}

export function focusPane(layout: PaneLayout, index: number): PaneLayout {
  if (index < 0 || index >= layout.panes.length || index === layout.focused) return layout;
  return { ...layout, focused: index };
}

/** Shows a set in a pane (the focused one by default) and focuses that pane. */
export function showSet(layout: PaneLayout, setIndex: number, index: number = layout.focused): PaneLayout {
  const pane = layout.panes[index];
  if (pane === undefined) return layout;
  return { ...replacePane(layout, index, { ...pane, setIndex }), focused: index };
}

/** Opens a second pane, focused, showing `setIndex` or waiting for a pick. */
export function split(layout: PaneLayout, setIndex: number | null): PaneLayout {
  if (layout.panes.length >= 2) return layout;
  return { panes: [...layout.panes, { setIndex, zoom: 1 }], focused: layout.panes.length };
}

/** Closes a pane; the other one takes the space and the focus. The last pane stays. */
export function closePane(layout: PaneLayout, index: number): PaneLayout {
  if (layout.panes.length < 2 || index < 0 || index >= layout.panes.length) return layout;
  return { panes: layout.panes.filter((_, i) => i !== index), focused: 0 };
}

export function zoomPane(layout: PaneLayout, index: number, factor: number): PaneLayout {
  const pane = layout.panes[index];
  if (pane === undefined) return layout;
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, pane.zoom * factor));
  return replacePane(layout, index, { ...pane, zoom });
}

export function resetZoom(layout: PaneLayout, index: number): PaneLayout {
  const pane = layout.panes[index];
  if (pane === undefined) return layout;
  return replacePane(layout, index, { ...pane, zoom: 1 });
}

/** Set indexes on screen, in pane order; a set shown in both panes appears twice. */
export function visibleSetIndexes(layout: PaneLayout): number[] {
  return layout.panes.flatMap((p) => (p.setIndex === null ? [] : [p.setIndex]));
}

/**
 * Whether the sidebar should step aside to give the panes the room (SPEC-006): only in
 * split-screen with a set in every pane. An empty pane needs the sidebar to pick a set.
 */
export function wantsSidebarHidden(layout: PaneLayout): boolean {
  return layout.panes.length > 1 && layout.panes.every((p) => p.setIndex !== null);
}

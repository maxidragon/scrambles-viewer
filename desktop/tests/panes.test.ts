import { describe, expect, it } from "vitest";
import { setsNoLongerVisible } from "@shared/utils/visibleSets";
import { SET_LOCK_TIMEOUT_MS } from "@shared/utils/setLock";
import {
  INITIAL_LAYOUT,
  ZOOM_MAX,
  closePane,
  focusPane,
  resetZoom,
  showSet,
  split,
  visibleSetIndexes,
  wantsSidebarHidden,
  zoomPane,
} from "../src/viewer/panes";
import { EMPTY_VIEWER_STATE, applyVisibleSets, closeSet, lockStateFor, rememberPassword } from "../src/viewer/viewerState";

const t0 = 1_800_000_000_000;

describe("setsNoLongerVisible", () => {
  it("does not close a set the other pane still shows", () => {
    expect(setsNoLongerVisible(["A", "B"], ["C", "B"])).toEqual(["A"]);
    expect(setsNoLongerVisible(["A", "A"], ["B", "A"])).toEqual([]);
  });

  it("closes the set of a pane that went away", () => {
    expect(setsNoLongerVisible(["A", "B"], ["A"])).toEqual(["B"]);
  });
});

describe("applyVisibleSets", () => {
  it("starts the timer of a set that left the screen and keeps one still shown open", () => {
    let s = rememberPassword(rememberPassword(EMPTY_VIEWER_STATE, "A", "a"), "B", "b");
    s = applyVisibleSets(s, ["A", "B"], ["C", "B"], t0);
    expect(lockStateFor(s, "A", t0 + SET_LOCK_TIMEOUT_MS)).toBe("expired");
    expect(lockStateFor(s, "B", t0 + SET_LOCK_TIMEOUT_MS)).toBe("unlocked");
  });

  it("forgets an expired passcode when its set comes back on screen", () => {
    const s = closeSet(rememberPassword(EMPTY_VIEWER_STATE, "A", "a"), "A", t0);
    const after = applyVisibleSets(s, ["B"], ["A"], t0 + SET_LOCK_TIMEOUT_MS);
    expect(after.passwords).toEqual({});
  });

  it("stops the timer of a set that comes back in time", () => {
    const s = closeSet(rememberPassword(EMPTY_VIEWER_STATE, "A", "a"), "A", t0);
    const after = applyVisibleSets(s, ["B"], ["B", "A"], t0 + 1);
    expect(lockStateFor(after, "A", t0 + 10 * SET_LOCK_TIMEOUT_MS)).toBe("unlocked");
  });
});

describe("pane layout", () => {
  it("shows sets in the focused pane, or in a given pane which then gets the focus", () => {
    let l = showSet(INITIAL_LAYOUT, 3);
    l = split(l, 7);
    expect(visibleSetIndexes(l)).toEqual([3, 7]);
    expect(l.focused).toBe(1);
    l = showSet(l, 8);
    expect(visibleSetIndexes(l)).toEqual([3, 8]);
    l = showSet(l, 4, 0);
    expect(visibleSetIndexes(l)).toEqual([4, 8]);
    expect(l.focused).toBe(0);
  });

  it("splits into an empty pane when there is nothing to show, and only once", () => {
    const l = split(showSet(INITIAL_LAYOUT, 0), null);
    expect(visibleSetIndexes(l)).toEqual([0]);
    expect(split(l, 5)).toBe(l);
  });

  it("closing a pane leaves the other one, focused; the last pane cannot close", () => {
    const l = closePane(split(showSet(INITIAL_LAYOUT, 1), 2), 0);
    expect(visibleSetIndexes(l)).toEqual([2]);
    expect(l.focused).toBe(0);
    expect(closePane(l, 0)).toBe(l);
  });

  it("ignores focus on a pane that does not exist", () => {
    expect(focusPane(INITIAL_LAYOUT, 1)).toBe(INITIAL_LAYOUT);
  });

  it("zooms each pane on its own, within limits", () => {
    let l = split(showSet(INITIAL_LAYOUT, 0), 1);
    l = zoomPane(l, 1, 100);
    expect(l.panes.map((p) => p.zoom)).toEqual([1, ZOOM_MAX]);
    l = resetZoom(l, 1);
    expect(l.panes.map((p) => p.zoom)).toEqual([1, 1]);
  });

  it("hides the sidebar only in split-screen with a set in every pane", () => {
    expect(wantsSidebarHidden(showSet(INITIAL_LAYOUT, 0))).toBe(false);
    expect(wantsSidebarHidden(split(showSet(INITIAL_LAYOUT, 0), null))).toBe(false);
    expect(wantsSidebarHidden(split(showSet(INITIAL_LAYOUT, 0), 1))).toBe(true);
  });
});

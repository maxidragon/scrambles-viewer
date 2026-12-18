# SPEC-006: Split-screen viewer

Extends [SPEC-004](./SPEC-004-2026-09-18-desktop-viewer.md) (desktop viewer) and the mobile
`ViewerScreen`.

## TLDR

Let the viewer show two scramble sets at once, each in its own pane with its own
Prev/Next, passcode and zoom. Example: 3x3 Group A on the left and Pyraminx Group A on the
right, so two scramblers can share one screen. Desktop always offers it. On mobile it is
offered on tablets only; phones keep the single-set viewer as it is. The lock rules do not
change. A set counts as open while it is in either pane.

## Problem Statement

The main case is several rounds running at the same time, with a tablet as the scrambling
device. One device shows only one set at a time. Scramblers either take turns on the screen, flip back and
forth between sets, or bring a second device. Flipping is the worst of the three: every
time a scrambler leaves a set, its lock timer starts and the other scrambler waits. A
tablet or laptop has room to show both sets readably side by side.

## User Stories

- **Split.** In the viewer I press the Split control. Acceptance: a second pane opens next
  to the current one. If another round is scheduled at the same time as the current set's
  round (their activities overlap in time, in any room), the pane shows that round's
  first set; if several do, the earliest-starting one. If none does, the pane is empty
  and shows the set picker (mobile) or "Pick a set in the sidebar" (desktop). A set shown
  in the pane follows the normal open rules: it shows the PDF if unlocked, or prompts for
  the passcode without drawing anything behind the prompt.
  On mobile the control appears only on tablets (see Key Design Decision 2).
- **Navigate each pane.** Each pane has its own set name, "n / total", Prev and Next.
  Acceptance: moving in one pane never changes the other. The set a pane leaves is closed
  (its timer starts) only if the other pane is not showing it.
- **Pick a set for a pane.** Desktop: clicking a set in the sidebar opens it in the
  focused pane (the one last clicked or navigated; it has a visible outline). Mobile:
  tapping a pane's set name opens a set picker for that pane, with the same day/round
  grouping as the home list. Acceptance: the picker shows the lock glyph per set, and
  choosing a set behaves exactly like navigating to it.
- **Passcodes per pane.** Acceptance: a wrong passcode in one pane does not affect the
  other pane. On mobile the passcode modal names the set it is for. Entering a passcode in
  one pane while the other pane shows the same set unlocks both.
- **Unsplit.** I press the close control on a pane. Acceptance: that pane goes away, the
  other one takes the full width, and the set that was in the closed pane is closed
  (timer starts) unless the remaining pane shows it.
- **Window or device gets too small.** On mobile the tablet check fails (e.g. iPad
  Slide Over or Split View narrows the app). Acceptance: the viewer drops back to a single
  pane showing the focused pane's set, and the other set is closed as in Unsplit.
- **More room (desktop).** Acceptance: once both panes show a set, the sidebar hides so
  the panes get the full window width. It comes back when a pane is empty (it is where
  a set is picked) or when the viewer goes back to one pane. A "☰ Sets" button in the
  viewer toolbar, or Ctrl/Cmd+B, shows or hides it at any time, until the next change
  of what is on screen.
- **Keyboard (desktop).** Acceptance: ← / → and the zoom keys act on the focused pane.
  Ctrl/Cmd+1 and Ctrl/Cmd+2 focus the left and right pane.
- **Fullscreen (desktop).** Acceptance: both panes stay; the overlay shows each pane's
  set name and counter above that pane.
- **Lock all / leaving.** Acceptance: Lock all re-prompts in both panes. On mobile,
  leaving the viewer still forgets every passcode, as today.

## Proposed Solution

Both apps move from "the viewer shows one set index" to "the viewer shows one or two
panes, each holding a set index, one of them focused". The per-set view (PDF, passcode
prompt, loading/error states) becomes a pane component that is instantiated once or
twice.

**Lock rule, generalised.** Today: navigating away from a set closes it. New: a set is
closed when it leaves the last pane that shows it. Opening rules (unlocked / expired /
locked via `getSetLockState`) are unchanged and run per pane on arrival. `setLock.ts`
itself does not change. The "is it still visible elsewhere" check is a small pure helper
over the list of pane indexes, shared by both apps from `src/utils/`.

**Desktop.** `Layout` holds `panes: number[]` (length 1 or 2) and `focusedPane` instead
of `currentIndex`; `goTo(index)` targets the focused pane. `Viewer` renders the toolbar
and a `SetView` per pane, using the same layout rule as mobile tablets: side by side when
the viewer area is wider than tall, stacked otherwise. At the minimum window (720×480)
side-by-side panes would be ~190 px wide; stacked they keep ~380 px. Hiding Split in
narrow windows was rejected because a control that disappears on resize is confusing
(decided by the owner 2026-11-29). Each pane gets its own small header (set
name, counter, Prev, Next, lock, close). The global toolbar keeps Lock all, Split and
fullscreen. Zoom moves into pane state. The sidebar highlights both sets, with the focused
one stronger.

**Mobile.** Split `ViewerScreen` into a screen shell (header/landscape bar, unmount
cleanup, tablet check, pane layout) and a `ViewerPane` that owns what is per-set today:
index, slide animation, swipe handler, edge arrows, PDF remount timer, scale, and its own
`PasswordModal`. On a tablet, panes sit side by side when the window is wider than tall,
and stacked (top/bottom) otherwise. The portrait bottom Prev/Next bar becomes per pane.
The set picker shows the same day/round grouping as HomeScreen. That grouping is built
inline in `HomeScreen.tsx` today, so it moves into a shared helper both screens use.

**Alternatives considered.**
- *A second window on desktop.* Tauri can open one, but the lock state lives in one
  window's React tree. Sharing it across windows means IPC for every open/close, and a
  second window can be forgotten on another monitor while still holding an open set.
- *Two viewer screens stacked in navigation on mobile.* Only one screen is visible at a
  time, so it does not solve the problem.
- *Split on phones in landscape.* Each half of a landscape phone is about 350 dp wide and
  under 400 dp tall, which is one scramble image at a time. Rejected by decision.

## Design

No mockup yet. States per pane: no PDF, passcode prompt, wrong passcode, loading,
rendered, zoomed. Layout states: single pane, split side by side, split stacked (mobile
tablet portrait), split in fullscreen (desktop), and the fallback from split to single
when the tablet check fails.

## Data Models

In memory only, none persisted:

- Desktop: `panes: number[]` (1–2 set indexes), `focusedPane: 0 | 1`, zoom per pane.
  `ViewerState` (passwords, closedAt) unchanged.
- Mobile: the same pane list and focus in `ViewerScreen`; per-pane UI state inside
  `ViewerPane`. `CompetitionContext` (passwords, closedAt) unchanged.

## API Contracts

None.

## Implementation Approach

1. Two shared helpers in `src/utils/` (pure, no React Native imports):
   - the round running at the same time as a given set's round (activity overlap in the
     WCIF schedule, across all rooms; earliest start wins). Tests: no overlap returns
     none; touching end/start times do not count as overlap; two overlapping rounds pick
     the earlier one.
   - given the pane indexes before and after a move, which set names to close. Tests:
     leaving a set still shown in the other pane does not close it; closing a pane closes
     its set; both panes on the same set, then one moves away, closes nothing.
2. Desktop: pane state in `Layout`, per-pane header, focus handling, sidebar highlighting,
   keyboard focus keys, per-pane zoom, fullscreen overlay. Tests for the keyboard map
   additions and the pane-state transitions.
3. Mobile: extract `ViewerPane` from `ViewerScreen` with no behaviour change, and check
   single-pane behaviour on a phone (swipe, arrows, passcode, remount, lock timer).
4. Mobile: tablet check, Split control, side-by-side/stacked layout, set picker, fallback
   to single pane. Test with two native PDF views mounted on a low-end Android tablet or
   emulator for memory and gesture conflicts (pinch in one pane must not swipe the other).
5. Update this spec's changelog and README feature list.

Steps 1–2 and 3–4 can ship as separate PRs. Step 3 is a refactor and should be its own PR
so any regression in the phone viewer is easy to find.

## Key Design Decisions

1. **One spec, both apps.** The lock rule change is shared and must behave the same
   everywhere. The UI work differs, but splitting the spec would let the rules drift.
2. **Mobile: tablets only.** "Tablet" means the window's shorter side is at least 600 dp,
   the usual Android breakpoint, which also covers every iPad. The check uses the window
   size, not the device model, so iPad multitasking that narrows the app drops back to a
   single pane. Rejected: detecting the device type with `expo-device` (a new dependency
   that ignores multitasking) and a 700 dp threshold (would exclude 7" tablets and
   unfolded foldables, which have room for two panes). (Decided by the owner 2026-11-29.) Phones never get the control, in either orientation. On a tablet held
   upright the panes stack top/bottom, and in landscape they sit side by side. Side by side
   in portrait would shrink text to about 0.5–0.66× on 600–820 dp wide screens; stacked
   keeps the full width and costs scrolling instead. Split in landscape only was rejected
   because it forces turning the tablet. (Decided by the owner 2026-11-29.)
3. **The second pane opens at the round running at the same time, or at the picker.**
   The use case is parallel rounds. Sets are ordered round by round, so "the next set"
   would almost always be the same round. "First set of the next round" was also
   rejected: when no round runs in parallel, it guesses a round nobody asked for. With
   no overlapping round, the user picks. (Decided by the owner 2026-11-29; the
   earliest-start tie-break for several overlapping rounds was added by the agent.)
4. **A set is closed when it leaves the last pane.** The alternative, forbidding the same
   set in both panes, would need navigation to skip or block, which is confusing when the
   arrow seems to do nothing. Allowing it and defining "closed" as "visible nowhere" is
   simpler and keeps the safety property: a set on screen never expires. Since the panes
   are meant for different rounds running in parallel, the same set in both panes only
   happens by mistake, and this rule makes that mistake harmless. (Decided 2026-11-29,
   chosen by the agent from the parallel-rounds use case; not yet confirmed by the owner.)
5. **Focus decides what the keyboard and sidebar act on.** Making the keyboard control
   both panes, or adding a second key set (e.g. A/D), was considered. One focused pane
   matches how tabs and editors behave, and Ctrl/Cmd+1/2 makes switching fast.
6. **Split state is not persisted.** Reopening the viewer starts single-pane. Restoring a
   split would reopen a second set nobody asked to see.

## Open Questions

- Should the mobile set picker also be added to the single-pane phone viewer? It would
  replace going back to the list, but going back forgets every passcode, so it changes
  behaviour. Parked by the owner 2026-11-29; reopen once split-screen has been used on
  tablets at a competition.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-29 | Initial draft |
| 2026-11-29 | Main use case stated: parallel rounds on a tablet. Decision 4 (same set in both panes) settled. Portrait tablet layout settled: stacked (decision 2). Tablet check settled: shorter window side ≥ 600 dp (decision 2). Second pane default settled: the parallel round, else the picker (decision 3). Phone set picker parked. Desktop narrow window: stack panes, same rule as mobile. |
| 2026-11-29 | Steps 1–2 implemented: shared helpers (`findParallelRoundSetIndex` in `schedule.ts`, `visibleSets.ts`) and desktop split-screen. |
| 2026-11-29 | Desktop: the sidebar hides while both panes show a set, with a toggle (requested by the owner). |
| 2026-12-18 | Steps 3–4 implemented: `ViewerPane` extracted from the mobile `ViewerScreen` (its own PR), then tablet split-screen. The round grouping behind the set lists moved to the shared `src/utils/rounds.ts` so the mobile home list, the mobile set picker and the desktop sidebar use one implementation. On mobile the set picker opens from a pane's set name while split, or from a pane that has no set; a pane that is not focused waits to prompt for its passcode until it is tapped. |

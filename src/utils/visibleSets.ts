/**
 * Split-screen lock rule (SPEC-006): a set is closed, and its lock timer starts, only when
 * it leaves the last pane showing it. Given the set names on screen before and after a
 * change, returns the names that are no longer on screen. Swap the arguments to get the
 * names that just came on screen.
 */
export function setsNoLongerVisible(before: readonly string[], after: readonly string[]): string[] {
  const stillVisible = new Set(after);
  return [...new Set(before)].filter(name => !stillVisible.has(name));
}

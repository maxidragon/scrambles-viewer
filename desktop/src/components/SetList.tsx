import type { ScrambleSet } from "@shared/types/wcif";
import type { RoundGroup } from "@shared/utils/rounds";

interface Props {
  sets: ScrambleSet[];
  groups: RoundGroup[];
  focusedIndex: number | null;
  visibleIndexes: readonly number[];
  unlockedSetNames: ReadonlySet<string>;
  onOpen(index: number): void;
}

export function SetList({ sets, groups, focusedIndex, visibleIndexes, unlockedSetNames, onOpen }: Props): React.JSX.Element {
  return (
    <div className="set-list">
      {groups.map((group) => (
        <section key={group.title} className="round-group">
          {group.day !== undefined && <h2 className="day-header">{group.day}</h2>}
          <header className="round-header">
            <span className="round-title">{group.title}</span>
            <span className="round-time">{group.time}</span>
          </header>
          {group.setIndexes.map((index) => {
            const set = sets[index];
            if (set === undefined) return null;
            const hasPdf = set.pdfPath != null;
            return (
              <button
                type="button"
                key={set.name}
                className={`set-row${rowState(index, focusedIndex, visibleIndexes)}`}
                onClick={() => onOpen(index)}
              >
                <span className={`dot ${hasPdf ? "dot-loaded" : "dot-empty"}`} aria-hidden />
                <span className="set-name">{set.name}</span>
                {hasPdf ? (
                  <span className="set-lock" aria-label={unlockedSetNames.has(set.name) ? "unlocked" : "locked"}>
                    {unlockedSetNames.has(set.name) ? "🔑" : "🔒"}
                  </span>
                ) : (
                  <span className="set-no-pdf">No PDF</span>
                )}
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}

/** The focused pane's set is highlighted; a set in the other pane gets a lighter mark. */
function rowState(index: number, focusedIndex: number | null, visibleIndexes: readonly number[]): string {
  if (index === focusedIndex) return " set-row-current";
  if (visibleIndexes.includes(index)) return " set-row-open";
  return "";
}

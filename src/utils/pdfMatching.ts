import { ScrambleSet } from '../types/wcif';
import { getEventFileNames } from './eventNames';

const ROUND_CODE_RE = /^([a-z0-9]+)-r(\d+)$/;
// A scramble-set PDF's name ends with its set letter or attempt number. TNoodle's extra
// sheets reuse a set's name and add to it (e.g. "... Set A Attempt 1 - Scramble Cutout
// Sheet" for Fewest Moves), so anything after that point means it is not the set itself.
const ENDS_WITH_SET_OR_ATTEMPT_RE = /\b(?:Set\s+[A-Z]|Attempt\s+\d+)\s*$/i;

export function matchSet(filename: string, sets: ScrambleSet[]): number {
  const nameNoExt = filename.replace(/\.pdf$/i, '');
  if (!ENDS_WITH_SET_OR_ATTEMPT_RE.test(nameNoExt)) return -1;
  const setLetter = /\bSet\s+([A-Z])\b/i.exec(nameNoExt)?.[1].toUpperCase();
  const attemptM = /\bAttempt\s+(\d+)\b/i.exec(nameNoExt);
  const attemptNumber = attemptM ? Number(attemptM[1]) : undefined;

  const roundM = /\bRound\s+(\d+)\b/i.exec(nameNoExt);
  if (!roundM || (!setLetter && attemptNumber === undefined)) return -1;
  const roundNum = roundM[1];

  // Everything before " Round N" is the event name, possibly with a competition prefix.
  const fileEventPart = nameNoExt.replace(/\s+round\s+\d+.*/i, '').toLowerCase().trim();

  return sets.findIndex(set => {
    const codeM = ROUND_CODE_RE.exec(set.activityCode);
    if (!codeM || codeM[2] !== roundNum) return false;

    const eventMatches = getEventFileNames(codeM[1]).some(
      eventName => fileEventPart === eventName || fileEventPart.endsWith(' ' + eventName),
    );
    if (!eventMatches) return false;

    if (setLetter !== undefined && setLetter !== set.setLetter) return false;

    if (set.attemptNumber !== undefined) {
      // A file without an attempt in its name can only be the single-attempt case.
      return attemptNumber === undefined ? set.attemptNumber === 1 : attemptNumber === set.attemptNumber;
    }

    return attemptNumber === undefined;
  });
}

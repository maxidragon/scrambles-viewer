import type { ScrambleSet } from "@shared/types/wcif";

/**
 * Sync rule shared with mobile: a fresh set list from the WCIF keeps the PDF of any
 * existing set with the same name. Renamed or removed sets lose theirs.
 */
export function mergeSetsKeepingPdfs(fresh: ScrambleSet[], existing: ScrambleSet[]): ScrambleSet[] {
  const pdfByName = new Map(existing.filter((s) => s.pdfPath != null).map((s) => [s.name, s.pdfPath]));
  return fresh.map((s) => {
    const pdfPath = pdfByName.get(s.name);
    return pdfPath == null ? s : { ...s, pdfPath };
  });
}

export function withoutPdfs(sets: ScrambleSet[]): ScrambleSet[] {
  return sets.map(({ pdfPath: _pdfPath, ...rest }) => rest);
}

import type { CourseManifest } from './types';
import { conceptName } from './concept-name.ts';

export type SearchResult = {
  unitId: string;
  domainId: number;
  label: string;
  context: string;
  href: string;
};
/** Prefix matches first, then word starts, then anywhere. */
export function searchCourse(
  manifest: CourseManifest,
  query: string,
  limit = 12,
): SearchResult[] {
  const text = query.trim().toLowerCase();
  if (!text) return [];
  const rank = (label: string) => {
    const value = label.toLowerCase();
    if (value.startsWith(text)) return 0;
    if (value.includes(` ${text}`)) return 1;
    return value.includes(text) ? 2 : -1;
  };
  const found: (SearchResult & { rank: number })[] = [];
  for (const unit of manifest.units) {
    const domain = manifest.domains.find((d) => d.id === unit.domainId);
    const base = { unitId: unit.id, domainId: unit.domainId };
    unit.conceptIds.forEach((id, i) => {
      const label = conceptName(unit.conceptLabels?.[i] || id.replaceAll('-', ' '));
      const score = rank(label);
      if (score >= 0)
        found.push({
          ...base,
          rank: score,
          label,
          context: `Concept in ${unit.title}`,
          href: `#/unit/${unit.id}/understand/${id}`,
        });
    });
    const score = rank(unit.title);
    if (score >= 0)
      found.push({
        ...base,
        rank: score,
        label: unit.title,
        context: `Unit · ${domain?.name || ''}`,
        href: `#/unit/${unit.id}`,
      });
  }
  return found
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ rank: _rank, ...result }) => result);
}

import type { CourseManifest } from './types';
import { conceptName } from './concept-name.ts';

export type SearchResult = {
  unitId: string;
  domainId: number;
  label: string;
  context: string;
  href: string;
};
/** People type “Objective 1.6” as well as “1.6”. */
export const searchText = (query: string) =>
  query.trim().toLowerCase().replace(/^objective\s+/, '');
/** Prefix matches first, then word starts, then anywhere. */
export function searchCourse(
  manifest: CourseManifest,
  query: string,
  limit = 12,
): SearchResult[] {
  const text = searchText(query);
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
    const numbered = unit.objectiveIds.find(
      (o) => /^\d/.test(text) && o.startsWith(text),
    );
    const score = numbered ? (numbered === text ? -1 : 0) : rank(unit.title);
    if (numbered || score >= 0)
      found.push({
        ...base,
        rank: score,
        label: `${unit.objectiveIds[0]} ${unit.title}`,
        context: `Unit · ${domain?.name || ''}`,
        href: `#/unit/${unit.id}`,
      });
  }
  return found
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ rank: _rank, ...result }) => result);
}

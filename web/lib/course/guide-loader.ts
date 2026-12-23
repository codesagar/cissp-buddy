import type { LessonGuide } from './guide';

// One small file per lesson, fetched only when that lesson opens.
const files = import.meta.glob<{ default: LessonGuide }>(
  '../data/guides/*.json',
);
/** A lesson still opens if its guide cannot be fetched; it then uses its source text. */
export async function loadGuide(id: string): Promise<LessonGuide | null> {
  try {
    return (await files[`../data/guides/${id}.json`]?.())?.default || null;
  } catch {
    return null;
  }
}

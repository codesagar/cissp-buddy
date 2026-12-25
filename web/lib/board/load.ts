import type { BoardLesson } from './types';

// One small file per lesson, fetched only when that lesson opens.
const files = import.meta.glob<{ default: BoardLesson }>(
  '../data/board/*.json',
);
/** Null when a lesson has no finished board yet, or when it cannot be fetched: the lesson then opens as before. */
export async function loadBoard(id: string): Promise<BoardLesson | null> {
  try {
    const board = (await files[`../data/board/${id}.json`]?.())?.default;
    const asks = board?.story.flatMap((step) => ('ask' in step ? [step.ask] : []));
    return board?.map.steps.length && asks?.join() === 'prediction,transfer' ? board : null;
  } catch {
    return null;
  }
}

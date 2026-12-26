import type { Point } from './pen.ts';

/** How a lesson is written down. Everything a learner sees on the board comes from these files:
    words, drawings by name, places and motion. docs/whiteboard.md explains how to write one. */
export type Place = string | Point;
export type Item = {
  id: string;
  /** A drawing by name, or `line`. */
  draw: string;
  /** Place on the 800 x 560 board. With \`on\`: an offset from the middle of that thing, or a corner such as "top-right". */
  at?: Point | string;
  on?: string;
  size?: number;
  turn?: number;
  label?: string;
  /** A few small words under the label. Phones show them below the picture. */
  note?: string;
  side?: 'below' | 'above' | 'left' | 'right';
  /** Label and note wrap at this width. */
  wide?: number;
  /** Light outline: known already, not what this step is about. */
  faint?: boolean;
  /** Only there while things move, gone in the finished picture. */
  temp?: boolean;
  /** For a line. */
  from?: Place;
  to?: Place;
  via?: Point[];
  look?: 'solid' | 'dash' | 'dots';
  arrow?: boolean | 'both';
  curve?: number;
  wash?: string;
  /** The number of the key idea that this thing stands for on the memory map. The page fills it in. */
  idea?: number;
  /** Where that number stands, measured from the middle of the thing. Without it, in front of the name. */
  number?: Point;
  /** Everything else is a prop of the drawing. */
  [prop: string]: unknown;
};
export type Beat = {
  in?: string | string[];
  by?: 'pop' | 'fade' | 'draw' | 'left' | 'right' | 'up' | 'down';
  out?: string | string[];
  go?: string;
  from?: Place;
  via?: Place[];
  along?: string | string[];
  back?: boolean;
  to?: Place;
  now?: string | string[];
  props?: Record<string, unknown>;
  shake?: string;
  pulse?: string | string[];
  wait?: number;
  all?: Beat[];
  ms?: number;
};
export type Picture = {
  /** What the finished picture shows, for somebody who cannot see it. */
  alt: string;
  items: Item[];
  play?: Beat[];
  /** How things look before the motion changes them, by id. */
  was?: Record<string, Record<string, unknown>>;
};
export type MapStep = {
  id: string;
  t: string;
  x: string;
  /** Concepts of the lesson guide that this step explains. */
  terms?: string[];
  focus?: string[];
  add?: Item[];
  change?: Record<string, Record<string, unknown>>;
  hide?: string[];
  play?: Beat[];
  was?: Picture['was'];
  alt?: string;
};
export type StoryPicture = {
  alt: string;
  /** Things that stay from the picture before: all, or by id. */
  keep?: true | string[];
  change?: Record<string, Record<string, unknown>>;
  items?: Item[];
  play?: Beat[];
  was?: Picture['was'];
};
export type StoryStep = StoryPicture & {
  id: string;
  t: string;
  x: string;
  /** The part of the concept this step shows: its name and what it means. */
  tag: [name: string, means: string];
};
export type QuestionStep = StoryPicture & {
  id: string;
  /** The published question this step asks. Its words never stand here. */
  ask: 'prediction' | 'transfer';
  /** Who in the story is who in the question, where the names differ. The question states its own facts. */
  lead?: string;
  answered: StoryPicture;
};
/** One key idea on the memory map: its name, and what it means in one to three sentences. */
export type KeyIdea = {
  t: string;
  x: string;
  /** The thing in the picture that stands for it, or several. The first one carries the number. */
  on: string | string[];
  /** What the small drawing beside the words shows, if all of `on` would be too much for it. */
  sign?: string[];
  /** Concepts of the lesson guide that it explains. */
  terms?: string[];
};
/** Everything on one page: the whole map, which is the picture of the first map step, and the words to it. */
export type MemoryMap = {
  ideas: KeyIdea[];
  /** What is easily taken for something else. */
  mix: { t: string; x: string }[];
  /** Further terms of the lesson that are no key idea of their own, each in a line. */
  also?: { t: string; x: string }[];
};
export type BoardLesson = {
  id: string;
  /** The concept in at most six words. */
  name: string;
  /** The concept in plain words. */
  idea: string;
  why: string;
  /** The memory map, the page that a lesson opens with. */
  page?: MemoryMap;
  /** The whole map with its first step, "all", is the picture of the memory map. The other steps are the key ideas, one by one. */
  map: { alt: string; items: Item[]; steps: MapStep[] };
  story: (StoryStep | QuestionStep)[];
  end: { x: string; ask: string[] };
};
export const isQuestion = (step: StoryStep | QuestionStep): step is QuestionStep => 'ask' in step;

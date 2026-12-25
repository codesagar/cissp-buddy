import type { Box } from '../pen.ts';

export type Props = Record<string, unknown>;
/** One thing that can be drawn on the board. */
export type Drawing = {
  /** What it looks like and what it stands for, for whoever writes a lesson. */
  about: string;
  /** The props it understands, each with a word on what it does. Every drawing also takes `wash`. */
  props?: Record<string, string>;
  /** Stands on the floor: its position is the middle of its feet. Otherwise its position is its centre. */
  stand?: boolean;
  /** The space it takes around its position, at size 1. */
  box: Box | ((p: Props) => Box);
  draw: (p: Props) => string;
};
export type Drawings = Record<string, Drawing>;
export const text = (v: unknown, otherwise = '') => (v === undefined || v === null || v === true || v === false ? otherwise : String(v));
export const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

import type { Drawings } from './types.ts';
import { gates, locks, marks, papers, words } from './basics.ts';
import { extra } from './extra.ts';
import { machines } from './machines.ts';
import { more } from './more.ts';
import { people } from './people.ts';
import { places } from './places.ts';
import { things } from './things.ts';

export const shelves: Record<string, Drawings> = { people, words, marks, papers, locks, gates, machines, places, things, more, extra };
export const drawings: Drawings = {};
for (const [shelf, set] of Object.entries(shelves))
  for (const [name, one] of Object.entries(set)) {
    if (drawings[name]) throw new Error(`Two drawings are called ${name} (${shelf}).`);
    drawings[name] = one;
  }

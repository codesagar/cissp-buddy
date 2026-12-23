# Visual system

The course is drawn as a transit map. Each of the eight domains is a coloured, numbered line; each unit is a station; cross-domain cases connect stations. The same unit diagram appears as a thumbnail on cards, as step previews, and full size as the main stage of the lesson.

## Where things live

| Piece | File |
| --- | --- |
| Diagram placement and arrow routing | `lib/course/stage-layout.ts` |
| Interactive lesson diagram | `components/visual-stage.tsx` |
| Thumbnails for units and steps | `components/diagram-glyph.tsx` |
| Course map, station marks and legend | `components/course-map.tsx` |
| Concept highlighting and search | `components/concept-lens.tsx`, `components/concept-finder.tsx` |
| Thirty-day review timeline | `components/review-horizon.tsx` |
| Pictograms chosen from entity names | `lib/course/node-icon.ts` |
| Shared base, course and pilot styles | `app/base.css`, `components/course.css` + `components/visual.css`, `app/pilot.css` |

## Rules

- Positions are computed, never authored. Diagrams use the lesson's existing entities, relations and lanes, so adding a lesson needs no drawing work.
- `lib/data/course-topology.json` holds diagram shapes only, with no labels or answers, so thumbnails load without downloading every lesson. Regenerate it with `npm run course:topology`; `content:validate` fails when it is stale.
- Before the opening prediction, the lesson shows only the case facts. After an answer, a feedback picture appears only when it cannot reveal another unanswered check (`pictureIsSafe`).
- Colour never carries meaning alone. Lines have numbers, station states have distinct marks, blocked relations end in a bar, and every diagram has a text version.
- Yellow is reserved for review that is due and for the selected concept.
- Station marks describe saved visits and answers. They do not claim mastery or exam readiness.
- `tests/visual-stage.test.mjs` checks every diagram, variant and step at phone, tablet and desktop widths for overlapping cards, crossed cards, hidden labels and blocked arrows.

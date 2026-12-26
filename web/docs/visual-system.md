# Visual system

The course is drawn as a transit map. Each of the eight domains is a coloured, numbered line; each unit is a station; cross-domain cases connect stations. The same unit diagram appears as a thumbnail on cards, as step previews, and full size in the detailed view of a lesson.

A unit itself is taught on a hand-drawn whiteboard: a memory map of the whole lesson on one page, its key ideas one by one, then a story with the two questions in it. [Lessons on the whiteboard](whiteboard.md) says how those pictures and their motion work. The rest of this page is about everything around them, and about the guided lesson: the cross-domain cases and the detailed view of every unit.

## Where things live

| Piece | File |
| --- | --- |
| Memory map and story of a unit | `components/board/`, `lib/board/`, `lib/data/board/` |
| First screen of a guided lesson: idea, terms, case, question | `components/lesson-opening.tsx` |
| Diagram placement and arrow routing | `lib/course/stage-layout.ts` |
| Interactive lesson diagram | `components/visual-stage.tsx` |
| Thumbnails for units and steps | `components/diagram-glyph.tsx` |
| Course map, station marks and legend | `components/course-map.tsx` |
| Concept highlighting and search | `components/concept-lens.tsx`, `components/concept-finder.tsx` |
| Thirty-day review timeline | `components/review-horizon.tsx` |
| Pictograms chosen from entity names | `lib/course/node-icon.ts` |
| All course colours, light and dark | `components/theme.css` |
| Light and dark switch | `components/theme-toggle.tsx` |
| Keeping the active step in view | `lib/course/reveal.ts` |
| Shared base, course and pilot styles | `app/base.css`, `components/course.css` + `components/visual.css`, `app/pilot.css` |

## Rules

- Positions in diagrams are computed, never authored. They use the lesson's existing entities, relations and lanes, so adding a lesson needs no drawing work.
- `lib/data/course-topology.json` holds diagram shapes only, with no labels or answers, so thumbnails load without downloading every lesson. Regenerate it with `npm run course:topology`; `content:validate` fails when it is stale.
- One picture, few words and one clear way on. On the whiteboard Next leads from page to page, and only a question stops it. The reason for an answer appears on the same page, and nobody has to go through the case again.
- A guided lesson opens with the idea, a picture of its key terms, the case and then the question. The picture's shape says how the terms relate. The words come from [lesson guides](lesson-guides.md).
- In a guided lesson the full diagram appears once the learner predicts or asks for the explanation. A worked step that would answer the changed case waits until it is answered. After an answer, a feedback picture appears only when it cannot reveal another unanswered check (`pictureIsSafe`).
- Nothing on the explanation screen may answer the changed case early. Comparison tables, the names of changed cases, "Go deeper" and any experiment setting that acts out the changed case open once it is answered. Reading "Go deeper" sooner is allowed and saves the answers as assisted.
- A feedback picture is a close-up: only the boxes and arrows its step lights up. If no step shows what the reason talks about, the guide says `null` and no picture appears.
- Charts and tables fit their space. Message charts become boxes and arrows on a phone, and tables stack into cards when a row does not fit.
- Colour never carries meaning alone. Lines have numbers, station states have distinct marks, blocked relations end in a bar, and every diagram has a text version.
- Gold is reserved for review that is due and for the selected concept. The one exception is the tabs of a lesson: green for done, yellow for not yet, red for the review that is still required, each with a sign and a word of its own.
- A whiteboard lesson keeps the frame of the site: the heading, the line above it and the place of the tabs are the same as in a guided lesson, and its cards, questions and buttons take their sizes, corners and fills from there. Only the pictures are drawn by hand.
- Station marks describe saved visits and answers. They do not claim mastery or exam readiness.
- `tests/visual-stage.test.mjs` checks every diagram, variant and step at phone, tablet and desktop widths for overlapping cards, crossed cards, hidden labels and blocked arrows.

## Colour

The course looks like ink on beige paper; dark mode is the same inks, lightened, on near-black. Every colour is a token in `components/theme.css`, and the other stylesheets contain none. The whiteboard has its own tokens, `--b-*`, made from the same inks.

Each domain has three colours, each with one job:

| Token | Use |
| --- | --- |
| `--line-N` | Thin marks: tracks, numbers, icons, card outlines. Text on it uses `--on-line`. |
| `--wash-N` | Large pale areas, always with ordinary ink text. |
| `--deep-N` | Small coloured text on the wash. |

- Do not fill a large area with a line colour. That is what made the earlier version loud.
- Nothing large is red. A wrong answer is a small mark with an icon and a thin, faded outline.
- Only the main button is solid. Selected tabs and chips are tinted.
- `tests/theme.test.mjs` checks text contrast (4.5:1), mark contrast (3:1) and a ceiling on saturation in both themes.

The switch saves the choice in the learner's preferences. A copy in the browser only prevents a flash of the wrong theme while the page loads.

## Small screens

- On a phone the whiteboard shows a close-up of what a page is about. Its small notes stand below the picture, and Back and Next stay at the lower edge.
- Below 1,180px the guide of a detailed diagram docks at the bottom of an upright screen, or beside the diagram when the screen is on its side. Moving to a step scrolls its active parts into the space the dock leaves free; opening a page never scrolls.
- Details of a tapped card or arrow open inside the dock, next to the controls. Status notes too long for a card sit under “Read more”.
- Whatever the keyboard reaches or a tap selects is scrolled clear of the dock, and an answer's explanation is brought into view.
- On phones the curriculum folds into its eight domains, and the variations of a case follow its diagram.
- Where the course map is too narrow to draw links, Connections leads with the cases.
- Touch targets are at least 44px.

# Lessons on the whiteboard

Every unit is taught on a hand-drawn whiteboard. The 11 cross-domain cases are not: they use the guided lesson described in [lesson-guides.md](lesson-guides.md).

A lesson has four parts, from short to long:

1. **Memory map.** The whole lesson on one page: one picture, every key idea in a few sentences, what is easily mixed up, and three questions to ask in any case. Somebody with five minutes reads this page and nothing else. A lesson always opens here.
2. **Key ideas.** Three to five screens that go deeper, one idea each, with light motion.
3. **Story.** One case, told step by step with Next. The two published questions interrupt it. The reason for the answer appears on the same page.
4. **Review.** A new case and the learner's own evidence, as in every lesson.

A lesson file without `page` still has the older form: its memory map has steps, the first of them the whole map, and there are no separate key ideas. Tests and checks know both.

The four parts are tabs. They open in any order, and each shows how far it is with a color, a shape and a word:

- Memory map, key ideas and story are yellow until everything in them was read, and green after that. The memory map counts as read once its end was on the screen, the key ideas once every screen was open, the story at its last page.
- The review is red until its question is answered. It alone finishes a lesson, so “Today” then goes on to the next one.

The cross-domain cases keep their four stages in a row.

The detailed diagram, the concepts and the lab stay one press away, under “Detailed diagram and practice” on the memory map.

## Where things live

| Piece | File |
| --- | --- |
| The lessons, one file each | `lib/data/board/<lesson-id>.json` |
| What a lesson file may contain | `lib/board/types.ts` |
| Rules a program can check | `lib/board/check.ts`, `scripts/validate-board.mjs` |
| The drawings, sorted by kind | `lib/board/draw/` |
| The marker: lines, washes, words | `lib/board/pen.ts`, `lib/board/widths.ts` |
| Where things and labels stand, the close-up for phones | `lib/board/scene.ts` |
| Motion | `lib/board/motion.ts` |
| The memory map, a lesson on one page | `components/board/memory-map.tsx` |
| The pages with steps: picture, words, question, Back and Next | `components/board/board-lesson.tsx`, `components/board/board.css` |
| The moving picture | `components/board/board-picture.tsx` |
| Order of pages, keys, swipes | `components/board/pages.ts` |
| What is saved | `components/board/progress.ts` |

## Write a lesson

You write one JSON file and no code. A program draws it, moves it and checks it.

You write for capable adults who have never studied for this exam. Many read on a phone and in a second language. Say what the concept is in plain words first, and tie every step of the story to it. Draw only what the step is about, and draw real things: a door, a stamp, a jar. A row of boxes with labels teaches nobody.

```sh
node --experimental-strip-types scripts/guide-brief.mjs <lesson-id>  # everything the source says
npm run board:check -- <lesson-id>                                   # what is still wrong, and what to look at
npm run dev                                                          # then open #/unit/<lesson-id>/understand
```

1. Read the brief and the lesson's guide in `lib/data/guides/`. Read one finished lesson completely: `d5-o01-physical-logical-access` for people, places and systems, `d1-o06-policy-framework` for documents and rules, `d3-o06-key-management-pki` for technology.
2. Answer for yourself: What is the one thing to remember tomorrow? Which everyday object or place carries it? What moves, and what stops it? Which mistake will people make?
3. Write the file and run the check until nothing is wrong.
4. Look at every page in the browser, on a desktop and at phone size, in light and dark. Redraw what is weak. Two rounds are normal.

### The file

```
{ "id", "name", "idea", "why",
  "page": { "ideas": [...], "mix": [...], "also": [...] },
  "map": { "alt", "items": [...], "steps": [...] },
  "story": [...],
  "end": { "x", "ask": [three questions to ask in any case] } }
```

| Field | What it must do |
| --- | --- |
| `name` | The concept, at most 7 words. |
| `idea` | 20 to 36 words: what the concept is and why it exists. (Without `page`: up to 55.) |
| `why` | 10 to 45 words: what goes wrong without it, as a small scene. |
| `end.x` | 8 to 40 words to remember. |
| `end.ask` | Three questions of 4 to 22 words that help in any new case. |

**The memory map** consists of `idea`, the picture of the map step `"all"`, `page` and `end.ask`.

- `page.ideas` holds 5 to 9 key ideas, `{ "t", "x", "on", "sign", "terms" }`, with at most 270 words together. `t` is the name the exam uses, `x` 8 to 42 words: what it is, then the one thing that helps in a question.
- `on` names the things in the picture that belong to the idea. The first of them carries its number. `sign` picks what the small drawing beside the words shows, if all of `on` would be too much. `terms` lists the guide terms that the idea explains.
- `page.mix` holds one to three pairs that people take for each other. `page.also` holds up to six further terms of the lesson, each with a line of at most 18 words. Every concept of the lesson stands somewhere on the page. With a lesson ID, the check lists those it does not name.
- The words of the step `"all"` stand under the picture and say how to read it: where to begin, and what a line, a frame or a floor stands for.
- The picture is one scene. Its arrangement says something true: a path, a street of houses, inside and outside. A frame for four things holds four things. A thing may set `number: [x, y]`, the place of its number measured from its middle, when the name leaves no room.
- The page is read before both questions, `end.ask` included. It teaches the rule and never decides the case of a question.

**A map step** is `{ "id", "t", "x", "terms", "focus", "add", "change", "hide", "was", "play", "alt" }`.

- There are 4 to 6 steps. The first is `"all"`, the whole map. The others are the key ideas: each holds one thought, goes deeper than the page and has its own `alt`. `map.alt` says what the whole map shows. (Without `page`: 5 to 8 steps, and `why` stands beside the whole map.)
- `t` is a title of 2 to 9 words. `x` is 10 to 40 words. (Without `page`: up to 52.)
- A step that teaches a term of the guide names the concept ID in `terms`, marks the term `*like this*` and explains it. A term marked in a step must stand on the memory map, too.
- `items` of the map are 3 to 8 named parts, better 4 to 6. Each has a `label`, which is the term, and a `note` of 2 to 6 words, so that the map alone works as a refresher.
- `focus` lists the parts the step speaks of. Everything else becomes a light outline. `add` puts something in for this step only, `hide` takes something away, and `change` alters a part: `{"cert": {"at": [540, 150]}}`.
- The map needs a shape of its own that fits the idea: a journey, a ring, stairs, a balance, a building, two sides. Not everything is a chain from left to right.

**A story step** is `{ "id", "t", "x", "tag", "alt", "items", "keep", "change", "was", "play" }`.

- `x` is 10 to 48 words. `tag` is `[part of the concept, what it means]`, in the words of the map. It ties the step to the concept.
- `"keep": true`, or a list of IDs, takes things over from the picture before.

**A question step** is `{ "id", "ask", "lead", "alt", "items", "play", "answered": { "alt", "keep", "items", "change", "play" } }`.

- `ask` is `"prediction"` for the first question and `"transfer"` for the second. Never write the question, its options or its reasons into the file. The page takes them from the published lesson and its guide.
- `lead` is optional and says who in your story is who in the question: “The technician is Sam.”
- The picture before the answer shows the situation and must not hint at the answer. The answered picture shows the right answer happening.

The story has 10 to 14 steps: three to five tell the case, then the first question, the tempting mistake and why it fails, how it is done right, a new case with every fact the second question needs, the second question, and one step (two at the very most) that shows how the second case ends. The last page comes from `end`. Follow the case of the guide.

The ending shows a result that somebody can see: the clinic opens, the thief gets nothing, Mina finds the file. It names no new fact that the question lacked, does not repeat the feedback the learner has just read, and does not say the answer of the review, which comes next. Lessons on related topics get cases of their own, so that eleven lessons on recovery do not tell the same power cut eleven times.

### Things on the board

The board is 800 wide and 560 high. Things are drawn in the order of the list, later ones on top.

- A thing is `{ "id", "draw": name, "at": [x, y], "size", "label", "note", "side", "wide", "wash", ... }`. Every drawing in `lib/board/draw/` says in `about` what it stands for and in `props` what it understands.
- `at` is the middle of the feet for drawings that `stand`, such as people, doors and servers. For all others it is the center. A person is about 200 high at size 1. In a story make the main things large. On the map use 0.8 to 1.2.
- `"on": "door", "at": "top-right"` or `"at": [0, 18]` puts a thing on another one, measured from its middle. The other one must come first in the list.
- A line is `{ "id", "draw": "line", "from": "sam", "to": "door" }`. With sides, such as `"sam.right"` and `"door.left"`, it runs level and upright like a cable. `via`, `curve`, `look` (solid, dash, dots), `arrow` and a short `label` are optional.
- A label stands below its thing unless `side` says above, left or right. It wraps at 210 or at `wide`.
- One ID is one thing in the whole lesson. Used again for something else, it would slide across the board.
- `wash` gives a color its meaning: blue for systems and networks, plum for people and identity, olive for records and data, clay for limits, exceptions and danger, teal for rules, issuers and law, violet for keys and secrets, gold for money, time and attention, green only for approved. In a story picture color one or two things and leave the rest plain.
- `yes`, `no`, `ask`, `strike`, `bump` and `warn` lie on things or beside them. A tick means let through or right. A cross means refused or wrong.
- People come from the cast listed at `person`. Somebody unknown, or an attacker, has `"unknown": true`. Nobody else looks like a criminal.

### Motion

`play` is a list of beats, one after the other. The items show the **finished** picture, and the beats only say how it got there. So the still picture must tell the same story.

| Beat | What it does |
| --- | --- |
| `{"in": "x"}` or `{"in": ["a", "b"]}` | Appears. `by`: pop, fade, draw (lines), left, right, up, down. |
| `{"go": "x", "from": "sam"}` | Travels to its own place. `to`: somewhere else first. `along`: follows a line, `"back": true` the other way. `via`: through these places. |
| `{"now": "door"}` | Changes to its finished look. `was` says how it looked before: `"was": {"door": {"open": false}}`. With `props` it takes a look in between. |
| `{"shake": "x"}`, `{"pulse": "x"}` | Refused. Look here. |
| `{"out": "x"}`, `{"wait": 400}`, `{"all": [...]}` | Leaves. Pauses. Several beats at once. |

- A thing that exists only during the motion has `"temp": true` and an `out`.
- Things that stay from the picture before move to their new place by themselves.
- Move something where it explains something. At least two map steps show something that travels or changes. A motion takes 1.5 to 4 seconds and never more than 7.

### Words

- Everyday words, short sentences, active voice, US spelling, no dashes as punctuation. No sentence over 22 words. Say “you” and use names.
- Keep the exam's own word and always give its meaning, where it first appears. Where the exam has two names for a thing, give both once: “no write down, also called the star property”.
- Keep a screen short: 45 words are enough for almost every step. When it needs more, it usually holds two thoughts.
- Concrete before abstract: “The door knows nothing about the sign-in”, not “authorization is evaluated independently”.
- Never talk about the lesson, the picture or the learner. Invent no laws, products or statistics.
- `alt` says what is drawn, not what you meant to draw. Somebody who cannot see the picture hears it.

### Do not give an answer away

Nothing before a question may answer it: no title, label, tag or number on a sheet of paper. The check compares the words of the map and of the story with the options. It cannot see what a picture hints at, so look for that yourself. The ending and the last page come before the review, so the check compares them with its options, too.

## How pictures and motion work

- **One source.** `mapPicture` and `storyPictures` turn the file into finished pictures. `layOut` works out every place, line and label. `still` returns the finished picture as SVG. It needs no browser, so tests and tools see exactly what a learner sees.
- **The hand font.** Labels use Shantell Sans Bold. Their width comes from the table in `widths.ts`, so a line breaks at the same word everywhere. The table and the font on the page know Latin letters and a few signs, but no arrows. A test names any letter that is missing.
- **Color.** Drawings contain color names only. The values stand in `components/theme.css`, and once more in `lib/board/colors.ts` for pictures drawn outside the page. A test keeps the two equal. A faint thing is the same drawing with quieter values, so light, dark and faint need no second drawing.
- **Motion.** `film(picture, before)` turns the beats into changes with a start and an end, and `at(film, time)` gives every thing's place and look at one moment. A film always ends in the finished picture. The check refuses a lesson whose beats leave something in another state.
- **On the page.** `BoardPicture` plays the film from the picture before to the new one. Next, Back, an answer or a second press can come at any moment: the running motion stops and the new picture starts. With reduced motion, chosen here or on the device, the finished picture appears at once and there is no button to play it again.
- **Phones.** Below 620px the board shows a close-up of what is in focus, as large as it fits. Faint things that would be cut in two are left out, and the notes stand below as a list. Only the memory map shows everything at once, with its key ideas below the picture. Back and Next stay at the lower edge.
- **Damage.** A picture that cannot be drawn leaves its words standing. A lesson whose file does not load opens as a guided lesson.

### Add a drawing

Put it on the shelf it belongs to in `lib/board/draw/`. Draw it with the functions of `pen.ts` and use color names only. Say in `about` what it stands for and list every prop. `box` is the space it takes at size 1, words included: the check, the labels and the close-up all rely on it. `tests/board.test.mjs` compares the claimed box with the drawn one. Prefer a prop on an existing drawing to a second drawing of the same thing.

## What is saved

The saved form of a learner's progress has no new parts. The board uses the same questions, attempts and evidence as every lesson.

- One press on an option answers it and saves it. It cannot be changed afterwards.
- “Show me the answer” saves no answer. An answer given after that is saved as assisted.
- The place on the map, the place in the story and a shown answer stand in `position.exploration`, next to what was there: `boardMap`, `boardStep` and `boardShown:<question id>`. A step that no longer exists opens the first page of its part.
- What was read stands there too: `boardRead:map`, `boardRead:ideas` and `boardRead:story`. The value is `true` for all of it, the IDs of the screens so far, or `false` for opened and not read. A lesson learned before there were tabs has none of them: an explanation that was read then counts for the memory map and the key ideas, an answered second question for the story. A status never goes back.
- The address keeps the four stages of the course: `understand` is the memory map, `predict` and `transfer` are the story before and after the first question, `review` is the review. The key ideas are `understand/key-ideas`.
- An address without a stage opens the memory map. “Resume learning” names the stage somebody left, and the story goes on where it was.

Step IDs are therefore remembered in saved progress. You may rename one, but whoever stopped there starts that part again.

## Review a lesson

Whoever wrote a lesson does not approve it. Read it in this order, and write down what you think before you open the next thing:

1. **Pictures without words.** Cover the text. What seems to happen in each picture?
2. **The memory map alone.** Read only this page. Explain every key idea, answer both questions, and name what you had to guess.
3. **As a learner.** Use only what the pages say. Put the concept into your own words. Say what each term means. Answer both questions and give your reason from the pages. Note every place you had to read twice, every term used before it was explained, and every fact a question needed that no page gave.
4. **Against the source.** Run `guide-brief.mjs`. Is every sentence, label, number and arrow true? Does it agree with the guide and with the exam's meaning of the term? Does anything before a question give its answer away?
5. **Pictures again.** Where did a picture mislead you or say nothing? Is something cut off, crowded or too small on a phone? Play the motion: do things go where the words say, one after the other?

Most lessons fail on truth, not on beauty. These mistakes are common:

- **Direction.** Whoever asks starts the journey. A refused request turns round before the barrier. A backup runs from the data to the copy.
- **Order.** Permission before the act, check before trust, record after the act. Number things only where the source knows an order.
- **The wrong name on a thing.** A backup tape is not the recovery point objective. The limit gets a drawing of its own, such as a stopwatch, and the tape is measured against it.
- **Scope.** Show what a measure does and no more. If the source names three conditions, the story cannot get along with one.
- **One drawing for two things.** A violet key cannot be an access right on the map and a sign-in in the story.
- **Unexplained words of the case.** Claims, reservations and sessions need a meaning too, and a person is introduced before the text speaks of them.

A lesson is ready when somebody who has only seen it can say what the concept is and why it exists, when both questions can be answered from it, and when nothing in it is false. A false statement or a misleading picture of a rule always sends it back.

Lessons are AI-written from the source lessons and AI-checked. They have not been reviewed by a human subject expert.

## What the checks cover

- `npm run board:check` runs in `content:validate`, and so in every build. It fails when a unit has no board, when a term is not taught, when words are missing or too many, when things or labels lie on each other or leave the board, when a motion does not end in the finished picture, and when words before a question match its answer. With a lesson ID it also prints what is worth a look.
- `tests/board.test.mjs` checks every picture and every motion of every lesson: words stay on the board and in the close-up, nothing is cut in two, and no published question or answer stands in a board file. `tests/board-lesson.test.mjs` checks the order of pages, keys, swipes and what is saved.
- `e2e/lessons.spec.ts` goes through every lesson in a real browser, at desktop and phone size. `e2e/journeys/board.spec.ts` covers the memory map, arrow keys, swipes, motion, reduced motion, shown answers and the place somebody left.
- The browser tests also take pictures of three lessons in light and dark. A run on GitHub keeps them as `lesson-pictures`, and a run on your computer leaves them in `outputs/e2e/pictures`. Look at them after a change to the board.

No program can tell whether a lesson is true, clear or worth remembering.

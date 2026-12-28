# Lesson guides

A lesson guide is the plain-language teaching around the questions of a lesson. There is one per lesson in `lib/data/guides/<lesson-id>.json`: 112 units and 11 cross-domain cases. The owner opened objective 1.6 in December 2026 and found one box, no facts and a question about ideas nobody had explained. Guides exist so that cannot happen again.

A guide never changes a question, its options, its ID or what counts as evidence. It adds the explanation, the case, readable step texts and real reasons around them.

## The order a learner meets things

**A unit** is taught on the [whiteboard](whiteboard.md): the memory map explains every term of the guide, the key ideas go deeper, then a story tells the case and asks the two questions. The board has its own words and pictures. From the guide it takes the reasons for every option (`why`), the hints, the plain wording of the second question (`ask`) and the words explained under a question (`words`). The guide's terms and its case are also what a board has to teach, so write the guide first.

**A cross-domain case, and the detailed view of every unit,** show the whole guide:

1. **The idea** in plain words, with a picture of the key terms.
2. **The case**: who, what, and the facts needed to answer.
3. **The question**, asked plainly.
4. The worked explanation, step by step, then the changed case.

## Who you are writing for

A capable adult who works near IT and has never studied for this exam. Often reading on a phone, and sometimes in a second language.

- Use everyday words and short sentences. Explain a term the first time you use it, or do not use it.
- Be concrete. Name the person, the system and the thing at stake.
- Say what happens and why it matters. Never describe the lesson itself.
- Keep exam vocabulary where the exam uses it, always with its meaning beside it.
- Stay inside the source. Every claim must come from the lesson’s own text. You may restate a fact the question already assumes (a number, a system, a deadline), and you may add a small neutral example. Do not add statistics, laws, product names or outcomes that the source does not have.

## Fields

| Field | What it must do |
| --- | --- |
| `idea` | 22 to 65 words. What this is about and why anyone cares. Teach it, do not announce it. |
| `picture.form` | How the terms relate. `levels`: broad to specific, or strong to weak. `chain`: one leads to the next. `compare`: alternatives side by side. `cycle`: the last leads back to the first. `parts`: separate pieces that work together. Choose the true one. |
| `picture.caption` | One line saying what the picture shows. |
| `terms` | 3 to 5 cards in picture order. Every concept the first question checks must be here. `concept` is the concept ID. `name` is how people say it. `means` is 7 to 32 words with an example where it helps. `link` is optional: up to 6 words that join this card to the next one, read as “Policy *made measurable by* Standard”. Use it for `levels`, `chain` and `cycle`, and only when the sentence is true. |
| `case.situation` | 25 to 85 words. A real situation told simply. |
| `case.facts` | 2 to 5 label and value pairs. Everything needed to reason about the question, including any number it mentions. |
| `case.task` | The first question in plain words, ending with a question mark. |
| `steps` | A title and 14 to 75 words for every step ID, in the worked case and in each changed case. Talk about the boxes highlighted in that step, because the diagram shows them at the same time. Use the names on the boxes. Changed cases usually have their own boxes; the brief lists them as CHANGED BOX. |
| `ask` | Optional. One or two plain sentences under the changed-case or retry question, when the published wording is hard to follow. Needed when a prompt does not end with a question. |
| `hints` | A real nudge wherever the source hint is a template. Point at what to compare. Do not answer. |
| `why` | A plain reason for every option of all three questions: what goes wrong in this case if you pick it, or why the right one is right. The learner sees it instead of the source feedback. |
| `show` | For every option, the ID of the step whose picture shows the reason in `why`, or `null` when no picture does. The retry question is usually a different case, so its answer is mostly `null`. A first-question option may only point at a worked step. |
| `words` | Up to five words or phrases in a question or its options that the lesson has not explained by then, each with a plain meaning of 4 to 24 words. Shown under the question before it is answered, so it must not say which option is right. If it explains a word that only the right option uses, it must also explain one from a wrong option. |
| `concepts` | What the lesson’s other concepts mean, by concept ID, in 7 to 32 plain words. Needed for every concept without a term card whose source definition is shorthand. Shown when the learner picks a concept, so it must not answer a question. |
| `arrows` | Arrow labels that replace unclear ones, by the arrow number the diagram shows: `{"base": {"2": "..."}, "<changed case ID>": {...}}`. Read each as a sentence: box, label, box. Replace a label that does not read as true, plain English. At most 8 words, better 2 to 5. |
| `notes` | Card notes that replace clipped ones, by step ID and box ID. At most 44 characters. Only where the source note would puzzle a newcomer. |
| `focus` | Only when a step lights up the wrong part of its picture: the boxes and arrow numbers it should light up instead, by step ID. An arrow must join two of those boxes. |
| `takeaway` | One or two sentences worth remembering tomorrow. The app shows it only after the learner has answered, but it should still teach an idea and not repeat an option. |

## Do not give the answer away

On the detailed view and in a cross-domain case the learner predicts before the explanation. The idea, terms and facts must give them enough to reason with, but must not say which option is right. Worked steps come before the changed case, so they must not answer the changed case either. The one exception is a step the brief marks “shown only after the changed case is answered”.

## Working on a guide

```sh
node --experimental-strip-types scripts/guide-brief.mjs <lesson-id>      # everything the source says
node --experimental-strip-types scripts/validate-guides.mjs <lesson-id>  # what is still wrong
```

`npm run content:validate`, and so every build, fails if a lesson has no guide or a guide breaks these rules. The checker counts words and catches missing facts, templates and give-aways. It cannot tell whether a guide is true or clear, so read it as a learner before you finish. Good examples: `d1-o06-policy-framework` and `d5-o01-physical-logical-access`.

Guides are AI-written from the source lessons and AI-checked. They have not been reviewed by a human subject expert.

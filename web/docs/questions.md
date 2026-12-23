# Writing questions

Every lesson asks three questions: `prediction` before the explanation, `transfer` with one fact of the case changed, and `retry`, a different case used in Review. In December 2026 a checker that saw only the options of 60 published questions, and never the questions themselves, picked the right option 60 times. A small program that knows no security, only which words stand in right and wrong options of the other lessons, found the answer in 95 percent. All 303 questions were rewritten, and these rules keep it from happening again.

`npm run questions:check` enforces what a program can see and runs in every build. It prints the score of that word guesser. Luck is 33 percent, the rewritten questions give 57 percent, and a unit test fails at 65. A reader who knows security can still answer many questions from the options alone, since a good option states good practice. The rules are about answers that need no knowledge.

## The prompt

Tell the situation in one to three short sentences with every fact needed to decide, then ask one clear question. All options must answer exactly that question. The first question shows `case.task` from the lesson guide in large type and the prompt under it as “Exam wording”, so both must ask the same thing. The other two show the situation as normal text and only the question in large type. End with the question, in at most 20 words, and the app finds the split itself.

## The wrong options

Each one is something a sensible professional could propose here, and it is wrong for a reason the learner can find in the facts. Good sources:

- a sound practice that answers a different question
- the right step at the wrong time, or by the wrong person
- a check of something real that does not settle this
- a response that is too narrow or too wide
- a conclusion one step beyond the evidence
- a common misunderstanding of the term

Give the two wrong options different faults. Then argue for each of them as hard as you can. If an experienced security manager could defend it with the facts given, change it or add the fact that settles it.

## Nothing in the wording may point at the answer

| Clue that gave answers away | Rule |
| --- | --- |
| The same two wrong options in 42 lessons | No option text is used in two questions. |
| Wrong options that argued for themselves with “because” | No reasons in options. Reasons go in the feedback. |
| Wrong options that admitted their flaw, such as “even though nobody tested it” | State the choice only. |
| “Every”, “immediately” or “proves” in the wrong options only | Avoid such words, or let the right option have them too. |
| Right options that were longer, listed more steps, or stopped in the middle of a sentence | Same form, detail and tone. The longest is under 1.4 times the shortest. |
| One “No” against two “Yes” | Two options share the verdict, or the question is open. |
| The right option as the most careful one | Let a wrong option sound just as careful, about the wrong thing. |
| Habits of one writer: “ask”, “confirm”, “review” and “a second …” in wrong options, “owner” and “end date” in right ones | Vary the verbs, and let each side have some of these words. |

Over the whole course the right option is the longest, the shortest and each letter about a third of the time. The checker stops any of these from passing 45 percent.

## Changing a published question

A published question never changes under its ID. The ID ends in a hash of its full text, and the app refuses a question whose text does not match.

1. Edit the authored file in `lib/data/teaching/` or `lib/data/connections/` and raise the version in the question’s `id`: `…-transfer` becomes `…-transfer-v2`.
2. Update `why`, `show`, `words` and, if needed, `case.task` in the lesson guide. They are keyed by option ID.
3. Run `npm run course:generate`, `npm run course:topology` and `npm run content:validate`.

The learner’s earlier answer stays in their history with the wording they saw. The new version counts as unanswered and says that it was rewritten, and Today and Practice say how many questions that is about. The lesson is not offered again as the next lesson, its review date stays, and the course map shows it as “Some checks answered”. If they already know how the case ends, the new answer is saved as assisted. A Review question counts as a fresh try from memory.

## Before publishing

Let somebody who has not seen the key sit the new questions and argue for the other options. In December 2026 AI readers did this for all 303 questions, then again for the 174 that changed afterwards. Their 112 comments were about a term nobody had explained, a fact that was missing, or a second option that could be defended, and nearly all led to a repair.

Questions are AI-written from the source lessons and AI-checked. No human subject expert has reviewed them.

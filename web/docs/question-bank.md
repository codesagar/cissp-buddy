# Extra practice questions

Seventy lessons have extra practice questions, 157 in all, each with four options. A question belongs to one lesson through its `lessonId`, and it is practice for that lesson and nothing else. It is no check of the lesson: the course keeps its own questions, reviews and numbers, and nothing here changes them.

The questions are AI-written and AI-checked. No person with the CISSP has checked them, and they are not real exam questions. Every page that shows them says so.

| Address | What it shows |
| --- | --- |
| `#/unit/<lesson>/understand` | The memory map. Under its buttons stands a link to the practice questions of the lesson, if it has any |
| `#/practice/bank/<lesson>` | The practice questions of one lesson, one after the other, with a link back to the lesson |
| `#/practice` | At its end, closed until somebody opens it: every lesson with practice questions under its domain, with how many it has and how many were answered |

Any other address below `#/practice` shows the Practice page. A lesson without practice questions says so on its page.

## Where things live

| Piece | File |
| --- | --- |
| Questions and the ideas they belong to | `lib/data/bank/questions.json`, `lib/data/bank/items.json`, fetched only when a page needs them (`lib/bank/load.ts`) |
| What a question and an answer may contain | `lib/bank/types.ts` |
| Rules a program can check | `lib/bank/check.ts`, `scripts/validate-bank.mjs` (`npm run bank:check`, part of `content:validate`) |
| Which lesson has which questions, and how many were answered | `lib/bank/lessons.ts` |
| What is saved | `lib/bank/store.ts` |
| Pages | `components/bank/`, with the parts of a question that a lesson shares in `components/board/question-parts.tsx` |
| Tests | `tests/question-bank.test.mjs` for data, checker and storage, `tests/question-bank-page.test.mjs` for the pages |

## Rules

- **A lesson's page** asks all its questions each time, in the order of the file, whatever was answered before. A question that has an answer already says “answered before” and shows nothing else about it.
- **One press answers**, as in the story of a lesson: an option, or its number on the keyboard. The answer cannot be changed. Then come right or wrong, the right answer, the mix-up behind a wrong choice, what to remember, the reason for every option and the words of the question that decide it. Nothing of this shows before the answer.
- **The hint** is one press away. An answer after it is saved as assisted, also after a reload, and the page says “Hint used”.
- **Keys.** 1 to 4 answer. Enter or the right arrow goes on to the next question. Space scrolls, because the reasons are long. The second half of a double click neither answers nor goes on.
- **Focus.** After an answer the reading place is the verdict, after Next the new question, and at the end the count.
- **The end** counts the answers of this time through: how many, how many right, how many with the hint. It gives no share, no grade and no word about the exam, and it leads back to the lesson.
- **Storage.** `cissp-buddy:question-bank:v1` in this browser holds the answers and the open hints. It is never sent to the account, and no file of the course or the account reads it. A test checks both.
- **A damaged copy.** Each part is read on its own: readable answers and hints stay, the rest is dropped, and the original is set aside under `…:damaged:<time>` before anything is written. A copy with another version number is only set aside. If there is no space to set it aside, the readable answers show all the same, the page says so, and nothing is written over the original. In a browser that stores nothing the answers last until the page is closed, and the page says that too.
- **Answered** on the Practice page means: the question has an answer to the wording it has now. Several answers to one question count once.

## Changing the questions

Edit `lib/data/bank/questions.json` and run `npm run bank:check`.

- Keep the ID of a question, and raise its `version` when its text or its options change. Saved answers keep the version they belong to, so an answer to the old wording no longer counts as answered.
- `lessonId` must be a unit of `lib/data/course/manifest.json`, with the domain and the objective of the question. The checker says so when it is not.
- Every entry of `items` must be an idea in `items.json`. The page shows the names of these ideas after an answer. An idea also carries how much its authors thought it matters (`class`, `value`) and where the course teaches it (`lesson`, `card`); no page uses these yet.
- A question has exactly four different options, a reason for each that begins with “Correct.” only for the right one, a mix-up for each wrong option, and a `decisiveDetail` that stands in the stem word for word. The wording rules of [course questions](questions.md) apply, except that an option may be a bare name.
- No text may name an ID of the authors' evidence register (an E, a dash and digits) or promise anything about the exam. No field may be added: working notes of the authors do not reach the page.
- Over all questions no place holds the right option in more than 45 percent.

No program can tell whether a question is true. Read a new question against its lesson and its source before it goes in.

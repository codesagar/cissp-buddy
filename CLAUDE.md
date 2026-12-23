# Working on CISSP Buddy

The app is in `web/`. Read `PRODUCT.md` for what it is, `web/docs/visual-system.md` for how it looks and `web/docs/lesson-guides.md` for how it teaches.

## Before every pull request

```sh
cd web && npm run check:pr
```

This runs types, lint, unit tests, account tests, content checks, both production builds and the end-to-end suite, which signs in and studies real lessons in a browser. The same checks run on GitHub, which also repeats the learner journeys in Firefox and in WebKit, the engine of Safari, at iPhone size. A failing one blocks publishing. Never skip, loosen or delete a check to get a change through. If a check is wrong, fix it and say so in the pull request.

Passing checks is not the same as making sense. For any change a learner can see, also:

1. Open the built app as a new learner, on a desktop and a phone size, and go through at least one whole lesson: first screen, prediction, explanation, changed case, review.
2. On each screen ask: what is this telling me, has every term been explained, do I have the facts to answer, and is the next step obvious?
3. Say in the pull request which lessons you walked through and what you saw.

When somebody reports a problem, first add a test that fails because of it, then fix it.

## Rules that are easy to break

- Teach before asking. No lesson may ask about an idea or a fact its first screen has not given.
- Never show the answer to a question the learner has not answered yet.
- Questions, options, IDs, saved progress and evidence wording are fixed once published. Put new teaching in `web/lib/data/guides/`. Rewriting a question makes a new version with a new ID, and only when the owner asks: see `web/docs/questions.md`.
- Edit authored files, never generated output in `web/lib/data/course/`.
- No claims of mastery or exam readiness. Do not describe AI review as expert review.
- `web/public/firebase-config.json` and `firestore.rules` belong to the owner's account. Tests use the local emulators only.

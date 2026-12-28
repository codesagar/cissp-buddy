# CISSP Buddy

<!-- impeccable:product-schema 1 -->

## Platform

web

## Record Scope and Decision Precedence

This record describes the single-owner learning MVP, including Google sign-in and Firebase continuity. The personal-cloud execution record separates automated checks, sampled browser acceptance, and verified live deployment. Historical pilot proposals and delivery reports remain evidence of earlier stages, not current release acceptance.

- `planning/refined-proposal.md` establishes the product purpose, core workflows, and pilot boundaries.
- `planning/design-v3/learning-design-decisions.md` records the September 6 learning-model decisions. These supersede earlier proposals for a separate assessment at every concept node and remain requirements for future implementation.
- `web/README.md`, `web/docs/content-system.md`, and the implementation under `web/` describe the current course. Historical delivery reports retain their original validation and deployment limits.
- `planning/design-v3/focused-review.md` records prototype refinements through September 7 and their remaining validation limits. Prototype review does not establish production readiness.

## Users

CISSP learners who need to understand security concepts, connect related ideas, apply distinctions in scenarios, and revisit weaknesses. The product supports individual study in short, resumable sessions.

Every lesson is open to anybody, without signing in. A visitor's progress stays in their own browser. Signing in with Google keeps progress in the account; database rules allow that for one approved Firebase UID only, so any other account goes on learning in the browser. The lessons never wait for Google. The current deployment starts with fresh account datasets; browser records from before accounts existed are not migrated. Public multi-user access, roles, and administrative features are deferred. Firebase Spark with no linked billing account is the operating constraint.

## Product Purpose

Provide a connected study journey: understand a concept, explore its relationships, apply it in a scenario, inspect the explanation, and return to material needing review.

Success means useful navigation, understandable and accurate teaching, dependable saved progress, and evidence that clearly describes what the learner has actually done. Lesson visits, graph coverage, and results from a small question bank do not establish exam readiness or mastery.

## Positioning

The product combines visual explanations, a connected curriculum map, scenario practice, and an explainable review queue around one shared concept library. The map is a learning and navigation tool, not a separate content silo. Content quality and meaningful connections take priority over lesson volume.

## Operating Context

- The main course connects Today, Curriculum, Practice & review, Connections, and Saved progress & preferences through hash navigation. The original ten-lesson experience remains a separate static `/pilot/` entry.
- React, TypeScript, and plain Vite produce static files for GitHub Pages. There is no custom application server or server API. Firebase Authentication and Firestore provide required managed identity and private learning persistence; curriculum stays static. The build needs sibling `knowledge/` authoring inputs; reference PDFs in `resources/` are excluded.
- Keep the visual teaching system described in `web/docs/visual-system.md` and `web/docs/whiteboard.md`: a unit is taught on a hand-drawn whiteboard, domains are coloured lines, units are stations, and connection cases link them. Desktop and mobile use the same learning model. Short resumable sessions are a product intention, not a measured learning outcome.
- A loaded lesson can remain usable during a brief connection loss. Full offline reload support is not promised. Content failures must leave learner data untouched and offer retry/recovery.

## Capabilities and Constraints

### Main course and preserved pilot

- The canonical course contains eight domains and 101 units, 11 cross-domain connection cases, and five native input-driven labs. Every unit provides Understand → Predict → Transfer → Review, and explains the idea, its key terms and the case before the first question. On the page these are four tabs that open in any order: a memory map that tells the whole lesson on one page and its key ideas one by one (both Understand), a story that asks both questions (Predict and Transfer), and Review. Each tab shows whether it is done, and only Review has to be. In the story the learner goes on with Next until a question comes, answers with one press, and sees the reason and the right answer at once. The detailed diagram, the concepts and the lab stay one press away.
- Explanation coverage includes 795 distinct concepts across 1026 unit/concept occurrences. Direct assessment is narrower: 336 checks assess 503 distinct concepts. A unit result does not establish evidence for every concept in that unit.
- Today offers saved-position resume, due reviews, and a curriculum-order recommendation with a stated reason. Prerequisite exposure means a prior visit, not proof of understanding.
- Today and Practice derive a latest-response summary for current named unit checks, preserving compatible older-release IDs and earlier attempts. Incorrect, assisted, uncertain, and unanswered responses remain distinct. Unit review scheduling governs repair actions, so a completed changed retry is respected even while an earlier response remains in history. Connection evidence stays separate from unit-check denominators.
- Keep unit visits, correct unassisted answers to named checks, assisted answers, uncertainty, repeated exposure, review needs, unanswered checks, and concepts without directly scoped checks distinct. Do not infer mastery, exam readiness, or unseen-scenario performance.
- Preserve mistake/assistance scheduling and changed-case retry behavior. Mistakes, guesses, and assisted answers remain due; successful reviews use the existing bounded schedule. These intervals are transparent product rules, not validated mastery criteria.
- Retain question snapshots, semantic IDs, assistance/uncertainty flags, notes, dates, saved stages/steps/variants/exploration, and unfinished pilot quizzes: in Firebase for the account, in the browser for a visitor. A visitor's answers move to a new account at sign-in. An account that already has progress is asked first, and nothing saved in it is changed.
- Firebase save failures must be visible and retryable. No user-facing local guest, backup, export/import, or migration workflow is provided.
- Seventy units have extra practice questions, 157 four-option questions in all, each tied to one unit. The memory map of a unit links to them, and Practice lists them by domain with how many were answered. They are AI-written and AI-checked, and every page that shows them says that no person with the CISSP has checked them and that they are not real exam questions. Their answers stay in the browser under a key of their own. They are never sent to the account and do not enter unit checks, review scheduling, the learning summary or any count of the course. There is no mixed or timed run, no adaptive selection and no evaluation of the learner. See `web/docs/question-bank.md`.
- Shared teaching content is deterministic generated JSON, packaged as a small manifest and release-specific lazy unit/case files. The pilot curriculum loads only on its own page. Published question semantics and release identities are immutable.

### Google and Firebase learning

- Google sign-in identifies the owner. Only the configured UID can read/write its private Firestore paths; all other users and unknown collections are denied. An empty owner UID allows account setup without reading or uploading learning records.
- A new account initializes empty Firebase datasets automatically. Existing Firebase records are loaded and are never silently replaced.
- Hydrate and validate complete cloud records before enabling edits. Keep submitted answer snapshots separate from mutable positions, review dates, and notes. Do not call a denied or offline read an empty account.
- Google sign-in uses persistent browser authentication. Learning progress is stored in Firebase; unconfirmed changes remain in memory until saved.
- Unconfirmed saves remain visible and retryable while the page stays open. Full offline reload and automatic conflict resolution are not promised. Pilot timer checkpoints can lag by up to 15 seconds.

### Deferred scope and evidence limits

Public multi-user support, roles, administration, billing/subscriptions, custom domains, an editorial console, adaptive-learning engines, simulated CAT, pass probabilities, open-ended chat, social features, and a new curriculum are outside this MVP. The December 2026 visual-first interface redesign was requested by the owner; it changes presentation only, not curriculum, question identities, evidence rules or saved-progress format. Later that month the owner found that lessons asked questions before teaching anything, so every lesson gained a plain-language guide shown before its first question. On 23 December 2026 the owner asked for every lesson to be open without signing in, with a small invitation to sign in at the top right. Human learner testing and subject-expert review remain outstanding. AI and browser QA do not establish educational effectiveness.

## Brand Commitments

The product name is CISSP Buddy. Teaching uses plain-language explanations, realistic examples, meaningful diagrams, and explicit misconceptions or comparisons. Progress and review language must describe evidence honestly.

The main course retains its light and dark themes, saved preferences, semantic styling, visible focus, and reduced-motion controls. Preserve the teaching design while correcting concrete usability defects.

Historical planning documents named in this record remain in the original production workspace. The minimal publication checkout includes only the selected review fixtures required by current checks; historical delivery reports are preserved locally.

## Evidence on Hand

- `web/lib/data/` contains original authoring records; `web/docs/content-system.md` describes content validation, release integrity, and the expansion workflow.
- `planning/refined-proposal.md` records product boundaries and acceptance checks; `planning/design-v3/` records the later learning-model decisions and prototype review evidence.
- Reference PDFs are held in `resources/`. They are not website assets and must not be included in publication or treated as permission to reproduce proprietary question banks.
- Content is described as AI source-checked, not independently expert-reviewed or official ISC2 training. Model review must not be relabeled as expert review.
- Prototype walkthroughs and automated implementation checks have bounded coverage. They do not prove comprehensive accessibility, production behavior, educational effectiveness, or exam readiness. Do not invent learner results, testimonials, or validation claims.

## Product Principles

1. Keep exploration, explanation, practice, and review connected through shared content and stable identifiers.
2. Prioritize accurate teaching and defensible questions over curriculum volume; record sources and review status honestly.
3. Separate activity from assessment evidence and repeated exposure from unseen-scenario performance.
4. Preserve learner orientation, saved work, and access to explanations across navigation and review.
5. Expand through coherent, validated learning units without implying coverage or effectiveness beyond the evidence.
6. Keep maintenance simple for a beginner: understandable React/TypeScript, ordinary functions, static deployment, and minimal dependencies. Use owner-only managed continuity, scoped recovery copies, and ordinary last-write-wins behavior. Do not add speculative abstractions, conflict resolution, event sourcing, queues, microservices, a state-management framework, or an adaptive-learning engine without a concrete authorized product need.

7. Keep the interface focused on the current learning task: one primary action, concise navigation, quiet system typography and minimal repeated framing. Disclose optional history, playback and supporting detail. Keep actual case facts, readable explanations, feedback, saving problems and recovery actions prominent.

## Accessibility & Inclusion

Support keyboard navigation, visible focus, accessible contrast, reduced motion, and text or icon equivalents for color. Provide equivalent concept navigation through the outline. Distinguish keyboard focus, selection, and review states.

Keep labels readable without requiring a zoomed-out graph. Mobile must support learning and exploration as a coherent flow rather than a reduced desktop canvas. Do not impose timed cutoffs that penalize slower reading or explanation review. Comprehensive keyboard and narrow-viewport verification remains necessary where the prototype reviews explicitly leave it open.

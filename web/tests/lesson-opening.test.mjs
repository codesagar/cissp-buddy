/** A learner must be taught before being asked. These checks exist because one release forgot that. */
import '../scripts/qa-tsx-loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  fallbackOpening,
  guideProblems,
  isStockFeedback,
  isStockHint,
  lessonModel,
  plainLimits,
  tellsChangedCase,
  withGuide,
} from '../lib/course/guide.ts';
import { effectiveTeaching } from '../lib/course/learner-state.ts';
const { LessonOpening, CaseRecap } = await import(
  '../components/lesson-opening.tsx'
);
const data = new URL('../lib/data/', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, data), 'utf8'));
const lessons = ['units', 'connections'].flatMap((kind) =>
  readdirSync(new URL(`course/${kind}/`, data)).map((file) =>
    read(`course/${kind}/${file}`),
  ),
);
const guideOf = (id) => read(`guides/${id}.json`);
const draw = (component, props) =>
  renderToStaticMarkup(React.createElement(component, props));
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
const policy = lessons.find((l) => l.id === 'd1-o06-policy-framework');

test('every lesson has a guide that teaches before it asks', () => {
  assert.equal(lessons.length, 101);
  const failing = lessons.flatMap((lesson) =>
    guideProblems(guideOf(lesson.id), lesson).map((p) => `${lesson.id}: ${p}`),
  );
  assert.deepEqual(failing, []);
});

test('the first screen shows the idea, every tested term and the facts before the question', () => {
  for (const lesson of lessons) {
    const guide = guideOf(lesson.id),
      model = lessonModel(lesson);
    const html = draw(LessonOpening, { opening: guide, model });
    const at = (mark) => {
      const place = html.indexOf(mark);
      assert.ok(place >= 0, `${lesson.id} shows ${mark}`);
      return place;
    };
    const question = at('data-opening="task"');
    for (const mark of [
      'data-opening="idea"',
      'data-opening="terms"',
      'data-opening="situation"',
      'data-opening="fact"',
      ...model.prediction.conceptIds.map((id) => `data-concept="${id}"`),
    ])
      assert.ok(at(mark) < question, `${lesson.id}: ${mark} precedes the question`);
    assert.ok(question < html.indexOf('Make my prediction'));
    assert.equal(html.match(/course-primary/g).length, 1);
    assert.ok(plain(html).split(/\s+/).length > 120, `${lesson.id} is not empty`);
  }
});

test('the case stays beside the first question', () => {
  const guide = guideOf(policy.id);
  const text = plain(draw(CaseRecap, { opening: guide }));
  assert.ok(text.includes(guide.case.situation));
  for (const fact of guide.case.facts) assert.ok(text.includes(fact.value));
});

test('a guide leaves questions, options, IDs and step order untouched', () => {
  for (const lesson of lessons.filter((l) => l.teaching)) {
    const guide = guideOf(lesson.id);
    const shown = withGuide(lesson, guide).teaching;
    for (const kind of ['prediction', 'transfer', 'retry'])
      assert.deepEqual(shown[kind], lesson.teaching[kind]);
    // Only a step the guide names in focus may light up something else.
    const lit = (states) =>
      states.map((s) =>
        guide.focus?.[s.id] ? [s.id] : [s.id, s.activeNodeIds, s.activeEdgeIndexes],
      );
    assert.deepEqual(lit(shown.states), lit(lesson.teaching.states));
    assert.deepEqual(
      shown.edges.map((e) => [e.from, e.to, e.kind]),
      lesson.teaching.edges.map((e) => [e.from, e.to, e.kind]),
    );
  }
  assert.equal(withGuide(policy, null), policy);
});

test('template texts are always replaced by a reason or a hint', () => {
  for (const lesson of lessons) {
    const guide = guideOf(lesson.id);
    for (const kind of ['prediction', 'transfer', 'retry']) {
      const check = lessonModel(lesson)[kind];
      const hint = guide.hints?.[kind] || check.hint;
      assert.ok(!isStockHint(hint), `${lesson.id} ${kind} hint`);
      for (const option of check.options) {
        const reason = guide.why?.[kind]?.[option.id] || option.feedback;
        assert.ok(!isStockFeedback(reason), `${lesson.id} ${kind} ${option.id}`);
      }
    }
  }
});

test('a step that answers the changed case is always the last one, so it can wait', () => {
  let waiting = 0;
  for (const lesson of lessons) {
    const { states } = lessonModel(lesson);
    states.forEach((state, i) => {
      if (!tellsChangedCase(state)) return;
      waiting += 1;
      assert.equal(i, states.length - 1, lesson.id);
    });
    assert.ok(states.filter((s) => !tellsChangedCase(s)).length >= 3, lesson.id);
  }
  assert.ok(waiting > 30);
});

test('a lesson whose guide cannot load still explains its tested concepts', () => {
  for (const lesson of lessons.filter((l) => l.teaching)) {
    const html = draw(LessonOpening, {
      opening: fallbackOpening(lesson),
      model: lesson.teaching,
    });
    assert.ok(!html.includes('unresolved at prediction time'), lesson.id);
    for (const id of lesson.teaching.prediction.conceptIds)
      if (lesson.conceptIds.includes(id))
        assert.ok(html.includes(`data-concept="${id}"`), `${lesson.id} ${id}`);
  }
});

test('the checker rejects the ways a guide can fail a learner', () => {
  const good = guideOf(policy.id);
  const breaks = (change, expected) => {
    const bad = structuredClone(good);
    change(bad);
    const found = guideProblems(bad, policy).join('\n');
    assert.match(found, expected);
  };
  assert.deepEqual(guideProblems(good, policy), []);
  breaks((g) => g.terms.splice(1, 1), /must explain security-standard/);
  breaks((g) => (g.case.facts = []), /case\.facts needs/);
  breaks((g) => {
    g.case.facts[1].value = 'Administrator passwords need a minimum length';
    g.case.task = 'Which type of document should hold the rule?';
  }, /mentions "fifteen characters"/);
  breaks(
    (g) =>
      (g.case.situation +=
        ` ${policy.teaching.prediction.options.find((o) => o.correct).label}.`),
    /gives away the first answer/,
  );
  breaks((g) => delete g.why.transfer, /say in plain words why/);
  breaks((g) => delete g.show.retry, /a step ID, or null when no picture fits/);
  breaks((g) => (g.show.prediction[policy.teaching.prediction.options[0].id] = 'no-such-step'), /unknown step/);
  breaks(
    (g) => (g.words = { transfer: [{ word: 'quantum annealing', means: 'something this question never says' }] }),
    /which the question does not use/,
  );
  breaks((g) => (g.arrows = { base: { 99: 'leads to' } }), /has no arrow 99/);
  const answer = policy.teaching.prediction.options.find((o) => o.correct).label;
  const rest = `${policy.teaching.prediction.prompt} ${good.case.task} ${policy.teaching.prediction.options
    .filter((o) => !o.correct)
    .map((o) => o.label)
    .join(' ')}`.toLowerCase();
  const telling = answer.toLowerCase().match(/[a-z]{4,}/g).find((word) => !rest.includes(word));
  breaks(
    (g) => (g.words = { prediction: [{ word: telling, means: 'a word that only the right option uses' }] }),
    /explains words of the right option only/,
  );
  // A prompt that asks nothing needs a question in plain words next to it.
  const silent = structuredClone(policy);
  silent.teaching.transfer.prompt = 'The login screen changed, but the minimum did not.';
  assert.match(guideProblems(good, silent).join('\n'), /ask\.transfer is needed/);
  breaks((g) => delete g.concepts, /concepts\.security-guideline is needed/);
  breaks((g) => (g.idea = 'Read this lesson.'), /idea has 3 words/);
});

test('learners never see notes written for course authors', () => {
  for (const lesson of lessons) {
    const shown = plainLimits(lessonModel(lesson).assumptions);
    assert.ok(shown.length >= 2, lesson.id);
    assert.doesNotMatch(
      shown.join(' '),
      /canonical|this treatment|renderer|bounded decision|printed relation/i,
      lesson.id,
    );
  }
});

test('every step highlights boxes that its own picture has', () => {
  for (const lesson of lessons) {
    const model = lessonModel(lesson);
    for (const variant of [undefined, ...(model.variants || [])]) {
      const { nodes } = effectiveTeaching(model, variant);
      const known = new Set(nodes.map((node) => node.id));
      for (const state of (variant || model).states)
        for (const id of state.activeNodeIds)
          assert.ok(known.has(id), `${lesson.id}/${variant?.id || 'base'}/${state.id}: ${id}`);
    }
  }
});

test('the changed case of 1.6 lights up the procedure, which is what is out of date', () => {
  const { teaching } = withGuide(policy, guideOf(policy.id));
  for (const state of [
    teaching.states.find((s) => s.id === 'changed-case'),
    ...teaching.variants[0].states,
  ]) {
    assert.ok(state.activeNodeIds.includes('security-procedure'), state.id);
    assert.ok(!state.activeNodeIds.includes('policy-exception'), state.id);
    for (const box of Object.keys(state.statuses))
      assert.ok(state.activeNodeIds.includes(box), `${state.id}: ${box}`);
  }
});

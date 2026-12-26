import type { ConnectionDetail, CourseUnit, TeachingModel } from './types';

/** How the key terms relate, which decides how they are drawn. */
export type PictureForm = 'levels' | 'chain' | 'compare' | 'cycle' | 'parts';
export type CheckKind = 'prediction' | 'transfer' | 'retry';
export interface GuideText {
  title: string;
  text: string;
}
/** Plain-language teaching shown around a lesson. It never replaces a question, its options or its ID. */
export interface LessonGuide {
  id: string;
  idea: string;
  picture: { form: PictureForm; caption: string };
  terms: { concept: string; name: string; means: string; link?: string }[];
  case: {
    situation: string;
    facts: { label: string; value: string }[];
    task: string;
  };
  /** Keyed by state ID, covering the worked case and every changed case. */
  steps: Record<string, GuideText>;
  /** The question in simpler words, where the published wording is hard to follow. */
  ask?: { transfer?: string; retry?: string };
  /** Hints that replace stock ones, keyed by check. */
  hints?: Partial<Record<CheckKind, string>>;
  /** Reasons that replace stock feedback, keyed by check and option ID. */
  why: Partial<Record<CheckKind, Record<string, string>>>;
  /** The step whose picture fits that reason, keyed by check and option ID. Null when no picture does. */
  show?: Partial<Record<CheckKind, Record<string, string | null>>>;
  /** Words in a question or its options that the lesson has not explained by then. */
  words?: Partial<Record<CheckKind, { word: string; means: string }[]>>;
  /** Arrow labels that replace unclear ones. Keyed by “base” or changed case ID, then by the arrow number shown. */
  arrows?: Record<string, Record<string, string>>;
  /** What the lesson's other concepts mean, by concept ID, for those that have no term card. */
  concepts?: Record<string, string>;
  /** Card notes that replace unclear ones, keyed by step ID and box ID. */
  notes?: Record<string, Record<string, string>>;
  /** What a step lights up, where the source points at the wrong part of its picture. Arrows by the number shown. */
  focus?: Record<string, { boxes: string[]; arrows: number[] }>;
  takeaway: string;
}
export const pictureForms: PictureForm[] = [
  'levels',
  'chain',
  'compare',
  'cycle',
  'parts',
];
const optionText = (check: { options: { label: string }[] }) =>
  check.options.map((o) => o.label).join(' ');
const checks: CheckKind[] = ['prediction', 'transfer', 'retry'];
const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);
const content = (text: string) =>
  new Set(text.toLowerCase().match(/[a-z][a-z-]{4,}/g) || []);
const quantity =
  /\b(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|sixty|ninety)[- ](?:character|second|minute|hour|day|week|month|year|percent)s?\b/gi;
const same = (text: string) => text.toLowerCase().replaceAll('-', ' ').replace(/s\b/g, '');

/** Feedback assembled from a pattern instead of a reason. */
export const isStockFeedback = (text: string) =>
  /Why this answer fails|Repair target|uses the displayed relation|preserves its scope|Use the case evidence to apply|That shortcut ignores the decisive/i.test(
    text,
  );
export const isStockHint = (text: string) =>
  /^(?:Trace the changed fact to|Name the controlling relationship|Identify what changed, who owns)/.test(
    text,
  );
/** Course shorthand that means nothing to somebody reading the subject for the first time. */
export const shorthand =
  /controlling (?:relation|condition|fact)|focal relation|canonical|recomput|case evidence|displayed relation|repair target|prediction time|bounded action|named relation|\bthe learner\b/i;

/** The last step of some worked cases states the answer to the changed case that follows it. */
export const tellsChangedCase = (state: { id: string; title: string }) =>
  state.id === 'changed-case' || /^Changed fact\b/.test(state.title);

export const lessonModel = (lesson: CourseUnit | ConnectionDetail) =>
  ('model' in lesson ? lesson.model : lesson.teaching) as TeachingModel;
export const lessonStates = (model: TeachingModel) => [
  ...model.states,
  ...(model.variants || []).flatMap((variant) => variant.states),
];
/** Words only the right option uses, so other text can be checked for giving it away. */
export function tellTale(options: { label: string; correct: boolean }[], known: string) {
  const others = content(
    `${options.filter((o) => !o.correct).map((o) => o.label).join(' ')} ${known}`,
  );
  return [
    ...content(options.filter((o) => o.correct).map((o) => o.label).join(' ')),
  ].filter((word) => !others.has(word));
}
export const reveals = (marks: string[], text: string) => {
  const said = content(text);
  const hits = marks.filter((word) => said.has(word));
  return marks.length >= 3 && hits.length / marks.length >= 0.6 ? hits : [];
};
/** Five words in a row that a text takes from the right option, and that neither the question nor a wrong option says. */
export const quotes = (
  options: { label: string; correct: boolean }[],
  known: string,
  text: string,
) => {
  const plain = (value: string) => ` ${(same(value).match(/[a-z0-9’']+/g) || []).join(' ')} `;
  const others = plain(`${known} | ${options.filter((o) => !o.correct).map((o) => o.label).join(' | ')}`);
  const said = plain(text);
  const right = plain(options.find((o) => o.correct)?.label || '').trim().split(' ');
  const runs = right.slice(4).map((_, i) => right.slice(i, i + 5).join(' '));
  const run = runs.find((r) => said.includes(` ${r} `) && !others.includes(` ${r} `));
  return run ? [run] : [];
};

/** Everything a guide must do before a learner may see it. Returns readable problems. */
export function guideProblems(
  guide: LessonGuide,
  lesson: CourseUnit | ConnectionDetail,
): string[] {
  const model = lessonModel(lesson);
  const problems: string[] = [];
  const need = (ok: unknown, message: string) => {
    if (!ok) problems.push(message);
  };
  const sized = (name: string, text: unknown, min: number, max: number) => {
    const count = typeof text === 'string' ? words(text).length : 0;
    need(
      count >= min && count <= max,
      `${name} has ${count} words; use ${min} to ${max}.`,
    );
  };
  need(guide.id === lesson.id, `id must be ${lesson.id}.`);
  sized('idea', guide.idea, 22, 65);
  need(pictureForms.includes(guide.picture?.form), 'picture.form is unknown.');
  sized('picture.caption', guide.picture?.caption, 5, 24);

  const known = new Set(
    'model' in lesson
      ? model.nodes.flatMap((n) => n.conceptIds)
      : lesson.conceptIds,
  );
  for (const id of model.prediction.conceptIds) known.add(id);
  const most = Math.max(5, model.prediction.conceptIds.length);
  need(
    guide.terms.length >= 3 && guide.terms.length <= most,
    `terms has ${guide.terms.length} entries; use 3 to ${most}.`,
  );
  for (const term of guide.terms) {
    need(known.has(term.concept), `term ${term.concept} is not in this lesson.`);
    sized(`term ${term.concept} name`, term.name, 1, 6);
    sized(`term ${term.concept} means`, term.means, 7, 32);
    if (term.link) sized(`term ${term.concept} link`, term.link, 1, 6);
  }
  need(
    new Set(guide.terms.map((t) => t.concept)).size === guide.terms.length,
    'terms repeats a concept.',
  );
  for (const id of model.prediction.conceptIds)
    need(
      guide.terms.some((t) => t.concept === id),
      `terms must explain ${id}, which the first question checks.`,
    );

  sized('case.situation', guide.case.situation, 25, 85);
  need(
    guide.case.facts.length >= 2 && guide.case.facts.length <= 5,
    'case.facts needs 2 to 5 entries.',
  );
  for (const fact of guide.case.facts) {
    sized(`fact "${fact.label}" label`, fact.label, 1, 5);
    sized(`fact "${fact.label}" value`, fact.value, 3, 26);
  }
  sized('case.task', guide.case.task, 6, 36);
  need(guide.case.task.trim().endsWith('?'), 'case.task must be a question.');

  const caseText = [
    guide.case.situation,
    ...guide.case.facts.flatMap((f) => [f.label, f.value]),
    guide.case.task,
  ].join(' ');
  const asked = `${model.prediction.prompt} ${model.prediction.options.map((o) => o.label).join(' ')}`;
  for (const amount of new Set(asked.match(quantity) || []))
    need(
      same(caseText).includes(same(amount)),
      `the question mentions "${amount}", which the case never states.`,
    );
  const names = guide.terms.map((t) => t.name).join(' ');
  const told = [
    ...reveals(
      tellTale(model.prediction.options, `${model.prediction.prompt} ${names}`),
      caseText,
    ),
    ...quotes(model.prediction.options, model.prediction.prompt, caseText),
  ];
  need(!told.length, `the case gives away the first answer (${told.join(', ')}).`);

  const states = lessonStates(model);
  const ids = new Set(states.map((s) => s.id));
  for (const state of states) {
    const step = guide.steps[state.id];
    need(step, `steps is missing ${state.id}.`);
    if (!step) continue;
    sized(`step ${state.id} title`, step.title, 2, 10);
    sized(`step ${state.id} text`, step.text, 14, 75);
  }
  for (const id of Object.keys(guide.steps))
    need(ids.has(id), `steps has unknown state ${id}.`);
  const marks = tellTale(
    model.transfer.options,
    `${model.transfer.prompt} ${names}`,
  );
  for (const state of model.states.filter((s) => !tellsChangedCase(s))) {
    const text = guide.steps[state.id]?.text || '';
    const hits = [
      ...reveals(marks, text),
      ...quotes(model.transfer.options, model.transfer.prompt, text),
    ];
    need(
      !hits.length,
      `step ${state.id} gives away the changed-case answer (${hits.join(', ')}).`,
    );
  }

  for (const kind of ['transfer', 'retry'] as const) {
    const question = guide.ask?.[kind];
    need(
      question || model[kind].prompt.trim().endsWith('?'),
      `ask.${kind} is needed: the prompt asks nothing, so ask it in plain words.`,
    );
    if (question) {
      sized(`ask.${kind}`, question, 4, 26);
      need(question.trim().endsWith('?'), `ask.${kind} must be a question.`);
      const hits = [
        ...reveals(
          tellTale(model[kind].options, `${model[kind].prompt} ${names}`),
          question,
        ),
        ...quotes(model[kind].options, model[kind].prompt, question),
      ];
      need(!hits.length, `ask.${kind} gives away its answer (${hits.join(', ')}).`);
    }
  }
  for (const kind of checks) {
    if (isStockHint(model[kind].hint))
      need(guide.hints?.[kind], `hints.${kind} is needed: its hint is a template.`);
    if (guide.hints?.[kind]) sized(`hints.${kind}`, guide.hints[kind], 6, 36);
    const options = new Map(model[kind].options.map((o) => [o.id, o]));
    for (const option of model[kind].options)
      need(
        guide.why?.[kind]?.[option.id],
        `why.${kind}.${option.id} is needed: say in plain words why this option is right or wrong here.`,
      );
    for (const option of model[kind].options) {
      const shown = guide.show?.[kind]?.[option.id];
      const name = `show.${kind}.${option.id}`;
      need(shown !== undefined, `${name} is needed: a step ID, or null when no picture fits.`);
      if (!shown) continue;
      need(ids.has(shown), `${name} names unknown step ${shown}.`);
      if (kind === 'prediction')
        need(
          model.states.some((s) => s.id === shown && !tellsChangedCase(s)),
          `${name} must be a step of the worked case that keeps the changed case hidden.`,
        );
    }
    for (const { word, means } of guide.words?.[kind] || []) {
      sized(`words.${kind} "${word}" word`, word, 1, 5);
      sized(`words.${kind} "${word}" means`, means, 4, 24);
      need(
        same(`${model[kind].prompt} ${optionText(model[kind])} ${Object.values(guide.ask || {}).join(' ')} ${guide.case.task}`).includes(same(word)),
        `words.${kind} explains "${word}", which the question does not use.`,
      );
    }
    // Explaining only the right option's words would point at it.
    const asked = same(`${model[kind].prompt} ${Object.values(guide.ask || {}).join(' ')} ${guide.case.task}`);
    const owners = (guide.words?.[kind] || [])
      .filter(({ word }) => !asked.includes(same(word)))
      .map(({ word }) =>
        model[kind].options.filter((o) => same(o.label).includes(same(word))),
      );
    need(
      !owners.some((own) => own.length && own.every((o) => o.correct)) ||
        owners.some((own) => own.some((o) => !o.correct)),
      `words.${kind} explains words of the right option only, which points at it. Explain a word from a wrong option too.`,
    );
    need((guide.words?.[kind] || []).length <= 5, `words.${kind} has more than 5 entries.`);
    for (const [id, text] of Object.entries(guide.why?.[kind] || {})) {
      need(options.has(id), `why.${kind}.${id} is not an option.`);
      sized(`why.${kind}.${id}`, text, 10, 60);
    }
  }
  sized('takeaway', guide.takeaway, 8, 38);
  const carded = new Set(guide.terms.map((t) => t.concept));
  for (const concept of 'concepts' in lesson ? lesson.concepts : [])
    need(
      carded.has(concept.id) ||
        guide.concepts?.[concept.id] ||
        // Some source notes are shorthand, and some repeat the decision instead of a meaning.
        (words(concept.definition).length >= 8 &&
          !same(concept.decision).includes(same(concept.definition))),
      `concepts.${concept.id} is needed: "${concept.definition}" does not explain it.`,
    );
  for (const [id, means] of Object.entries(guide.concepts || {})) {
    need(known.has(id), `concepts.${id} is not in this lesson.`);
    need(!carded.has(id), `concepts.${id} already has a term card.`);
    sized(`concepts.${id}`, means, 7, 32);
  }
  for (const [part, labels] of Object.entries(guide.arrows || {})) {
    const own = part === 'base' ? model : model.variants?.find((v) => v.id === part);
    need(own?.edges, `arrows.${part} is not a part with its own arrows.`);
    for (const [number, label] of Object.entries(labels)) {
      need(own?.edges?.[Number(number) - 1], `arrows.${part} has no arrow ${number}.`);
      sized(`arrows.${part}.${number}`, label, 1, 8);
    }
  }
  for (const [id, notes] of Object.entries(guide.notes || {})) {
    const state = states.find((s) => s.id === id);
    need(state, `notes has unknown step ${id}.`);
    for (const [box, note] of Object.entries(notes)) {
      need(
        state?.statuses?.[box] || guide.focus?.[id]?.boxes.includes(box),
        `notes.${id}.${box} is not part of that step.`,
      );
      need(note.length <= 44, `notes.${id}.${box} is longer than 44 characters.`);
    }
  }

  for (const [id, { boxes, arrows }] of Object.entries(guide.focus || {})) {
    const variant = model.variants?.find((v) => v.states.some((s) => s.id === id));
    const nodes = variant?.nodes || model.nodes,
      edges = variant?.edges || model.edges;
    need(ids.has(id), `focus has unknown step ${id}.`);
    need(boxes.length, `focus.${id} lights up nothing.`);
    for (const box of boxes)
      need(nodes.some((n) => n.id === box), `focus.${id} has no box ${box}.`);
    for (const arrow of arrows) {
      const edge = edges[arrow - 1];
      need(
        edge && boxes.includes(edge.from) && boxes.includes(edge.to),
        `focus.${id} arrow ${arrow} must join two of its boxes.`,
      );
    }
  }

  const all = [
    guide.idea,
    guide.picture?.caption,
    ...guide.terms.flatMap((t) => [t.name, t.means, t.link || '']),
    guide.case.situation,
    ...guide.case.facts.map((f) => f.value),
    guide.case.task,
    ...Object.values(guide.steps).flatMap((s) => [s.title, s.text]),
    ...Object.values(guide.ask || {}),
    ...Object.values(guide.hints || {}),
    ...Object.values(guide.why || {}).flatMap((o) => Object.values(o || {})),
    ...Object.values(guide.words || {}).flatMap((list) => list.map((w) => w.means)),
    ...Object.values(guide.arrows || {}).flatMap((o) => Object.values(o)),
    ...Object.values(guide.concepts || {}),
    ...Object.values(guide.notes || {}).flatMap((o) => Object.values(o)),
    guide.takeaway,
  ];
  for (const text of all) {
    const jargon = text?.match(shorthand);
    need(!jargon, `"${jargon?.[0]}" is course shorthand; say it plainly.`);
    need(
      !/-->|→|undefined|\bTODO\b|\u2014/.test(text || ''),
      `remove arrows, dashes or leftovers from "${text?.slice(0, 50)}".`,
    );
    for (const sentence of (text || '').split(/(?<=[.?!])\s+/))
      need(
        words(sentence).length <= 32,
        `this sentence is too long: "${sentence.slice(0, 60)}…".`,
      );
  }
  return problems;
}

/** A readable opening built from the source lesson, for the rare case that a guide cannot load. */
export function fallbackOpening(
  unit: CourseUnit,
): Pick<LessonGuide, 'idea' | 'picture' | 'terms' | 'case'> {
  const model = unit.teaching as TeachingModel;
  const tested = model.prediction.conceptIds;
  const rank = (id: string) => (tested.includes(id) ? 0 : 1);
  const facts = (model.openingFacts || []).filter(
    (fact) => !/unresolved at prediction time/.test(fact.value),
  );
  return {
    idea: unit.summary,
    picture: { form: 'parts', caption: model.question },
    terms: [...unit.concepts]
      .sort((a, b) => rank(a.id) - rank(b.id))
      .slice(0, Math.max(3, tested.length))
      .map((c) => ({ concept: c.id, name: c.label, means: c.definition })),
    case: { situation: model.scenario, facts, task: model.prediction.prompt },
  };
}

/** The lesson with readable step texts. Questions, options and IDs stay exactly as published. */
export function withGuide(unit: CourseUnit, guide: LessonGuide | null): CourseUnit {
  const model = unit.teaching;
  if (!guide || !model) return unit;
  const readable = (states: TeachingModel['states']) =>
    states.map((state) => {
      const step = guide.steps[state.id];
      const focus = guide.focus?.[state.id];
      const notes = Object.entries({ ...state.statuses, ...guide.notes?.[state.id] });
      return step
        ? {
            ...state,
            ...(focus && {
              activeNodeIds: focus.boxes,
              activeEdgeIndexes: focus.arrows.map((arrow) => arrow - 1),
            }),
            statuses: Object.fromEntries(
              focus ? notes.filter(([box]) => focus.boxes.includes(box)) : notes,
            ),
            title: step.title,
            caption: step.text,
          }
        : state;
    });
  const labeled = <E extends { label: string }>(edges: E[], part: string) =>
    edges.map((edge, i) => ({
      ...edge,
      label: guide.arrows?.[part]?.[i + 1] || edge.label,
    }));
  return {
    ...unit,
    teaching: {
      ...model,
      scenario: guide.case.situation,
      takeaway: guide.takeaway,
      edges: labeled(model.edges, 'base'),
      states: readable(model.states),
      variants: model.variants?.map((variant) => ({
        ...variant,
        ...(variant.edges && { edges: labeled(variant.edges, variant.id) }),
        states: readable(variant.states),
      })),
    },
  };
}

/** What a concept means in this lesson, in the plainest words we have for it. */
export const conceptMeaning = (
  guide: Pick<LessonGuide, 'terms' | 'concepts'> | null,
  concept: { id: string; definition: string },
) =>
  guide?.terms.find((term) => term.concept === concept.id)?.means ||
  guide?.concepts?.[concept.id] ||
  concept.definition;

/** Most lessons repeat notes written for course authors. Learners get two plain lines and the notes about this case. */
export const plainLimits = (assumptions: string[]) => {
  const own = assumptions.filter(
    (text) =>
      !/canonical (?:unit|content)|printed relation|stated scope and retained evidence|A highlighted path means|teaches one bounded decision|if used by the renderer/.test(
        text,
      ),
  );
  return [
    'This is one example. It is not a rule for every organization, product or law.',
    'A highlighted card or arrow shows what the step is about. It does not mean the event happened.',
    ...own,
  ];
};

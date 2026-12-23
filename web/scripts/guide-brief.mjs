/** Prints everything an author needs to write one lesson guide. Usage: guide-brief.mjs <lesson-id> */
import fs from 'node:fs';
import { isStockFeedback, isStockHint, lessonModel, tellsChangedCase } from '../lib/course/guide.ts';
const data = new URL('../lib/data/course/', import.meta.url);
for (const id of process.argv.slice(2)) {
  const kind = id.startsWith('cross-') ? 'connections' : 'units';
  const lesson = JSON.parse(fs.readFileSync(new URL(`${kind}/${id}.json`, data), 'utf8'));
  const m = lessonModel(lesson);
  const out = [`\n######## ${id}: ${lesson.title}`];
  const say = (name, text) => text && out.push(`${name}: ${text}`);
  say('SUMMARY', lesson.summary);
  say('GOAL', lesson.outcome);
  say('PLAIN', m.learningJob?.plainExplanation);
  for (const s of lesson.sections || []) say(`SECTION ${s.title}`, `${s.body} * ${s.keyPoints.join(' * ')}`);
  for (const w of lesson.workedExamples || []) say(`WORKED EXAMPLE ${w.title}`, `${w.situation} / ${w.reasoning} / ${w.takeaway}`);
  for (const x of lesson.misconceptions || []) say('MISCONCEPTION', `${x.claim} / ${x.correction}`);
  for (const c of lesson.concepts || []) say(`CONCEPT ${c.id}`, `${c.label}. ${c.definition} Decide: ${c.decision} Watch: ${c.failureExample}`);
  if (kind === 'connections') say('CONCEPT IDS', [...new Set(m.nodes.flatMap((n) => n.conceptIds))].join(', '));
  say('SCENARIO', m.scenario);
  say('RELATION', m.focalRelation);
  say('TAKEAWAY', m.takeaway);
  for (const f of m.openingFacts || []) if (!/unresolved at prediction/.test(f.value)) say('FACT', `${f.label}: ${f.value}`);
  if (m.quantitative) say('NUMBERS SHOWN', JSON.stringify(m.quantitative));
  for (const n of m.nodes) say(`BOX ${n.id}`, `${n.label}. ${n.detail}`);
  m.edges.forEach((e, i) => say(`ARROW ${i + 1} (arrows.base)`, `${e.from} ${e.label} ${e.to}`));
  const states = (list, name) => {
    for (const s of list)
      say(
        `STEP ${s.id} (${name}${name === 'worked case' && tellsChangedCase(s) ? ', shown only after the changed case is answered' : ''})`,
        `${s.title} | ${s.caption} | highlights: ${s.activeNodeIds.join(', ')} ${JSON.stringify(s.statuses || {})}`,
      );
  };
  states(m.states, 'worked case');
  for (const v of m.variants || []) {
    say(`CHANGED CASE ${v.label}`, v.changedFact);
    // Many changed cases are drawn with their own boxes, so the step texts must name these.
    if (v.nodes) for (const n of v.nodes) say(`  CHANGED BOX ${n.id}`, `${n.label}. ${n.detail}`);
    else say('  CHANGED BOXES', 'the same boxes as the worked case');
    (v.edges || []).forEach((e, i) => say(`  CHANGED ARROW ${i + 1} (arrows.${v.id})`, `${e.from} ${e.label} ${e.to}`));
    states(v.states, `changed case "${v.label}"`);
  }
  for (const k of ['prediction', 'transfer', 'retry']) {
    say(`QUESTION ${k}`, `${m[k].prompt}${m[k].prompt.trim().endsWith('?') ? '' : '   <-- asks nothing on its own'}`);
    say('  checks', m[k].conceptIds.join(', '));
    say('  hint', `${m[k].hint}${isStockHint(m[k].hint) ? '   <-- template: write hints.' + k : ''}`);
    for (const o of m[k].options)
      say(`  ${o.correct ? 'RIGHT' : 'wrong'} ${o.id}`, `${o.label} => ${o.feedback} [picture now: ${o.repairStateId}]${isStockFeedback(o.feedback) ? '   <-- template, do not reuse' : ''}`);
  }
  console.log(out.join('\n'));
}

import type { LessonGuide } from '../course/guide.ts';
import { quotes, reveals, tellTale } from '../course/guide.ts';
import type { TeachingModel } from '../course/types.ts';
import { drawings } from './draw/index.ts';
import { at as atTime, film, loose } from './motion.ts';
import type { Box } from './pen.ts';
import { washes } from './pen.ts';
import { HEIGHT, WIDTH, along, holders, layOut, lineLabel, mapPicture, pagePicture, placing, storyPictures } from './scene.ts';
import type { Laid } from './scene.ts';
import type { Beat, BoardLesson, Item, MemoryMap, Picture } from './types.ts';
import { isQuestion } from './types.ts';

/** Everything a program can find wrong with a lesson on the board. `errors` stop it; `look` is for whoever reviews the pictures. */
export type Findings = { errors: string[]; look: string[] };
const lineKeys = new Set(['from', 'to', 'via', 'look', 'arrow', 'curve', 'wash', 'w', ...placing]);
const beatKeys = new Set(['in', 'by', 'out', 'go', 'from', 'via', 'along', 'back', 'to', 'now', 'props', 'shake', 'pulse', 'wait', 'all', 'ms']);
const marks = new Set(['yes', 'no', 'ask', 'strike', 'bump', 'bar', 'warn', 'number', 'sparkle', 'zap']);
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const area = (b: Box) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const shared = (a: Box, b: Box): Box => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const shrink = (b: Box, n: number): Box => [b[0] + n, b[1] + n, b[2] - n, b[3] - n];
const british = /\b(?:colour|behaviour|favour|centre|organis|authoris|recognis|analys(?:e|ing)\b|licence\b|programme\b|cheque|catalogue|labelled|cancelled|travelling|fulfil\b)/i;
const shorthand = /controlling (?:relation|condition|fact)|focal relation|canonical|case evidence|bounded action|the learner|this lesson|the picture|as shown|see (?:above|below)/i;

function wording(where: string, text: string, max: number, f: Findings, min = 0) {
  const n = words(text || '');
  if (!text || n < min) f.errors.push(`${where} has ${n} words; it needs at least ${Math.max(1, min)}.`);
  if (n > max) f.errors.push(`${where} has ${n} words; use at most ${max}.`);
  if (/—|\s–|–\s/.test(text)) f.errors.push(`${where} has a dash. Use a full stop, a comma or a colon.`);
  if (british.test(text)) f.errors.push(`${where} is not in US spelling: ${text.match(british)![0]}.`);
  if (shorthand.test(text)) f.errors.push(`${where} talks about the lesson or uses course shorthand: ${text.match(shorthand)![0]}.`);
  if (((text || '').match(/\*/g) || []).length % 2) f.errors.push(`${where} has an odd number of *.`);
  for (const s of (text || '').split(/(?<=[.?!])\s+/)) if (words(s) > 24) f.look.push(`${where} has a sentence of ${words(s)} words: "${s.slice(0, 50)}…"`);
}
function checkItems(where: string, items: Item[], f: Findings) {
  const seen = new Set<string>();
  for (const i of items) {
    if (!i.id || seen.has(i.id)) f.errors.push(`${where}: the id ${i.id} is missing or used twice.`);
    seen.add(i.id);
    if (i.draw === 'line') { for (const k of Object.keys(i)) if (!lineKeys.has(k)) f.errors.push(`${where}: line ${i.id} does not know "${k}".`); continue; }
    const d = drawings[i.draw];
    if (!d) { f.errors.push(`${where}: ${i.id} uses the drawing "${i.draw}", which does not exist.`); continue; }
    if (!i.at && !i.on) f.errors.push(`${where}: ${i.id} has no place.`);
    for (const [k, v] of Object.entries(i)) {
      if (placing.has(k)) continue;
      if (k === 'wash') { if (!(washes as readonly string[]).includes(String(v))) f.errors.push(`${where}: ${i.id} has the wash ${JSON.stringify(v)}. Use ${washes.join(', ')}.`); continue; }
      const known = d.props?.[k];
      if (!known) { f.errors.push(`${where}: ${i.id} (${i.draw}) does not know "${k}". It knows ${Object.keys(d.props || {}).join(', ') || 'no props'}.`); continue; }
      const choices = /^(?:[^:]*: )?((?:[\w-]+, )+(?:or )?[\w-]+|[\w-]+ or [\w-]+)$/.exec(known.replace(/ or empty$/, ', empty'))?.[1]?.split(/, (?:or )?| or /);
      if (choices && typeof v === 'string' && k !== 'who' && !choices.includes(v)) f.errors.push(`${where}: ${i.id} has ${k} ${JSON.stringify(v)}. Use ${choices.join(', ')}.`);
    }
    if (i.draw === 'person' || i.draw === 'face') { const cast = drawings.person.props!.who.split(': ')[1].split(', '); if (!i.unknown && !cast.includes(String(i.who))) f.errors.push(`${where}: ${i.id} is ${JSON.stringify(i.who)}, who is not in the cast.`); }
    if ((i.size ?? 1) < 0.5 && !marks.has(i.draw)) f.look.push(`${where}: ${i.id} is drawn at size ${i.size}, which is hard to see.`);
  }
}
/** Boxes that hide, cut or cross each other. */
function checkPlaces(where: string, items: Item[], laid: Laid, f: Findings) {
  const own = items.filter((i) => !i.temp), things = own.filter((i) => i.draw !== 'line').map((i) => laid.at.get(i.id)!);
  const out = (b: Box, m = 4) => b[0] < m || b[1] < m || b[2] > WIDTH - m || b[3] > HEIGHT - m;
  const roots = (i: Item): string[] => { const up = i.on ? items.find((x) => x.id === i.on) : undefined; return [i.id, ...(up ? roots(up) : [])]; };
  const near = (b: Box) => b.map((n) => Math.round(n)).join(' ');
  for (const p of things) {
    if (out(p.box)) f.errors.push(`${where}: ${p.item.id} reaches over the edge of the board (${near(p.box)}).`);
    if (p.label && out(p.label.box)) f.errors.push(`${where}: the label of ${p.item.id} is cut off (${near(p.label.box)}).`);
  }
  for (let i = 0; i < things.length; i++)
    for (let j = i + 1; j < things.length; j++) {
      const a = things[i], b = things[j], related = roots(a.item).some((r) => roots(b.item).includes(r));
      const small = Math.min(area(a.box), area(b.box)), hit = area(shared(shrink(a.box, 5), shrink(b.box, 5))) / small;
      const free = related || marks.has(a.item.draw) || marks.has(b.item.draw) || holders.has(a.item.draw) || (holders.has(b.item.draw) && b.item.draw !== 'timeline');
      if (hit > 0.07 && !free) f.errors.push(`${where}: ${a.item.id} and ${b.item.id} lie on each other (${Math.round(hit * 100)}%). Move one, or say that it belongs there with "on".`);
      if (hit > 0.55 && marks.has(b.item.draw) && b.item.draw !== 'strike' && b.item.draw !== 'bar' && !related) f.look.push(`${where}: the mark ${b.item.id} lies in the middle of ${a.item.id}.`);
      if (a.label && b.label && area(shared(a.label.box, b.label.box)) > 12) f.errors.push(`${where}: the labels of ${a.item.id} and ${b.item.id} touch.`);
      for (const [p, q] of [[a, b], [b, a]]) if (p.label && !(holders.has(q.item.draw) && q.item.draw !== 'desk') && area(shared(p.label.box, shrink(q.box, 3))) > 40) f.errors.push(`${where}: ${q.item.id} lies on the label of ${p.item.id}.`);
    }
  for (const l of own.filter((i) => i.draw === 'line')) {
    const r = laid.routes.get(l.id)!, ends = [l.from, l.to].map((e) => (typeof e === 'string' ? e.split('.')[0] : ''));
    const length = r.points.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - r.points[i][0], p[1] - r.points[i][1]), 0);
    if (length < 26) f.errors.push(`${where}: the line ${l.id} is only ${Math.round(length)} long. Move its ends apart or leave it out.`);
    for (const p of r.points) if (p[0] < 2 || p[1] < 2 || p[0] > WIDTH - 2 || p[1] > HEIGHT - 2) f.errors.push(`${where}: the line ${l.id} leaves the board.`);
    for (const p of things) {
      if (ends.includes(p.item.id) || holders.has(p.item.draw) || marks.has(p.item.draw) || p.item.on || l.faint || p.item.draw === 'packet' || p.item.draw === 'text') continue;
      const inside = (b: Box) => Array.from({ length: 61 }, (_, n) => along(r.points, n / 60)).filter(([x, y]) => x > b[0] && x < b[2] && y > b[1] && y < b[3]).length;
      if (inside(shrink(p.box, 6)) > 1 && ends.some(Boolean)) f.look.push(`${where}: the line ${l.id} runs behind ${p.item.id}.`);
      if (p.label && inside(shrink(p.label.box, 2)) > 0) f.errors.push(`${where}: the line ${l.id} runs through the label of ${p.item.id}.`);
    }
    for (const p of things) if (ends.includes(p.item.id) && p.label) { const b = shrink(p.label.box, 3); if (Array.from({ length: 41 }, (_, n) => along(r.points, n / 40)).some(([x, y]) => x > b[0] && x < b[2] && y > b[1] && y < b[3])) f.errors.push(`${where}: the line ${l.id} runs through the label of ${p.item.id}. Give it a side, such as "${p.item.id}.left".`); }
    if (l.label) { const b = lineLabel(l, r).box; if (out(b, 0)) f.errors.push(`${where}: the label of line ${l.id} is cut off.`); for (const p of things) if (!holders.has(p.item.draw) && (area(shared(b, shrink(p.box, 4))) > 30 || (p.label && area(shared(b, p.label.box)) > 30))) f.errors.push(`${where}: the label of line ${l.id} lies on ${p.item.id}.`); }
  }
  const main = own.filter((i) => !i.faint && i.draw !== 'line' && !marks.has(i.draw) && !i.on && !holders.has(i.draw));
  return main.length;
}

/** The memory map: everything on one page, short enough for a few minutes. */
function checkPage(lesson: BoardLesson, page: MemoryMap, guide: LessonGuide, f: Findings) {
  const { ideas, mix, also = [] } = page, things = new Map(pagePicture(lesson).items.map((i) => [i.id, i]));
  if (ideas.length < 5 || ideas.length > 9) f.errors.push(`The memory map has ${ideas.length} key ideas; use 5 to 9.`);
  const all = ideas.reduce((n, i) => n + words(i.x), 0);
  if (all > 270) f.errors.push(`The key ideas have ${all} words together; use at most 270.`);
  ideas.forEach((idea, n) => {
    const where = `page idea ${n + 1}`;
    wording(`${where} t`, idea.t, 6, f, 1); wording(`${where} x`, idea.x, 42, f, 8);
    for (const id of idea.sign || []) if (!things.has(id)) f.errors.push(`${where}: "${id}" in "sign" is not in the picture of the whole map.`);
    [idea.on].flat().forEach((id, k) => { const i = things.get(id); if (!i || (!k && i.draw === 'line') || i.temp) f.errors.push(`${where}: "${id}" is ${i?.draw === 'line' ? 'a line. Name a thing first' : 'not in the picture of the whole map'}.`); });
  });
  if (new Set(ideas.map((i) => [i.on].flat()[0])).size !== ideas.length) f.errors.push('Two key ideas of the memory map carry their number on the same thing.');
  if (mix.length < 1 || mix.length > 3) f.errors.push(`The memory map has ${mix.length} pairs that are easy to mix up; use 1 to 3.`);
  mix.forEach((m, n) => { wording(`page mix ${n + 1} t`, m.t, 9, f, 2); wording(`page mix ${n + 1} x`, m.x, 34, f, 6); });
  if (also.length > 6) f.errors.push(`The memory map has ${also.length} further terms; use at most 6.`);
  also.forEach((m, n) => { wording(`page also ${n + 1} t`, m.t, 5, f, 1); if (/[?:.]$/.test(m.t)) f.errors.push(`page also ${n + 1} t is a term, without a mark at its end.`); wording(`page also ${n + 1} x`, m.x, 18, f, 4); });
  const terms = new Set(guide.terms.map((t) => t.concept)), taught = new Set(ideas.flatMap((i) => i.terms || []));
  for (const t of guide.terms) if (!taught.has(t.concept)) f.errors.push(`No key idea of the memory map explains the term ${t.name} (${t.concept}).`);
  for (const t of taught) if (!terms.has(t)) f.errors.push(`page: "${t}" is not a term of the guide.`);
  // Whoever reads only this page must meet every term that the steps teach.
  const flat = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' '), read = flat([lesson.idea, lesson.map.steps[0].x, ...ideas.flatMap((i) => [i.t, i.x]), ...[...mix, ...also].flatMap((m) => [m.t, m.x])].join(' '));
  for (const s of lesson.map.steps) for (const [, term] of s.x.matchAll(/\*([^*]+)\*/g)) if (!read.includes(flat(term).trim())) f.errors.push(`The memory map does not mention "${term}", which the step ${s.id} teaches.`);
}
function checkMotion(where: string, p: Picture, before: Item[] | null, f: Findings, least: number, most: number) {
  const scan = (beats: Beat[] = []) => beats.forEach((b) => { for (const k of Object.keys(b)) if (!beatKeys.has(k)) f.errors.push(`${where}: a beat does not know "${k}".`); scan(b.all); });
  scan(p.play);
  let reel;
  try { reel = film(p, before); } catch (e) { f.errors.push(`${where}: ${(e as Error).message}`); return; }
  for (const b of loose(reel)) f.errors.push(`${where}: ${b}.`);
  if (reel.ms > most) f.errors.push(`${where}: the motion takes ${(reel.ms / 1000).toFixed(1)} s; keep it under ${most / 1000} s.`);
  if (!p.play?.length && least) f.errors.push(`${where}: nothing moves. Show how it happens.`);
  // Something that travels must not stop outside the board.
  for (const m of reel.marks) { const now = atTime(reel, m.t).get(m.id)!, q = reel.laid.at.get(m.id); if (q && now.o > 0.1) { const x = (q.box[0] + q.box[2]) / 2 + now.dx, y = (q.box[1] + q.box[3]) / 2 + now.dy; if (x < 0 || y < 0 || x > WIDTH || y > HEIGHT) f.errors.push(`${where}: ${m.id} is outside the board on its way.`); } }
  // Where something stops on its way, it must not cover the words of something else.
  const seen = new Set<string>();
  for (const m of reel.marks.filter((x) => x.what === 'arrived')) {
    const now = atTime(reel, m.t), me = now.get(m.id)!, q = reel.laid.at.get(m.id);
    if (!q) continue;
    const b: Box = [q.box[0] + me.dx, q.box[1] + me.dy, q.box[2] + me.dx, q.box[3] + me.dy];
    for (const [id, o] of reel.laid.at) {
      const n = now.get(id)!, l = o.label?.box, key = `${m.id} ${id}`;
      if (id === m.id || !l || n.o < 0.5 || n.say < 0.5 || o.item.faint || holders.has(o.item.draw) || seen.has(key)) continue;
      if (area(shared(shrink(b, 3), l)) > 60) { seen.add(key); f.look.push(`${where}: on its way, ${m.id} stops on the label of ${id}.`); }
    }
  }
}

export function checkLesson(lesson: BoardLesson, guide: LessonGuide, model: TeachingModel): Findings {
  const f: Findings = { errors: [], look: [] };
  try { check(lesson, guide, model, f); } catch (e) { f.errors.push(`The lesson cannot be read any further: ${(e as Error).message}`); }
  return { errors: [...new Set(f.errors)], look: [...new Set(f.look)] };
}
function check(lesson: BoardLesson, guide: LessonGuide, model: TeachingModel, f: Findings) {
  if (lesson.id !== guide.id) f.errors.push(`id must be ${guide.id}.`);
  wording('name', lesson.name, 7, f, 1);
  wording('idea', lesson.idea, lesson.page ? 36 : 55, f, 20);
  wording('why', lesson.why, 45, f, 10);

  const { map, story, page } = lesson;
  if (page) checkPage(lesson, page, guide, f);
  /* The map, step by step */
  if (!map.alt || words(map.alt) < 8) f.errors.push('map.alt must say what the whole map shows.');
  if (map.steps[0]?.id !== 'all') f.errors.push('The first map step must be "all", the whole map.');
  // With a memory map, the steps after the first are the key ideas one by one, and those are kept short.
  const [few, many] = page ? [4, 6] : [5, 8];
  if (map.steps.length < few || map.steps.length > many) f.errors.push(`The map has ${map.steps.length} steps; use ${few} to ${many}${page ? ', the whole map included' : ''}.`);
  const parts = map.items.filter((i) => i.label && i.draw !== 'line');
  if (parts.length < 3 || parts.length > 8) f.errors.push(`The map names ${parts.length} parts; use 3 to 8.`);
  for (const p of parts) { if (!p.note && !holders.has(p.draw)) f.errors.push(`map: ${p.id} needs a note of 2 to 6 words, so that the whole map works as a refresher.`); if (p.note && words(p.note) > 7) f.errors.push(`map: the note of ${p.id} is too long.`); }
  const taught = new Set(map.steps.flatMap((s) => s.terms || [])), terms = new Set(guide.terms.map((t) => t.concept));
  if (!page) for (const t of guide.terms) if (!taught.has(t.concept)) f.errors.push(`No map step teaches the term ${t.name} (${t.concept}). Name it in "terms" of the step that explains it.`);
  for (const t of taught) if (!terms.has(t)) f.errors.push(`map: "${t}" is not a term of the guide. Terms are ${[...terms].join(', ')}.`);
  if (new Set(map.steps.map((s) => s.id)).size !== map.steps.length) f.errors.push('Two map steps have the same id.');
  let before: Item[] | null = null;
  map.steps.forEach((s, n) => {
    const where = `map ${s.id}`;
    wording(`${where} t`, s.t, 9, f, 2); wording(`${where} x`, s.x, page && n ? 40 : 52, f, 10);
    for (const t of s.terms || []) if (!s.x.includes('*')) f.errors.push(`${where} teaches ${t} but marks no *term* in its text.`);
    for (const id of [...(s.focus || []), ...Object.keys(s.change || {}), ...(s.hide || [])]) if (!map.items.some((i) => i.id === id)) f.errors.push(`${where}: "${id}" is not on the map.`);
    if (!n && s.alt) f.errors.push('map all: what the whole map shows stands in map.alt, not in the step.');
    if (n && !s.focus?.length) f.errors.push(`${where} needs a focus: the parts its text speaks of.`);
    if (n && !s.alt) f.errors.push(`${where} needs an alt of its own. Without it, the text for the whole map is read out again.`);
    if (!n && words(s.x) > 36) f.errors.push(`${where} x has ${words(s.x)} words; use at most 36, because the idea stands above it.`);
    const p = page && !n ? pagePicture(lesson) : mapPicture(map, s);
    checkItems(where, p.items, f);
    const main = checkPlaces(where, p.items, layOut(p.items), f);
    if (n && main > 6) f.look.push(`${where}: ${main} things are in focus at once.`);
    checkMotion(where, p, before, f, n ? 1 : 0, n ? 7000 : 4500);
    before = p.items;
  });
  if (!map.steps.slice(1).some((s) => s.play?.some((b) => b.go || b.now || b.all?.some((x) => x.go || x.now)))) f.errors.push('On the map nothing travels and nothing changes. At least two steps must show how it works, not only point at parts.');

  /* The story */
  const asks = story.filter(isQuestion);
  if (asks.map((s) => s.ask).join() !== 'prediction,transfer') f.errors.push('The story must ask "prediction" first and "transfer" later, each once.');
  if (story.length < 10 || story.length > 14) f.errors.push(`The story has ${story.length} steps; use 10 to 14, questions included.`);
  if (story[0] && isQuestion(story[0])) f.errors.push('The story cannot start with a question.');
  const i1 = story.findIndex((s) => isQuestion(s) && s.ask === 'prediction'), i2 = story.findIndex((s) => isQuestion(s) && s.ask === 'transfer');
  if (i1 < 3) f.errors.push('At least three steps must tell the case before the first question.');
  if (i2 - i1 < 3) f.errors.push('Between the questions, at least one step must explain the first answer and one must tell the new case.');
  const closing = i2 < 0 ? [] : story.slice(i2 + 1);
  if (closing.length < 1 || closing.length > 2) f.errors.push(`${closing.length} steps follow the second question. One must show how the second case ends, two at the very most.`);
  if (new Set(story.map((s) => s.id)).size !== story.length) f.errors.push('Two story steps have the same id.');
  before = null;
  for (const { key, step, answered, picture } of storyPictures(lesson)) {
    const where = `story ${key}`;
    if (!isQuestion(step)) {
      wording(`${where} t`, step.t, 9, f, 2); wording(`${where} x`, step.x, 48, f, 10);
      if (!step.tag?.[0] || !step.tag?.[1]) f.errors.push(`${where} needs a tag: which part of the concept this shows, and what it means.`);
      else { wording(`${where} tag name`, step.tag[0], 7, f); wording(`${where} tag`, step.tag[1], 24, f, 3); }
    } else if (!answered && step.lead) wording(`${where} lead`, step.lead, 30, f, 4);
    if (!picture.alt || words(picture.alt) < 6) f.errors.push(`${where}: alt must say what the picture shows.`);
    checkItems(where, picture.items, f);
    const main = checkPlaces(where, picture.items, layOut(picture.items), f);
    if (main > 6) f.errors.push(`${where}: ${main} separate things. Keep it to one to four, six at the very most.`);
    else if (main > 4) f.look.push(`${where}: ${main} separate things. Is every one needed?`);
    if (!main) f.errors.push(`${where}: nothing stands out in the picture.`);
    checkMotion(where, picture, before, f, 0, 6000);
    before = picture.items;
  }
  if (!story.some((s) => s.play?.some((b) => b.go || b.all?.some((x) => x.go)))) f.errors.push('Nothing travels in the whole story.');
  wording('end.x', lesson.end?.x, 40, f, 8);
  if (lesson.end?.ask?.length !== 3) f.errors.push('end.ask needs three questions to ask in any new case.');
  lesson.end?.ask?.forEach((q, i) => wording(`end.ask ${i + 1}`, q, 22, f, 4));

  /* Nothing is given away before it is asked */
  const ideas = page?.ideas || [];
  const names = guide.terms.map((t) => t.name).join(' ');
  const said = (s: { t?: string; x?: string; tag?: string[]; lead?: string; items?: Item[]; add?: Item[] }) => [s.t, s.x, s.lead, ...(s.tag || []), ...[...(s.items || []), ...(s.add || [])].flatMap((i) => [i.label, i.note, i.text, i.title, ...(Array.isArray(i.rows) ? i.rows.flat() : [])])].filter((x) => typeof x === 'string').join(' ');
  for (const [kind, limit] of [['prediction', i1], ['transfer', i2]] as const) {
    const q = model[kind], tells = tellTale(q.options, `${q.prompt} ${names}`);
    // The memory map is read before both questions.
    const early = [...ideas.map((i, n) => [`page idea ${n + 1}`, `${i.t} ${i.x}`]), ...(page ? [['page mix', [...page.mix, ...(page.also || [])].map((m) => `${m.t} ${m.x}`).join(' ')], ...lesson.end.ask.map((q, n) => [`end.ask ${n + 1}, which stands on the memory map,`, q])] : []), ...map.steps.map((s) => [`map ${s.id}`, said(s)]), ...story.slice(0, limit + 1).map((s) => [`story ${s.id}`, said(s)])];
    for (const [where, text] of early) { const hit = [...reveals(tells, text), ...quotes(q.options, q.prompt, text)]; if (hit.length) f.errors.push(`${where} gives away the answer to the ${kind} question (${hit.join(', ')}).`); }
  }
  // The review comes right after the last page, so the closing step must not say its answer.
  for (const s of [...closing.map((s) => [`story ${s.id}`, said(s)]), ['end', [lesson.end?.x, ...(lesson.end?.ask || [])].join(' ')]]) { const hit = quotes(model.retry.options, model.retry.prompt, s[1]); if (hit.length) f.errors.push(`${s[0]} gives away the answer to the review question (${hit.join(', ')}).`); }
  for (const [text, where] of [[lesson.idea, 'idea'], [lesson.why, 'why']]) for (const kind of ['prediction', 'transfer'] as const) { const q = model[kind], hit = quotes(q.options, q.prompt, text); if (hit.length) f.errors.push(`${where} quotes the answer to the ${kind} question.`); }

}

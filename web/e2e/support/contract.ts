/** What every lesson must show. These functions run inside the page, so they may use nothing outside themselves. */
export type Broken = { rule: string; detail: string };

/** The first screen teaches the idea and states the case before it asks anything. */
export function openingProblems(conceptIds: string[]): Broken[] {
  const found: Broken[] = [];
  const fail = (rule: string, detail: string) => found.push({ rule, detail });
  const opening = document.querySelector('[data-lesson-opening]');
  if (!opening) return [{ rule: 'opening', detail: 'there is no [data-lesson-opening]' }];
  const shown = (element: Element | null): element is HTMLElement =>
    !!element &&
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    element.getBoundingClientRect().height > 0;
  const read = (element: Element | null) =>
    shown(element) ? element.innerText.replace(/\s+/g, ' ').trim() : '';
  const words = (text: string) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}’'.,-]*/gu) || []).length;
  const part = (name: string) => [...opening.querySelectorAll(`[data-opening="${name}"]`)];
  const enough = (name: string, minimum: number) => {
    const text = part(name).map(read).join(' ').trim();
    if (words(text) < minimum) fail(name, `${words(text)} words, needs ${minimum}: "${text}"`);
  };
  /** A named thing and what is said about it, however the card is marked up. */
  const pair = (card: Element) => {
    const name = read(card.querySelector('dt, h2, h3, h4, h5, strong'));
    const said = read(card.querySelector('dd, p'));
    return { name, said };
  };
  enough('idea', 12);
  const cards = part('terms').flatMap((terms) => [...terms.querySelectorAll('[data-concept]')]);
  if (cards.length < 3) fail('terms', `${cards.length} term cards, needs 3`);
  for (const card of cards) {
    const { name, said } = pair(card);
    if (!name || words(said) < 5)
      fail('term meaning', `"${name || card.getAttribute('data-concept')}" says "${said}"`);
  }
  const carded = new Set(cards.map((card) => card.getAttribute('data-concept')));
  for (const id of conceptIds)
    if (!carded.has(id)) fail('tested term', `the question tests "${id}" but no card explains it`);
  enough('situation', 15);
  const facts = part('fact');
  if (facts.length < 2) fail('facts', `${facts.length} facts, needs 2`);
  for (const fact of facts) {
    const { name, said } = pair(fact);
    if (!name || !said) fail('facts', `a fact reads "${name}: ${said}"`);
  }
  enough('task', 3);
  const task = part('task')[0];
  for (const before of [...part('idea'), ...cards, ...part('situation'), ...facts])
    if (task && !(before.compareDocumentPosition(task) & Node.DOCUMENT_POSITION_FOLLOWING)) {
      fail('order', 'the question comes before something the learner needs to answer it');
      break;
    }
  const primary = [...document.querySelectorAll<HTMLButtonElement>('#course-main .course-primary')].filter(shown);
  if (primary.length !== 1)
    fail('primary action', `${primary.length} on screen: ${primary.map(read).join(', ')}`);
  else if (primary[0].disabled || !opening.contains(primary[0]))
    fail('primary action', `"${read(primary[0])}" is disabled or outside the opening`);
  return found;
}

/** The case stays beside the question it belongs to. */
export function recapProblems(opening: { situation: string; facts: string[] }): Broken[] {
  const recap = document.querySelector<HTMLElement>('[data-case-recap]');
  if (!recap?.checkVisibility() || !recap.getBoundingClientRect().height)
    return [{ rule: 'case beside question', detail: 'there is no visible [data-case-recap]' }];
  const flat = (text: string) => text.replace(/\s+/g, ' ').trim();
  const text = flat(recap.innerText);
  const missing = [opening.situation, ...opening.facts].filter((part) => !text.includes(flat(part)));
  const cut = [...recap.querySelectorAll('p')].some((p) => p.scrollHeight > p.clientHeight + 2);
  const found: Broken[] = missing.map((part) => ({
    rule: 'case beside question',
    detail: `missing "${part.slice(0, 80)}"`,
  }));
  if (cut && ![...recap.querySelectorAll('button')].some((button) => button.checkVisibility()))
    found.push({ rule: 'case beside question', detail: 'the situation is cut off with no way to read on' });
  return found;
}

/** Parts of the lesson that reach past the right edge, unless the learner can scroll to them. */
export function overflowing(): string[] {
  const width = document.documentElement.clientWidth;
  const wide = [...document.querySelectorAll<HTMLElement>('#course-main *:not(svg *)')].filter(
    (element) => {
      const box = element.getBoundingClientRect();
      if (box.right <= width + 1 || box.width < 2 || !element.checkVisibility()) return false;
      for (let parent = element.parentElement; parent; parent = parent.parentElement)
        if (/auto|scroll/.test(getComputedStyle(parent).overflowX)) return false;
      return true;
    },
  );
  // Message charts and tables must fit; nobody should have to find a hidden column.
  const cut = [
    ...document.querySelectorAll<HTMLElement>('.sequence-scroll, .reasoning-matrix-scroll'),
  ].filter((part) => part.checkVisibility() && part.scrollWidth > part.clientWidth + 1);
  wide.push(...cut);
  const names = wide.slice(0, 3).map((element) => {
    const by = Math.round(
      Math.max(
        element.getBoundingClientRect().right - width,
        element.scrollWidth - element.clientWidth,
      ),
    );
    return `<${element.localName} class="${element.getAttribute('class') || ''}"> by ${by}px`;
  });
  const page = document.documentElement.scrollWidth - width;
  return names.length || page <= 1 ? names : [`the page scrolls sideways by ${page}px`];
}

/** What the open page of the whiteboard shows, and what is wrong with it. */
export function boardPage(): { id: string; text: string; broken: Broken[] } {
  const broken: Broken[] = [];
  const area = document.querySelector<HTMLElement>('.board');
  if (!area) return { id: '', text: '', broken: [{ rule: 'whiteboard', detail: 'there is no .board' }] };
  const id = area.dataset.page || '';
  const fail = (rule: string, detail: string) => broken.push({ rule, detail: `${id}: ${detail}` });
  const picture = area.querySelector('.board-frame .board-picture');
  if (picture) {
    if (!picture.querySelector('.b-item path')) fail('picture', 'nothing is drawn');
    if ((picture.getAttribute('aria-label') || '').split(/\s+/).length < 6)
      fail('picture', 'nothing says in words what it shows');
    const view = picture.getBoundingClientRect();
    for (const text of picture.querySelectorAll('text')) {
      const box = text.getBoundingClientRect();
      if (!box.width) continue;
      // The box of a line of text has air above and below the letters.
      const air = (box.height / (text.childElementCount || 1)) * 0.25;
      const cut = Math.max(
        view.left - box.left,
        box.right - view.right,
        view.top - box.top - air,
        box.bottom - air - view.bottom,
      );
      if (cut > 1) fail('words cut off', `“${text.textContent}” by ${Math.round(cut)}px`);
    }
  } else if (!area.querySelector('.board-end')) fail('picture', 'there is none');
  const shown = [...document.querySelectorAll<HTMLElement>('#course-main :is(h1, h2, h3, h4)')].filter((part) =>
    part.checkVisibility(),
  );
  const levels = shown.map((heading) => Number(heading.localName[1]));
  if (levels.some((level, i) => i && level > levels[i - 1] + 1)) fail('headings', `skip a level: ${levels.join(' ')}`);
  for (const button of area.querySelectorAll('button'))
    if (!(button.getAttribute('aria-label') || button.innerText).trim()) fail('button without a name', button.className);
  // The memory map is one page. Its key ideas are numbered in the picture and in the list.
  const ideas = area.querySelectorAll('.memory-ideas > li');
  if (ideas.length) {
    if (area.querySelectorAll('.memory-sign .board-glimpse path').length < ideas.length) fail('key ideas', 'one has no small drawing');
    for (const [i, idea] of ideas.entries()) {
      const box = idea.getBoundingClientRect(),
        after = ideas[i + 1]?.getBoundingClientRect();
      if (after && after.top > box.top && after.top < box.bottom - 1) fail('key ideas', `idea ${i + 1} lies on the next one`);
    }
  } else if (area.querySelectorAll('.board-dots [aria-current="step"]').length !== 1)
    fail('dots', 'do not say which page is open');
  if (/\*/.test(area.innerText)) fail('placeholder text', 'a star is left in the text');
  return { id, text: area.innerText, broken };
}

/** Step through the worked case, and its variations if asked, and read each screen. */
export async function walkSteps(variations: boolean): Promise<{ screen: string; text: string }[]> {
  const main = document.querySelector<HTMLElement>('#course-main')!;
  const screens: { screen: string; text: string }[] = [];
  // React finishes a click's updates before the next task.
  const settled = () => new Promise((resolve) => setTimeout(resolve));
  const read = (screen: string) => screens.push({ screen, text: main.innerText });
  const steps = () => [...document.querySelectorAll<HTMLButtonElement>('.filmstrip button')];
  const walk = async (name: string) => {
    const count = steps().length;
    if (!count) throw new Error(`the explanation shows no steps (${name})`);
    for (let i = 0; i < count; i++) {
      steps()[i].click();
      await settled();
      if (steps()[i]?.getAttribute('aria-current') !== 'step')
        throw new Error(`step ${i + 1} did not open (${name})`);
      read(`${name}, step ${i + 1}`);
    }
  };
  await walk('worked case');
  const complete = document.querySelector<HTMLButtonElement>('.lesson-extras > .text-button');
  if (!complete) throw new Error('the complete explanation cannot be opened');
  complete.click();
  // Folded notes are one tap away, so they count as shown.
  const folded = [...document.querySelectorAll<HTMLDetailsElement>('.worked-learning details:not([open])')];
  folded.forEach((details) => (details.open = true));
  await settled();
  read('complete explanation');
  folded.forEach((details) => (details.open = false));
  complete.click();
  await settled();
  if (!variations) return screens;
  const cases = () => [...document.querySelectorAll<HTMLButtonElement>('.variant-switch button')];
  for (let i = 1; i < cases().length; i++) {
    const name = cases()[i].innerText;
    cases()[i].click();
    await settled();
    await walk(name);
  }
  return screens;
}

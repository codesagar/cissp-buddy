'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LearnerState } from '../../lib/course/learner-state.ts';
import { pagePicture } from '../../lib/board/scene.ts';
import type { BoardLesson, MemoryMap as Page } from '../../lib/board/types.ts';
import { useMedia } from '../use-media.ts';
import { BoardGlimpse, BoardPicture, quietCorner } from './board-picture.tsx';
import { inSight, keyMove } from './pages.ts';
import { Mark, Marked } from './parts.tsx';
import type { Read } from './progress.ts';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

type MemoryMapProps = {
  lesson: BoardLesson;
  page: Page;
  preferences: Pick<LearnerState['preferences'], 'reducedMotion'>;
  /** They have been in the story already. */
  started: boolean;
  /** The question of the review has been answered. */
  reviewed: boolean;
  /** The lesson after this one, for somebody who goes from page to page. */
  next?: { href: string; number?: string; title: string };
  chooseAnother?: boolean;
  /** The extra practice questions of this lesson, if it has any. */
  practice?: { href: string; count: number };
  onOpen: (view: 'ideas' | 'story' | 'review') => void;
  onRead: (reading: 'map', read: Read) => void;
};
const drawn = (lesson: BoardLesson, page: Page) => {
  const picture = pagePicture(lesson);
  return {
    picture,
    corner: quietCorner(picture),
    ideas: page.ideas.map((idea) => ({ ...idea, ids: [idea.on].flat() })),
  };
};
/** A lesson on one page, to be read in a few minutes: the whole map, every key idea in words, and what is easily mixed up. */
export function MemoryMap(props: MemoryMapProps) {
  const { lesson, page } = props,
    parts = useMemo(() => drawn(lesson, page), [lesson, page]);
  return <WholePage {...props} {...parts} />;
}
function WholePage({
  lesson,
  page,
  picture,
  corner,
  ideas,
  preferences,
  started,
  reviewed,
  next,
  chooseAnother,
  practice,
  onOpen,
  onRead,
}: MemoryMapProps & ReturnType<typeof drawn>) {
  const root = useRef<HTMLElement>(null),
    end = useRef<HTMLElement>(null),
    system = useMedia('(prefers-reduced-motion: reduce)'),
    reduced = preferences.reducedMotion || system;
  const [again, setAgain] = useState(0),
    [at, setAt] = useState<number | null>(null);
  // Everything that belongs to the idea: its things, what lies on them, and what they lie on.
  const lit = useMemo(() => {
    if (at === null) return undefined;
    const own = new Set(ideas[at].ids);
    return picture.items.filter((item) => own.has(item.id) || (item.on && own.has(item.on))).map((item) => item.id);
  }, [at, ideas, picture]);
  const pointed = (target: EventTarget | null) => {
    const id = (target as Element | null)?.closest('.b-item')?.getAttribute('data-id');
    const found = ideas.findIndex((idea) => idea.ids.includes(id || ''));
    setAt(found < 0 ? null : found);
  };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      const area = root.current?.getBoundingClientRect(),
        // This page is longer than the screen, so Space and Enter stay with the page.
        move = area && inSight(area, window.innerHeight) && !/^( |Enter)$/.test(event.key) ? keyMove(event) : null;
      if (move === 'next') onOpen('ideas');
      else if (move === 'again') setAgain((n) => n + 1);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  });
  // The page is read once somebody has come to its end, or has pressed what stands there.
  const leave = (view: 'ideas' | 'story' | 'review') => {
    onRead('map', { all: true });
    onOpen(view);
  };
  useEffect(() => {
    onRead('map', {});
    if (!end.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((seen) => seen.some((one) => one.isIntersecting) && onRead('map', { all: true }));
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [onRead]);
  const screens = lesson.map.steps.length - 1;
  return (
    <section className="board memory" aria-label="Memory map" data-page="map" ref={root}>
      <div className="memory-grid">
        <header className="memory-top">
          <h2>{lesson.name}</h2>
          <p className="board-idea">
            <Marked text={lesson.idea} />
          </p>
        </header>
        <div className="memory-view">
          <div className="memory-picture">
            {/* Pointing only makes the matching words stand out. Everything it shows stands in the list as well. */}
            <div className="board-frame" onPointerOver={(e) => e.pointerType === 'mouse' && pointed(e.target)} onPointerLeave={() => setAt(null)}>
              <BoardPicture picture={picture} reduced={reduced} close={false} again={again} lit={lit} />
            </div>
            {!!picture.play?.length && !reduced && (
              <button
                type="button"
                className="memory-again"
                data-corner={corner}
                title="Play the motion again (R)"
                aria-label="Play the motion again"
                onClick={() => setAgain((n) => n + 1)}
              >
                <Mark name="again" size={18} />
              </button>
            )}
          </div>
          <p className="memory-walk">
            <Marked text={lesson.map.steps[0].x} />
          </p>
        </div>
        <ol className="memory-ideas" aria-label="Key ideas">
          {ideas.map((idea, i) => (
            <li
              key={idea.t}
              className={at === i ? 'is-lit' : undefined}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setAt(i)}
              onPointerLeave={() => setAt(null)}
            >
              <span className="memory-sign">
                <BoardGlimpse picture={picture} ids={idea.sign || idea.ids} />
                <b aria-hidden="true">{i + 1}</b>
              </span>
              <div>
                <h3>{idea.t}</h3>
                <p>
                  <Marked text={idea.x} />
                </p>
              </div>
            </li>
          ))}
        </ol>
        {page.mix.length > 0 && (
          <div className="memory-mix">
            <h3>Easy to mix up</h3>
            <dl>
              {page.mix.map(({ t, x }) => (
                <div key={t}>
                  <dt>{t}</dt>
                  <dd>
                    <Marked text={x} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {!!page.also?.length && (
          <div className="memory-also">
            <h3>Also part of this lesson</h3>
            <dl>
              {page.also.map(({ t, x }) => (
                <div key={t}>
                  <dt>{t}</dt>
                  <dd>
                    <Marked text={x} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        <div className="memory-keep">
          <h3>In any case, ask</h3>
          <ol>
            {lesson.end.ask.map((text) => (
              <li key={text}>
                <Marked text={text} />
              </li>
            ))}
          </ol>
        </div>
      </div>
      <nav className="memory-more" aria-label="Go on" ref={end}>
        <button type="button" title="Key ideas (right arrow key)" onClick={() => leave('ideas')}>
          <span>
            Key ideas
            <small>{count(screens, 'short screen')}</small>
          </span>
          <Mark name="next" />
        </button>
        <button type="button" onClick={() => leave('story')}>
          <span>
            {started ? 'Go on with the story' : 'Story'}
            <small>One case, two questions</small>
          </span>
          <Mark name="next" />
        </button>
        <button type="button" className={reviewed ? undefined : 'course-primary'} onClick={() => leave('review')}>
          <span>
            Review
            <small>{reviewed ? 'Done, and open for another try' : 'One new case to answer'}</small>
          </span>
          <Mark name="next" />
        </button>
        {next && (
          <a href={next.href} onClick={() => onRead('map', { all: true })}>
            <span>
              Next memory map
              <small>
                {next.number} {next.title}
              </small>
            </span>
            <Mark name="next" />
          </a>
        )}
        {chooseAnother && (
          <a href="#/curriculum" onClick={() => onRead('map', { all: true })}>
            <span>Choose another lesson</span>
            <Mark name="next" />
          </a>
        )}
      </nav>
      {practice && (
        <p className="memory-practice">
          <a href={practice.href}>{count(practice.count, 'extra practice question')} for this lesson</a>
        </p>
      )}
    </section>
  );
}

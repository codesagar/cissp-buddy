'use client';
import { conceptName } from '../lib/course/concept-name';
import { splitPrompt } from '../lib/course/questions';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Home,
  Menu,
  Network,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  CourseManifest,
  ConnectionDetail,
  ConnectionIndex,
  CourseConcept,
  CourseUnit,
  TeachingCheck,
  TeachingModel,
  UnitSummary,
} from '@/lib/course/types';
import {
  dueUnits,
  emptyDraft,
  emptyLearnerState,
  newPosition,
  closeUp,
  effectiveTeaching,
  markViewedOutcomes,
  lessonFinished,
  pictureIsSafe,
  recordCourseAnswer,
  recommendRoundTwoUnit,
  repairPosition,
  rewrittenSince,
  stages,
  validateLearnerState,
} from '@/lib/course/learner-state';
import { roundTwoLessonIds } from '@/lib/course/round-two-order';
import type {
  AnswerDraft,
  LearnerState,
  Stage,
  UnitPosition,
} from '@/lib/course/learner-state';
import { CourseFigure } from './course-figure';
import { cardStatus, VisualStage } from './visual-stage';
import { LearnerAccountPanel } from '@/lib/learner/account';
import { courseCarryOver } from '@/lib/learner/carry-over';
import { useLearningDataset } from '@/lib/learner/hooks';
import { CourseLab, hasLab } from './course-labs';
import {
  appUrl,
  loadManifest,
  loadUnit,
  loadConnection,
  loadConnectionsIndex,
} from '@/lib/course/static-loader';
import { Clamped } from './clamped';
import { CaseRecap, IdeaPicture, LessonOpening } from './lesson-opening';
import type { Opening } from './lesson-opening';
import { conceptMeaning, fallbackOpening, plainLimits, tellsChangedCase, withGuide } from '@/lib/course/guide';
import type { LessonGuide } from '@/lib/course/guide';
import { loadGuide } from '@/lib/course/guide-loader';
import { loadBoard } from '@/lib/board/load';
import type { BoardLesson as Board } from '@/lib/board/types';
import { BoardLesson, LessonTabs, MapLink } from './board/board-lesson';
import type { BoardView } from './board/board-lesson';
import { settledQuestions, storyPages, storyPart, tooEarly } from './board/pages';
import { answerQuestion, draftAnswer, markRead, rememberPlace, showAnswer } from './board/progress';
import type { Read, Reading } from './board/progress';
import { docked, handheld, phone, useMedia } from './use-media';
import { revealPart, revealStep } from '../lib/course/reveal';
import { deviceTheme, ThemeToggle, useTheme } from './theme-toggle';
import './theme.css';
import './course.css';
import { CoursePractice } from './course-practice';
import { CourseToday } from './course-today';
import { CourseLearningEvidence } from './course-learning-evidence';
import './course-learning-evidence.css';
import './visual.css';
import './board/board.css';
import './bank/bank.css';
import { LessonPractice, PracticeQuestions } from './bank/question-bank';
import { usePracticeOf } from './bank/use-bank';
import { StepGlyph, UnitGlyph } from './diagram-glyph';
import { CourseMap, StationLegend, StatusIcon } from './course-map';
import { ConceptLens } from './concept-lens';
import { ConceptFinder } from './concept-finder';
import { searchText } from '@/lib/course/search';
import { connectionCases } from '@/lib/course/connection-cases';
import { statusLabels, unitStatuses } from '@/lib/course/unit-status';
import type { UnitStatus } from '@/lib/course/unit-status';

type Setter = Dispatch<SetStateAction<LearnerState>>;
type Lesson = { unit: CourseUnit; guide: LessonGuide | null; board: Board | null };
const lessonCache = new Map<string, Lesson>();
const stageNames = {
  understand: 'Understand',
  predict: 'Predict',
  transfer: 'Transfer',
  review: 'Review',
};
const unitLink = (id: string, stage?: Stage) =>
  `#/unit/${id}${stage ? `/${stage}` : ''}`;
/** Stands where a link to a concept has the concept: the ideas of a lesson one by one. No concept has this ID. */
const KEY_IDEAS = 'key-ideas';
const pretty = (id: string) => id.replaceAll('-', ' ');
function navigate(path: string) {
  window.location.hash = path;
}
function readRoute() {
  return window.location.hash.replace(/^#\/?/, '') || 'today';
}
/** The story of a lesson crosses from one stage into the next: a new address, but the same page. */
let renamed = '';
function rename(link: string) {
  window.history.replaceState(window.history.state, '', link);
  renamed = readRoute();
  window.dispatchEvent(new Event('hashchange'));
}
function wasRenamed(route: string) {
  const quiet = route === renamed;
  renamed = '';
  return quiet;
}
/** A first visit starts in the colours this device already uses. */
function newLearner(): LearnerState {
  const state = emptyLearnerState();
  return { ...state, preferences: { ...state.preferences, theme: deviceTheme() } };
}
function useLearner() {
  return useLearningDataset({
    dataset: 'course',
    empty: newLearner,
    validate: validateLearnerState,
    carryOver: courseCarryOver,
  });
}
/** Two lines meeting at a station: the course is a network, not a list. */
function BrandMark() {
  return (
    <svg className="course-brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <path className="brand-a" d="M3 9H11L21 23H29" />
      <path className="brand-b" d="M3 23H11L21 9H29" />
      <circle cx="16" cy="16" r="5" />
    </svg>
  );
}
export default function CourseApp() {
  const learning = useLearner();
  const { state, setState, ready, issue } = learning;
  const [theme, setDeviceTheme] = useTheme(ready ? state.preferences.theme : null);
  const changeTheme = (next: 'light' | 'dark') => {
    setDeviceTheme(next);
    if (ready)
      setState((s) => ({ ...s, preferences: { ...s.preferences, theme: next } }));
  };
  const [manifest, setManifest] = useState<CourseManifest | null>(null);
  const [error, setError] = useState('');
  const [route, setRoute] = useState('today');
  const [menu, setMenu] = useState(false);
  const [now, setNow] = useState(0);
  const [reload, setReload] = useState(0);
  const main = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const firstNavigationLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const update = () => {
      setRoute(readRoute());
      setMenu(false);
    };
    update();
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    void Promise.resolve().then(() => setNow(Date.now()));
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    loadManifest(controller.signal)
      .then(setManifest)
      .catch((e) => {
        if (e.name !== 'AbortError')
          setError(
            'The course could not load. Your saved progress is untouched. Check your connection and try again.',
          );
      });
    return () => controller.abort();
  }, [reload]);
  useEffect(() => {
    if (ready && !wasRenamed(route)) {
      main.current?.focus({ preventScroll: true });
      // A link to a concept goes to that concept. Everything else opens at its top.
      const part = route.split('/')[3];
      if (!part || part === KEY_IDEAS)
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [route, ready]);
  useEffect(() => {
    if (!menu) return;
    if (menuButton.current?.getClientRects().length) {
      firstNavigationLink.current?.focus();
    }
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenu(false);
        if (menuButton.current?.getClientRects().length) {
          menuButton.current.focus();
        }
      }
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [menu]);
  const [page, id, requestedStage, requestedPart] = route.split('/');
  // The extra practice questions of one lesson. Any other address below Practice shows the Practice page.
  const practiceUnit =
    page === 'practice' && id === 'bank' ? manifest?.units.find((unit) => unit.id === requestedStage) : undefined;
  const currentUnit = manifest?.units.find((u) => u.id === id);
  const domain = currentUnit?.domainId || (page === 'domain' ? Number(id) : 0);
  const due = dueUnits(state, now);
  const closeNavigation = () => {
    if (menu) {
      setMenu(false);
      main.current?.focus({ preventScroll: true });
    }
  };
  const nav = [
    { id: 'today', label: 'Today', Icon: Home },
    { id: 'curriculum', label: 'Curriculum', Icon: BookOpen },
    { id: 'practice', label: 'Practice', Icon: ShieldCheck },
    { id: 'connections', label: 'Connections', Icon: Network },
  ];
  return (
    <div
      className={`course-app ${theme === 'dark' ? 'course-dark' : ''} ${state.preferences.reducedMotion ? 'course-reduced-motion' : ''}`}
    >
      <a
        href="#course-main"
        className="course-skip"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to learning content
      </a>
      <aside
        id="course-navigation"
        className={`course-sidebar ${menu ? 'is-open' : ''}`}
      >
        <a href="#/today" className="course-brand">
          <BrandMark />
          CISSP <span>buddy</span>
        </a>
        <nav aria-label="Main navigation">
          {nav.map((n) => (
            <a
              key={n.id}
              ref={n.id === 'today' ? firstNavigationLink : undefined}
              href={`#/${n.id}`}
              onClick={closeNavigation}
              aria-current={page === n.id ? 'page' : undefined}
              aria-label={
                n.id === 'practice' ? 'Practice and review' : undefined
              }
            >
              <n.Icon size={19} aria-hidden="true" />
              {n.label}
              {n.id === 'practice' && due.length > 0 && (
                <span className="nav-count">{due.length}</span>
              )}
            </a>
          ))}
        </nav>
        <div className="course-domain-nav">
          <h2>Domains</h2>
          {manifest?.domains.map((d) => (
            <a
              href={`#/domain/${d.id}`}
              onClick={closeNavigation}
              key={d.id}
              className={`line-${d.id}`}
              aria-current={domain === d.id ? 'page' : undefined}
            >
              <span className="line-bullet">{d.id}</span>
              {d.short}
            </a>
          ))}
        </div>
        <div className="course-sidebar-bottom">
          <a href="#/backup" onClick={closeNavigation}>
            <SettingsIcon size={18} aria-hidden="true" />
            Settings & account
          </a>
          {/* oxlint-disable-next-line next/no-html-link-for-pages -- Intentional full-document transition avoids Vinext beta's broken RSC prefetch shim. */}
          <a
            href={appUrl('pilot/')}
            aria-label="Earlier lessons & saved pilot practice"
          >
            Earlier lessons <ArrowRight size={16} />
          </a>
        </div>
      </aside>
      {menu && (
        <button
          type="button"
          className="course-scrim"
          aria-label="Close navigation"
          tabIndex={-1}
          onClick={() => setMenu(false)}
        />
      )}
      <div
        className="course-workspace"
        onFocusCapture={(event) => {
          if (menu && !menuButton.current?.contains(event.target))
            setMenu(false);
        }}
      >
        <header className="course-topbar">
          <div className="course-mobile-tools">
            <a href="#/today" className="course-brand">
              <BrandMark />
              CISSP <span>buddy</span>
            </a>
            <button
              ref={menuButton}
              aria-controls="course-navigation"
              onClick={() => setMenu(!menu)}
              aria-label={menu ? 'Close navigation' : 'Open navigation'}
              aria-expanded={menu}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
          <ConceptFinder manifest={ready ? manifest : null} />
          <ThemeToggle theme={theme} onChange={changeTheme} />
          {page !== 'backup' && (
            // Not beside a practice question either: it would cover it, and an account does not keep those answers.
            <LearnerAccountPanel
              learning={learning}
              variant="toolbar"
              suggest={page !== 'unit' && !(page === 'practice' && id === 'bank')}
            />
          )}
        </header>
        <main id="course-main" className="course-main" ref={main} tabIndex={-1}>
          {page === 'backup' && <LearnerAccountPanel learning={learning} />}
          {issue && (
            <div className="course-notice" role="alert">
              {issue} <a href="#/backup">Account status</a>
            </div>
          )}
          {error ? (
            <div className="course-empty">
              <h1>Your library is taking a moment.</h1>
              <p>{error}</p>
              <button
                className="course-primary"
                onClick={() => (setError(''), setReload((n) => n + 1))}
              >
                Try again
              </button>
            </div>
          ) : !manifest || !ready ? (
            <output className="course-empty">
              <h1>Opening your learning space…</h1>
              <p>Bringing in the course outline and your saved place.</p>
            </output>
          ) : page === 'unit' ? (
            <UnitView
              key={id}
              id={id}
              manifest={manifest}
              state={state}
              setState={setState}
              requestedStage={requestedStage}
              requestedPart={requestedPart}
              now={now}
            />
          ) : page === 'curriculum' || page === 'domain' ? (
            <Curriculum
              manifest={manifest}
              state={state}
              domain={page === 'domain' ? Number(id) : 0}
              now={now}
            />
          ) : practiceUnit ? (
            <LessonPractice
              key={practiceUnit.id}
              unit={practiceUnit}
              reducedMotion={state.preferences.reducedMotion}
            />
          ) : page === 'practice' ? (
            <CoursePractice manifest={manifest} state={state} now={now}>
              <CourseLearningEvidence
                manifest={manifest}
                state={state}
                now={now}
              />
              <PracticeQuestions manifest={manifest} />
            </CoursePractice>
          ) : page === 'backup' ? (
            <Settings
              state={state}
              setState={setState}
            />
          ) : page === 'connections' ? (
            <Connections manifest={manifest} state={state} now={now} />
          ) : (
            <Today manifest={manifest} state={state} now={now} />
          )}
        </main>
      </div>
    </div>
  );
}
function Today({
  manifest,
  state,
  now,
}: {
  manifest: CourseManifest;
  state: LearnerState;
  now: number;
}) {
  const [connection, setConnection] = useState<ConnectionDetail | null>(null);
  const [connectionError, setConnectionError] = useState('');
  const [reload, setReload] = useState(0);
  const lastId = state.lastUnitId;
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        setConnection(null);
        setConnectionError('');
      }
    });
    if (!lastId?.startsWith('cross-')) return () => controller.abort();
    loadConnection(manifest, lastId, controller.signal)
      .then((payload) => {
        if (!controller.signal.aborted) setConnection(payload);
      })
      .catch((error) => {
        if (!controller.signal.aborted && error.name !== 'AbortError') {
          setConnectionError(error.message);
        }
      });
    return () => controller.abort();
  }, [lastId, manifest, reload]);
  return (
    <CourseToday
      manifest={manifest}
      state={state}
      now={now}
      connection={connection}
      connectionError={connectionError}
      retryConnection={() => setReload((n) => n + 1)}
    />
  );
}
function UnitCard({
  unit,
  status,
  query = '',
}: {
  unit: UnitSummary;
  status: UnitStatus;
  query?: string;
}) {
  const text = searchText(query);
  return (
    <article className={`unit-card line-${unit.domainId}`}>
      <a href={unitLink(unit.id)}>
        <UnitGlyph id={unit.id} />
        <h3>
          <span className="unit-objective">{unit.objectiveIds[0]}</span>{' '}
          {unit.title}
        </h3>
        <span className="unit-card-meta">
          <StatusIcon status={status} />
          <span>{statusLabels[status]}</span>
          <span>{unit.estimatedMinutes} min</span>
        </span>
      </a>
      {text && (
        <div className="matched-concepts">
          {unit.conceptIds
            .map((id, i) => ({
              id,
              label: conceptName(unit.conceptLabels?.[i] || pretty(id)),
            }))
            .filter((c) => `${c.id} ${c.label}`.toLowerCase().includes(text))
            .map((c) => (
              <a key={c.id} href={`${unitLink(unit.id, 'understand')}/${c.id}`}>
                {c.label}
                <ArrowRight size={14} />
              </a>
            ))}
        </div>
      )}
    </article>
  );
}
function Curriculum({
  manifest,
  state,
  domain,
  now,
}: {
  manifest: CourseManifest;
  state: LearnerState;
  domain: number;
  now: number;
}) {
  const statuses = unitStatuses(state, manifest, now);
  // Ninety units is a long way to scroll with a thumb, so phones fold the other domains.
  const folds = useMedia(handheld) && !domain;
  const openDomain =
    manifest.units.find((u) => u.id === state.lastUnitId)?.domainId || 1;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const selected = manifest.domains.find((d) => d.id === domain);
  const units = manifest.units.filter(
    (u) =>
      (!domain || u.domainId === domain) &&
      (!query ||
        `${u.objectiveIds.join(' ')} ${u.title} ${u.summary} ${(u.conceptLabels || []).join(' ')} ${u.conceptIds.map(pretty).join(' ')}`
          .toLowerCase()
          .includes(searchText(query))) &&
      (filter === 'all' ||
        (filter === 'unvisited'
          ? !state.units[u.id]
          : state.reviews[u.id]?.needsReview)),
  );
  return (
    <>
      <div className="course-breadcrumb">
        <a href="#/today">Today</a>
        <ChevronRight size={16} />
        {selected ? (
          <>
            <a href="#/curriculum">Curriculum</a>
            <ChevronRight size={16} />
            <span>Domain {domain}</span>
          </>
        ) : (
          <span>Curriculum</span>
        )}
      </div>
      {selected ? (
        <div className={`domain-banner line-${selected.id}`}>
          <span className="line-bullet">{selected.id}</span>
          <div>
            <h1>{selected.name}</h1>
            <p>
              {selected.weight}% of the exam outline ·{' '}
              {manifest.units.filter((u) => u.domainId === domain).length} units
            </p>
          </div>
        </div>
      ) : (
        <div className="course-page-heading">
          <h1>Curriculum</h1>
        </div>
      )}
      <div className="course-filters">
        <label className="course-search">
          <Search size={20} />
          <input
            aria-label="Search units and concepts"
            placeholder="Search 1.6, a topic or a concept…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="course-filter-label">
          Show
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All units</option>
            <option value="unvisited">Not visited</option>
            <option value="repair">Needs a retry</option>
          </select>
        </label>
      </div>
      <output className="course-result-count">
        {units.length} {units.length === 1 ? 'unit' : 'units'}
        {query ? ` matching “${query}”` : ''}
      </output>
      {!units.length && (
        <div className="course-empty">
          <h2>No matching units.</h2>
          <p>Try a broader concept or clear the filters.</p>
          <button
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      {manifest.domains
        .filter((d) => units.some((u) => u.domainId === d.id))
        .map((d) => {
          const own = units.filter((u) => u.domainId === d.id);
          const cards = (
            <div className="unit-cards">
              {own.map((u) => (
                <UnitCard
                  key={u.id}
                  unit={u}
                  status={statuses.get(u.id) || 'new'}
                  query={query}
                />
              ))}
            </div>
          );
          const searching = !!query || filter !== 'all';
          return folds ? (
            <details
              className={`curriculum-domain line-${d.id}`}
              key={`${d.id}-${searching}`}
              open={searching || d.id === openDomain}
            >
              <summary>
                <span className="line-bullet">{d.id}</span>
                <h2>{d.name}</h2>
                <small>{own.length}</small>
              </summary>
              {cards}
            </details>
          ) : (
            <section className={`curriculum-domain line-${d.id}`} key={d.id}>
              {!domain && (
                <h2>
                  <a href={`#/domain/${d.id}`}>
                    <span className="line-bullet">{d.id}</span>
                    {d.name}
                  </a>
                </h2>
              )}
              {cards}
            </section>
          );
        })}
    </>
  );
}
type LessonLink = Pick<UnitSummary, 'id' | 'title' | 'objectiveIds'>;
function UnitView({
  id,
  manifest,
  state,
  setState,
  requestedStage,
  requestedPart,
  now,
}: {
  id: string;
  manifest: CourseManifest;
  state: LearnerState;
  setState: Setter;
  requestedStage?: string;
  /** A concept, or the key ideas. */
  requestedPart?: string;
  now: number;
}) {
  const byIdea = requestedPart === KEY_IDEAS,
    requestedConcept = byIdea ? undefined : requestedPart;
  const [connection, setConnection] = useState<ConnectionDetail | null>(null);
  const isConnection = id.startsWith('cross-');
  const [lesson, setLesson] = useState<Lesson | null>(null),
    [error, setError] = useState(''),
    [reload, setReload] = useState(0),
    [reading, setReading] = useState(false);
  const [detailed, setDetailed] = useState(false);
  const practice = usePracticeOf(id);
  const unit = lesson?.unit || null,
    guide = lesson?.guide || null,
    board = (unit?.teaching && lesson?.board) || null;
  const position = state.units[id] || newPosition(now);
  // A lesson opens with its memory map. The other views keep the place where somebody left them.
  const stage = stages.includes(requestedStage as Stage)
    ? (requestedStage as Stage)
    : board
      ? 'understand'
      : position.stage;
  const update = useCallback(
    (patch: Partial<UnitPosition>) =>
      setState((s) => {
        const previous = s.units[id] || newPosition(Date.now());
        const merged = { ...previous, ...patch };
        const model = unit?.id === id ? unit.teaching : null;
        const displayingOutcome =
          model &&
          (patch.exploration?.workedOutcomeVisible === true ||
            (('step' in patch || 'variant' in patch) &&
              (previous.exploration?.workedOutcomeVisible ||
                previous.checks[model.prediction.id]?.submittedAttemptId)));
        return {
          ...s,
          lastUnitId: id,
          units: {
            ...s.units,
            [id]: displayingOutcome
              ? markViewedOutcomes(merged, model, merged.variant)
              : merged,
          },
        };
      }),
    [id, setState, unit],
  );
  const teaching = unit?.id === id ? unit.teaching : undefined;
  const onRead = useCallback(
    (reading: Reading, read: Read) => {
      if (teaching) setState((s) => markRead(s, id, teaching, reading, read, Date.now()));
    },
    [id, setState, teaching],
  );
  useEffect(() => {
    const key = `${manifest.releaseId}/${id}`,
      cached = lessonCache.get(key);
    if (cached && !isConnection) {
      void Promise.resolve().then(() => setLesson(cached));
      return;
    }
    const controller = new AbortController();
    Promise.all([
      isConnection
        ? loadConnection(manifest, id, controller.signal)
        : loadUnit(manifest, id, controller.signal),
      loadGuide(id),
      isConnection ? null : loadBoard(id),
    ])
      .then(([payload, guide, board]: [CourseUnit | ConnectionDetail, LessonGuide | null, Board | null]) => {
        if (controller.signal.aborted) return;
        let u: CourseUnit;
        if ('model' in payload) {
          setConnection(payload);
          const concepts = [
            ...new Set(payload.model.nodes.flatMap((n) => n.conceptIds)),
          ];
          u = {
            id: payload.id,
            title: payload.title,
            domainId: 0,
            objectiveIds: [],
            summary: payload.model.focalRelation,
            outcome: payload.model.takeaway,
            conceptIds: concepts,
            prerequisites: [],
            estimatedMinutes: 15,
            sections: [],
            workedExamples: [],
            misconceptions: [],
            sourceRefs: [],
            concepts: [],
            teaching: payload.model,
            releaseId: payload.releaseId,
            sourceHash: manifest.sourceHash,
            sourcePath: `web/lib/data/connections/${payload.id}.json`,
          };
        } else u = payload;
        const opened = { unit: withGuide(u, guide), guide, board };
        // What could not be fetched is asked for again on the next visit.
        if (guide && board) lessonCache.set(key, opened);
        setLesson(opened);
      })
      .catch((e) => {
        if (e.name !== 'AbortError')
          setError(
            `${e.message} Your progress is safe. Retry, or reload the course outline for the current release.`,
          );
      });
    return () => controller.abort();
  }, [id, manifest, reload, isConnection]);
  useEffect(() => {
    if (unit?.id === id && !error) update({ stage });
  }, [stage, update, id, unit, error]);
  // Name the resumed stage in the address, so the browser's Back button can return to it.
  const addressed = stages.includes(requestedStage as Stage);
  useEffect(() => {
    if (unit?.id === id && !addressed) window.location.replace(unitLink(id, stage));
  }, [addressed, stage, id, unit]);
  // The story is read from its start before anything that comes after its first question.
  const early =
    !!board &&
    requestedStage === 'transfer' &&
    tooEarly(storyPages(board.story), position.exploration?.boardStep, settledQuestions(position, unit!.teaching!));
  useEffect(() => {
    if (early) rename(unitLink(id, 'predict'));
  }, [early, id]);
  const repairing = useRef(false);
  useEffect(() => {
    if (
      !requestedConcept ||
      !unit?.concepts.some((c) => c.id === requestedConcept)
    )
      return;
    document
      .getElementById(`concept-${requestedConcept}`)
      ?.scrollIntoView({ block: 'start' });
    document
      .getElementById(`concept-${requestedConcept}`)
      ?.focus({ preventScroll: true });
  }, [requestedConcept, unit]);
  if (error)
    return (
      <div className="course-empty">
        <h1>Let’s reconnect to this lesson.</h1>
        <p>{error}</p>
        <button onClick={() => (setError(''), setReload((n) => n + 1))}>
          Try lesson again
        </button>
        <button onClick={() => window.location.reload()}>
          Reload course outline
        </button>
      </div>
    );
  if (!unit)
    return (
      <output className="course-empty">Opening this learning unit…</output>
    );
  const model = unit.teaching;
  const opening = guide || (model ? fallbackOpening(unit) : null);
  const answered = (check?: TeachingCheck) =>
    !!check && !!position.checks[check.id]?.submittedAttemptId;
  const explained = !!position.exploration?.workedOutcomeVisible;
  const done: Record<Stage, boolean> = {
    understand:
      explained ||
      answered(model?.prediction) ||
      (!!model && rewrittenSince(position, model.prediction.id).answered),
    predict: answered(model?.prediction),
    transfer: answered(model?.transfer),
    review: lessonFinished(state, id),
  };
  const siblings: LessonLink[] = isConnection
    ? connectionCases(manifest).map((c) => ({ ...c, objectiveIds: [] }))
    : manifest.units;
  const guidedNext = roundTwoLessonIds.includes(id) ? recommendRoundTwoUnit(state, manifest) : null;
  const chooseAnother = guidedNext?.unit.id === id;
  const nextLesson = chooseAnother
    ? undefined
    : guidedNext?.unit ?? siblings[siblings.findIndex((u) => u.id === id) + 1];
  // The full text answers this lesson's questions, so reading it first counts as help.
  const held = [model?.prediction, model?.transfer].filter((check) => {
    const draft = check && position.checks[check.id];
    return (
      check &&
      !draft?.submittedAttemptId &&
      !draft?.outcomeViewed &&
      !rewrittenSince(position, check.id).seen
    );
  }) as TeachingCheck[];
  const asked = unit.concepts.find((c) => c.id === requestedConcept);
  const goStage = (next: Stage, detail = false) => {
    setDetailed(detail);
    update({ stage: next });
    navigate(unitLink(id, next).slice(1));
  };
  const view: BoardView =
    stage === 'understand' ? (byIdea ? 'ideas' : 'map') : stage === 'review' ? 'review' : 'story';
  // A link to a concept or to one step of the explanation opens the detailed view, which takes the place of the map.
  const inDetail = !board || (view !== 'ideas' && (detailed || !!requestedConcept));
  const openView = (next: BoardView) => {
    const story = () =>
      storyPart(storyPages(board!.story), position.exploration?.boardStep, settledQuestions(position, model!));
    if (next === 'ideas') {
      setDetailed(false);
      navigate(`${unitLink(id, 'understand').slice(1)}/${KEY_IDEAS}`);
    } else goStage(next === 'map' ? 'understand' : next === 'review' ? 'review' : story());
  };
  const switchDetail = (
    <button
      type="button"
      className="board-switch text-button"
      onClick={() => {
        setDetailed(!inDetail);
        if (requestedConcept) navigate(unitLink(id, 'understand').slice(1));
        // The button changes places, so the keyboard goes along.
        requestAnimationFrame(() => {
          const button = document.querySelector<HTMLElement>('.board-switch');
          button?.focus({ preventScroll: true });
          button?.scrollIntoView({ block: 'nearest' });
        });
      }}
    >
      {inDetail ? 'Back to the whiteboard' : 'Detailed diagram and practice'}
    </button>
  );
  const domain = manifest.domains.find((d) => d.id === unit.domainId);
  return (
    <div className={`unit-page line-${unit.domainId}`}>
      <div className="course-breadcrumb">
        <a href="#/curriculum">Curriculum</a>
        <ChevronRight size={16} />
        <a href={isConnection ? '#/connections' : `#/domain/${unit.domainId}`}>
          {isConnection ? 'Cross-domain cases' : domain?.short}
        </a>
        <ChevronRight size={16} />
        <span>
          {isConnection
            ? 'Linked reasoning'
            : `Objective ${unit.objectiveIds.join(', ')}`}
        </span>
      </div>
      <div className="unit-top">
      <div className="unit-heading">
        <h1>
          {!isConnection && (
            <span className="line-bullet is-objective">
              <span className="sr-only">Objective </span>
              {unit.objectiveIds[0]}
            </span>
          )}
          {unit.title}
        </h1>
        <details className="unit-outcome">
          <summary>
            Learning goal · {unit.estimatedMinutes} minutes, at your pace
          </summary>
          <p>{unit.outcome}</p>
          {model && <p>{model.question}</p>}
        </details>
      </div>
      {board ? (
        <LessonTabs
          lesson={board}
          teaching={model!}
          view={view}
          position={state.units[id]}
          reviewed={done.review}
          onOpen={openView}
        />
      ) : (
      <nav className="learning-stages" aria-label="Learning stages">
        {stages.map((s) => (
          <button
            key={s}
            onClick={() => goStage(s)}
            aria-current={stage === s ? 'step' : undefined}
            className={done[s] ? 'is-passed' : undefined}
          >
            <span aria-hidden="true" />
            {stageNames[s]}
          </button>
        ))}
      </nav>
      )}
      </div>
      {board && inDetail && stage === 'understand' && switchDetail}
      {!model ? (
        <div className="course-notice">
          <h2>The source lesson is available.</h2>
          <p>
            The authored guided case is being integrated. Read the explanation
            and concept reference below.
          </p>
        </div>
      ) : board && (view === 'story' || (view !== 'review' && !inDetail)) ? (
        <>
          <BoardLesson
            lesson={board}
            guide={guide}
            teaching={model}
            view={view}
            part={stage === 'transfer' ? 'transfer' : 'predict'}
            position={position}
            reviewed={done.review}
            preferences={state.preferences}
            onRead={onRead}
            onOpen={openView}
            chooseAnother={chooseAnother}
            next={
              nextLesson && {
                href: unitLink(nextLesson.id, 'understand'),
                number: nextLesson.objectiveIds[0],
                title: nextLesson.title,
              }
            }
            practice={practice}
            onMap={(step) => setState((s) => rememberPlace(s, id, { boardMap: step }, Date.now()))}
            onStory={(step, part) => {
              setState((s) => rememberPlace(s, id, { boardStep: step }, Date.now(), part));
              if (part !== stage) rename(unitLink(id, part));
            }}
            onAnswer={(kind, option) => {
              const attemptId = crypto.randomUUID();
              setState((s) => answerQuestion(s, unit, model[kind], kind, option, Date.now(), attemptId));
            }}
            onDraft={(kind, patch) => setState((s) => draftAnswer(s, id, model[kind].id, patch, Date.now()))}
            onShow={(kind, shown) => setState((s) => showAnswer(s, id, model[kind], shown, Date.now()))}
          />
          {view === 'map' && switchDetail}
        </>
      ) : stage === 'understand' ? (
        <Understanding
          model={model}
          opening={opening!}
          concepts={unit.concepts}
          position={position}
          update={update}
          preferences={state.preferences}
          setState={setState}
          predictionAnswered={answered(model.prediction)}
          transferAnswered={answered(model.transfer)}
          goStage={goStage}
          revealOnOpen={repairing}
        />
      ) : stage === 'predict' || stage === 'transfer' ? (
        <Assessment
          key={`${id}-${stage}`}
          unit={unit}
          guide={guide}
          opening={opening!}
          check={stage === 'predict' ? model.prediction : model.transfer}
          kind={stage === 'predict' ? 'prediction' : 'transfer'}
          explained={explained}
          state={state}
          setState={setState}
          onRepair={(repair) => {
            repairing.current = true;
            // The first explanation starts at its beginning; later visits go to the step that matters.
            update({
              ...(stage === 'predict' && !explained
                ? { step: 0, variant: 'base' }
                : repairPosition(model, repair)),
              exploration: {
                ...position.exploration,
                workedOutcomeVisible: true,
                ...(hasLab(model.unitId) ? { teachingView: 'worked' } : {}),
              },
            });
            goStage('understand');
          }}
          onNext={() => goStage(stage === 'predict' ? 'transfer' : 'review')}
        />
      ) : (
        <UnitReview
          unit={unit}
          guide={guide}
          next={nextLesson}
          chooseAnother={chooseAnother}
          state={state}
          setState={setState}
          now={now}
          mapLink={board && <MapLink lesson={board} onOpen={() => openView('map')} />}
          onRepair={(repair) => {
            repairing.current = true;
            update({
              ...repairPosition(model, repair),
              exploration: {
                ...position.exploration,
                workedOutcomeVisible: true,
                ...(hasLab(model.unitId) ? { teachingView: 'worked' } : {}),
              },
            });
            goStage('understand', true);
          }}
        />
      )}
      {connection && (
        <section className="connection-sources" id="connection-source-ideas">
          <h2>Lessons behind this case</h2>
          <p>
            This case joins ideas from the lessons below. Open one to read more.
          </p>
          {connection.unitIds.map((sourceId) => {
            const summary = manifest.units.find((u) => u.id === sourceId)!;
            return (
              <details key={sourceId}>
                <summary>{summary.title}</summary>
                <a href={unitLink(sourceId)}>
                  Open the complete unit <ArrowRight size={14} />
                </a>
                <ul>
                  {summary.conceptIds.map((conceptId, i) => (
                    <li key={conceptId}>
                      <a
                        href={`${unitLink(sourceId, 'understand')}/${conceptId}`}
                      >
                        {conceptName(summary.conceptLabels?.[i] || pretty(conceptId))}
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </section>
      )}
      {!isConnection && held.length > 0 && (
        <section className="deeper-gate" aria-label="Go deeper">
          {asked && (
            <article
              className="concept-reference"
              id={`concept-${asked.id}`}
              tabIndex={-1}
            >
              <h3>{conceptName(asked.label)}</h3>
              <p>{conceptMeaning(guide, asked)}</p>
            </article>
          )}
          <h2>Go deeper</h2>
          <p>
            The full text, {unit.concepts.length} concepts and the sources
            {unit.teaching?.matrix ? ' (and a comparison table)' : ''} open here
            once you have answered {board ? 'both questions of the story' : 'the changed case'}, because they contain
            the answers. If you read them now, your answers are saved as
            assisted.
          </p>
          <button
            type="button"
            onClick={() => {
              setReading(true);
              setState((s) => {
                const pos = s.units[id] || newPosition(Date.now());
                const checks = { ...pos.checks };
                for (const check of held)
                  checks[check.id] = {
                    ...(checks[check.id] || emptyDraft()),
                    outcomeViewed: true,
                  };
                return { ...s, units: { ...s.units, [id]: { ...pos, checks } } };
              });
            }}
          >
            Read it now
          </button>
        </section>
      )}
      {!isConnection && !held.length && (
        <details
          className="course-reference"
          open={!model || !!requestedConcept || reading}
        >
          <summary>
            Go deeper: explanation, {unit.concepts.length} concepts & sources
          </summary>
          <div className="course-reading">
            <h2>The controlling idea</h2>
            <p>{unit.summary}</p>
            {unit.workedExamples.map((e, i) => (
              <section key={i}>
                <h3>{e.title}</h3>
                <p>{e.situation}</p>
                <p>
                  <strong>Reasoning.</strong> {e.reasoning}
                </p>
                <p>{e.takeaway}</p>
              </section>
            ))}
            {unit.sections.map((s) => (
              <section key={s.id} id={`section-${s.id}`}>
                <h3>{s.title}</h3>
                {!unit.workedExamples.some((e) => e.reasoning === s.body) && (
                  <p>{s.body}</p>
                )}
                <ul>
                  {s.keyPoints.map((k) => (
                    <li key={k}>{k}</li>
                  ))}
                </ul>
              </section>
            ))}
            <h2>Concepts in this unit</h2>
            <p>
              Each explanation retains its source context. A question assesses
              only the concepts named with that question.
            </p>
            {unit.concepts.map((c) => (
              <article
                className="concept-reference"
                id={`concept-${c.id}`}
                tabIndex={-1}
                key={c.id}
              >
                <h3>{conceptName(c.label)}</h3>
                <p>{conceptMeaning(guide, c)}</p>
                <p>
                  <strong>Decision cue.</strong> {c.decision}
                </p>
                <p>
                  <strong>Watch for.</strong> {c.failureExample}
                </p>
                <small>
                  Source reference: {c.sourceVisualId} ·{' '}
                  {c.sourceRefIds.join(', ')}
                </small>
              </article>
            ))}
            <h2>Sources & scope</h2>
            <p>
              Original teaching examples grounded in the source curriculum.
              Independent AI review is not human expert endorsement or official
              ISC2 training.
            </p>
            <ul>
              {unit.sourceRefs.map((s) => (
                <li key={s.id}>
                  <strong>{s.sourceId}</strong> ·{' '}
                  {Object.values(s.locator)
                    .filter((v) => typeof v === 'string')
                    .join(' · ')}
                </li>
              ))}
            </ul>
            <details>
              <summary>Version details</summary>
              <small>
                Source: {unit.sourcePath}
                <br />
                Release: {unit.releaseId}
                <br />
                Source fingerprint: {unit.sourceHash}
              </small>
            </details>
          </div>
        </details>
      )}
      <div className="unit-bottom-nav">
        <a href={isConnection ? '#/connections' : `#/domain/${unit.domainId}`}>
          <ArrowLeft size={18} />
          Back to {isConnection ? 'Connections' : domain?.short}
        </a>
        <a href="#/practice">
          Your practice & review
          <ArrowRight size={18} />
        </a>
      </div>
    </div>
  );
}
function Understanding({
  model,
  opening,
  concepts,
  position,
  update,
  preferences,
  setState,
  predictionAnswered,
  transferAnswered,
  goStage,
  revealOnOpen,
}: {
  model: TeachingModel;
  opening: Opening;
  concepts: CourseConcept[];
  position: UnitPosition;
  update: (patch: Partial<UnitPosition>) => void;
  preferences: LearnerState['preferences'];
  setState: Setter;
  predictionAnswered: boolean;
  transferAnswered: boolean;
  goStage: (stage: Stage) => void;
  /** Set when the learner arrives from an answer to look at one particular step. */
  revealOnOpen: RefObject<boolean>;
}) {
  const lab = hasLab(model.unitId);
  const guided =
    !lab ||
    position.exploration?.teachingView !== 'explore' ||
    (!predictionAnswered && !position.exploration?.workedOutcomeVisible);
  const variant = model.variants?.find((v) => v.id === position.variant);
  const effectiveModel = effectiveTeaching(model, variant);
  // Tables, case names and some experiment settings give the changed case away.
  const caseOpen =
    transferAnswered ||
    !!variant ||
    !!position.checks[model.transfer.id]?.outcomeViewed ||
    rewrittenSince(position, model.transfer.id).seen;
  // Some worked cases end by answering the changed case; that step waits until it is answered.
  const states = (variant?.states || model.states).filter(
    (s) => variant || transferAnswered || !tellsChangedCase(s),
  );
  const step = Math.min(position.step, states.length - 1);
  const current = states[step];
  const checkpoint =
    !predictionAnswered &&
    !position.exploration?.workedOutcomeVisible &&
    step === 0;
  const unlock = () =>
    update({
      exploration: { ...position.exploration, workedOutcomeVisible: true },
    });
  const [playing, setPlaying] = useState(false),
    [complete, setComplete] = useState(false),
    [concept, setConcept] = useState(''),
    [systemReduced, setSystemReduced] = useState(false);
  const reduced = preferences.reducedMotion || systemReduced;
  // On small screens the guide docks at the edge and card details open inside it.
  const compact = useMedia(docked),
    narrow = useMedia(phone);
  const [detailSlot, setDetailSlot] = useState<HTMLElement | null>(null);
  const lesson = useRef<HTMLDivElement>(null),
    guide = useRef<HTMLElement>(null),
    follow = useRef(false);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const changed = () => {
      setSystemReduced(media.matches);
      if (media.matches) setPlaying(false);
    };
    changed();
    media.addEventListener('change', changed);
    return () => media.removeEventListener('change', changed);
  }, []);
  useEffect(() => {
    const pause = () => {
      if (document.hidden) setPlaying(false);
    };
    const blur = () => setPlaying(false);
    document.addEventListener('visibilitychange', pause);
    window.addEventListener('blur', blur);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      window.removeEventListener('blur', blur);
    };
  }, []);
  useEffect(() => {
    if (!playing || reduced) return;
    if (step >= states.length - 1) return;
    const timer = setTimeout(
      () => {
        follow.current = true;
        update({ step: step + 1 });
        if (step + 1 >= states.length - 1) setPlaying(false);
      },
      preferences.pace === 'slow' ? 9000 : 5500,
    );
    return () => clearTimeout(timer);
  }, [playing, reduced, step, states.length, preferences.pace, update]);
  // After the learner moves, keep the part that changed in sight. Opening a page never scrolls,
  // except to show the step an answer pointed to.
  const shown = `${variant?.id}/${step}/${checkpoint}`;
  useEffect(() => {
    if (!shown || !(follow.current || revealOnOpen.current)) return;
    const frame = requestAnimationFrame(() => {
      follow.current = false;
      revealOnOpen.current = false;
      if (lesson.current) revealStep(lesson.current, guide.current, reduced);
    });
    return () => cancelAnimationFrame(frame);
  }, [shown, reduced, revealOnOpen]);
  const uncover = useCallback(
    (part: Element) => revealPart(part, guide.current, reduced),
    [reduced],
  );
  const move = (n: number) => {
    setPlaying(false);
    follow.current = true;
    update({ step: Math.max(0, Math.min(states.length - 1, n)) });
  };
  useEffect(() => {
    if (!guided || checkpoint) return;
    const travel = (event: KeyboardEvent) => {
      const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      const target = event.target as HTMLElement;
      // Fields, scrollable figures and open dialogs keep their own arrow keys.
      if (
        !move ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        target.closest(
          'input, select, textarea, dialog, [role="region"], .relationship-canvas',
        )
      )
        return;
      const next = step + move;
      if (next < 0 || next >= states.length) return;
      event.preventDefault();
      setPlaying(false);
      follow.current = true;
      update({ step: next });
    };
    window.addEventListener('keydown', travel);
    return () => window.removeEventListener('keydown', travel);
  }, [guided, checkpoint, step, states.length, update]);
  const variantId = variant?.id || 'base';
  const statuses = Object.entries(current.statuses || {});
  const names = new Map(effectiveModel.nodes.map((n) => [n.id, n.label]));
  // Longer notes do not fit on a card, so small screens offer them with the caption.
  const unseen = statuses.filter(
    ([, status]) => !cardStatus(status) && !current.caption.includes(status),
  );
  const statusList = (rows: [string, string][]) => (
    <dl className="step-statuses">
      {rows.map(([id, status]) => (
        <div key={id}>
          <dt>{names.get(id)}</dt>
          <dd>{status}</dd>
        </div>
      ))}
    </dl>
  );
  const lastStep = step === states.length - 1;
  // The way on is always the next thing this learner has not answered yet.
  const [onward, onwardLabel]: [Stage, string] = !predictionAnswered
    ? ['predict', 'Make a prediction']
    : !transferAnswered
      ? ['transfer', 'Try the changed case']
      : ['review', 'Go to review'];
  const onwardButton = (
    <button
      className={lastStep || !guided ? 'course-primary' : undefined}
      onClick={() => goStage(onward)}
    >
      {onwardLabel}
      <ArrowRight size={18} />
    </button>
  );
  // Authored names such as “Correct decision, failed enforcement” answer the changed case.
  const caseName = (v: { id: string; label: string }) => {
    const all = model.variants || [];
    if (caseOpen && !/^reviewed changed case$/i.test(v.label)) return v.label;
    return all.length > 1
      ? `Changed case ${all.findIndex((one) => one.id === v.id) + 1}`
      : 'Changed case';
  };
  // On a phone the diagram comes first and its variations follow it.
  const variants = !!model.variants?.length && (
      <fieldset className="variant-switch">
        <legend>Change one fact</legend>
        {[{ id: 'base', label: 'Worked case' }, ...model.variants].map(
          (v) => (
            <button
              type="button"
              key={v.id}
              aria-pressed={v.id === variantId}
              onClick={() => {
                setPlaying(false);
                follow.current = true;
                update({ variant: v.id, step: 0 });
              }}
            >
              {v.id === 'base' ? v.label : caseName(v)}
            </button>
          ),
        )}
        {variant ? (
          <p>
            <strong>Changed fact.</strong> {variant.changedFact}
          </p>
        ) : (
          !transferAnswered && (
            <small>
              A changed case shows its answer, so Transfer is then saved as
              assisted.
            </small>
          )
        )}
      </fieldset>
  );
  return (
    <div className="worked-learning">
      {lab && !checkpoint && (
        <fieldset className="teaching-view-choice">
          <legend className="sr-only">Learning view</legend>
          <button
            aria-pressed={!guided}
            onClick={() => {
              setPlaying(false);
              update({
                exploration: {
                  ...position.exploration,
                  teachingView: 'explore',
                  workedOutcomeVisible: true,
                },
              });
            }}
          >
            Try it yourself
          </button>
          <button
            aria-pressed={guided}
            onClick={() => {
              setPlaying(false);
              update({
                exploration: {
                  ...position.exploration,
                  teachingView: 'worked',
                },
              });
            }}
          >
            Follow the explanation
          </button>
        </fieldset>
      )}
      {!guided ? (
        <>
          <CourseLab
            unitId={model.unitId}
            position={position}
            update={update}
            caseOpen={caseOpen}
          />
          <div className="stage-next">{onwardButton}</div>
        </>
      ) : checkpoint ? (
        <LessonOpening
          opening={opening}
          model={model}
          onPredict={() => goStage('predict')}
          onExplain={() => {
            unlock();
            move(0);
          }}
        />
      ) : (
        <>
          <div className="case-introduction">
            <Clamped text={model.scenario} lines={2} />
          </div>
          {!narrow && variants}
          <div
            className="lesson-grid"
            ref={lesson}
            onFocusCapture={(event) => {
              // The dock must not hide what the keyboard has just reached.
              if (
                event.target.matches(':focus-visible') &&
                !guide.current?.contains(event.target)
              )
                uncover(event.target);
            }}
          >
            <div className="lesson-stage">
              <CourseFigure
                model={effectiveModel}
                state={current}
                complete={complete}
                showTable={caseOpen}
                takeaway={lastStep && transferAnswered ? model.takeaway : ''}
                highlight={concept}
                detailSlot={compact ? detailSlot : null}
                onInspect={compact ? uncover : undefined}
              />
            </div>
              <aside className="lesson-guide" aria-label="Guided explanation" ref={guide}>
                <div className="dock-detail" ref={setDetailSlot} aria-live="polite" />
                <div
                  className="guided-caption"
                  aria-live="polite"
                  aria-atomic="true"
                >
                  <span>
                    Step {step + 1} of {states.length}
                  </span>
                  <h3>
                    {current.title}
                  </h3>
                  <Clamped
                    key={`${variantId}/${current.id}`}
                    text={
                      compact && variant && step === 0 && !current.caption.includes(variant.changedFact)
                        ? `Changed fact: ${variant.changedFact} ${current.caption}`
                        : current.caption
                    }
                    lines={8}
                  >
                    {compact && unseen.length > 0 && statusList(unseen)}
                  </Clamped>
                </div>
                <div className="teaching-controls">
                  <button
                    onClick={() => move(step - 1)}
                    disabled={step === 0}
                    aria-label="Previous explanation step"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  {!reduced && (
                    <button
                      aria-label={playing ? 'Pause' : 'Play'}
                      onClick={() => {
                        follow.current = true;
                        if (lastStep) update({ step: 0 });
                        setPlaying(!playing);
                      }}
                    >
                      {playing ? <Pause size={17} /> : <Play size={17} />}
                      <span className="wide-label">{playing ? 'Pause' : 'Play'}</span>
                    </button>
                  )}
                  {compact && lastStep ? (
                    onwardButton
                  ) : (
                    <button
                      className={lastStep ? undefined : 'course-primary'}
                      onClick={() => move(step + 1)}
                      disabled={lastStep}
                    >
                      Next
                      <ArrowRight size={18} />
                    </button>
                  )}
                </div>
                {!compact && <div className="guide-predict">{onwardButton}</div>}
                {statuses.length > 0 && !compact && (
                  <details className="step-changes" open>
                    <summary>In this step</summary>
                    {statusList(statuses)}
                  </details>
                )}
              </aside>
          </div>
          {narrow && variants}
            <>
              <ol className="filmstrip" aria-label="Explanation steps">
                {states.map((s, i) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => move(i)}
                      aria-current={i === step ? 'step' : undefined}
                    >
                      <StepGlyph model={effectiveModel} state={s} />
                      <span>
                        {i + 1}. {s.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              <ConceptLens
                guide={opening}
                concepts={concepts}
                model={effectiveModel}
                selected={concept}
                onSelect={(id) => {
                  setConcept(id);
                  // The card it lights up can be far above on a phone.
                  requestAnimationFrame(() => {
                    const card = lesson.current?.querySelector('.is-concept');
                    if (id && card) uncover(card);
                  });
                }}
              />
              <details className="lesson-recall">
                <summary>The idea and key terms again</summary>
                <p>{opening.idea}</p>
                <IdeaPicture picture={opening.picture} terms={opening.terms} />
              </details>
            </>
          <div className="lesson-extras">
            <button
              className="text-button"
              onClick={() => {
                setPlaying(false);
                setComplete(!complete);
              }}
              aria-expanded={complete}
            >
              {complete
                ? 'Hide the full text'
                : 'Read every step as text'}
            </button>
            {complete && (
              <ol className="static-explanation">
                {states.map((s) => (
                  <li key={s.id}>
                    <h3>{s.title}</h3>
                    <p>{s.caption}</p>
                  </li>
                ))}
              </ol>
            )}
              <details className="playback-options">
                <summary>Playback options</summary>
                <label className="playback-pace">
                  Pace
                  <select
                    value={preferences.pace}
                    onChange={(event) => {
                      setPlaying(false);
                      setState((state) => ({
                        ...state,
                        preferences: {
                          ...state.preferences,
                          pace: event.target.value as 'step' | 'slow',
                        },
                      }));
                    }}
                  >
                    <option value="step">Standard</option>
                    <option value="slow">Slow</option>
                  </select>
                </label>
                <p className="control-note">
                  {reduced
                    ? 'Reduced motion is on. Every step remains available manually.'
                    : 'Starts paused. Playback paces the explanation; it does not represent elapsed system time.'}{' '}
                  The left and right arrow keys also move between steps. Your
                  answers stay saved when you replay.
                </p>
              </details>
            <details className="case-assumptions">
              <summary>What this case leaves out</summary>
              <ul>
                {plainLimits(model.assumptions).map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </details>
          </div>
        </>
      )}
    </div>
  );
}
function Assessment({
  unit,
  guide,
  opening,
  check,
  kind,
  state,
  setState,
  explained = true,
  onRepair,
  onNext,
  next,
}: {
  unit: CourseUnit;
  guide: LessonGuide | null;
  /** Whether this learner has seen the worked explanation. */
  explained?: boolean;
  /** The case to show beside the question it belongs to. */
  opening?: Opening;
  check: TeachingCheck;
  kind: 'prediction' | 'transfer' | 'retry';
  state: LearnerState;
  setState: Setter;
  onRepair: (id: string) => void;
  onNext?: () => void;
  next?: LessonLink;
}) {
  const position = state.units[unit.id] || newPosition(0);
  const draft = position.checks[check.id] || emptyDraft();
  const attempt = state.attempts.find((a) => a.id === draft.submittedAttemptId);
  const earlier = rewrittenSince(position, check.id);
  // A guide speaks for the published question only, never for an older saved one.
  const spoken = !attempt || attempt.questionId === check.id ? guide : null;
  const plainly = !spoken
    ? ''
    : kind === 'prediction'
      ? spoken.case.task
      : spoken.ask?.[kind] || '';
  const leads = kind === 'prediction' && !!plainly;
  const wordsUsed = spoken?.words?.[kind] || [];
  // A wrong retry keeps the best answer hidden, because the same question comes back.
  // Teaching comes next until it has been seen, even after a lucky guess.
  const explains = !explained || !attempt?.correct;
  const marksBest = !!attempt && (attempt.correct || kind !== 'retry');
  const displayedCheck = attempt?.snapshot || check;
  const asked = splitPrompt(displayedCheck.prompt);
  const chosen = displayedCheck.options.find(
    (o) => o.id === (attempt?.selected || draft.selected),
  );
  // The guide knows which picture shows the reason; null means that none does.
  const shown = chosen && spoken?.show?.[kind]?.[chosen.id];
  const step = shown === undefined ? chosen?.repairStateId : shown;
  // Checking an answer replaces the button that had focus, so move on to the explanation.
  const section = useRef<HTMLElement>(null),
    feedback = useRef<HTMLOutputElement>(null),
    checking = useRef(false);
  const answered = attempt?.id;
  const still = state.preferences.reducedMotion;
  const uncover = useCallback(
    (part: Element) =>
      revealPart(
        part,
        section.current?.querySelector<HTMLElement>('.feedback-actions') || null,
        still || window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      ),
    [still],
  );
  useEffect(() => {
    if (!answered || !checking.current || !feedback.current) return;
    checking.current = false;
    feedback.current.focus({ preventScroll: true });
    uncover(feedback.current);
  }, [answered, uncover]);
  function setDraft(patch: Partial<AnswerDraft>) {
    setState((s) => {
      const pos = s.units[unit.id] || newPosition(Date.now());
      return {
        ...s,
        units: {
          ...s.units,
          [unit.id]: {
            ...pos,
            checks: {
              ...pos.checks,
              [check.id]: {
                ...(pos.checks[check.id] || emptyDraft()),
                ...patch,
              },
            },
          },
        },
      };
    });
  }
  return (
    <section
      className="assessment"
      aria-labelledby={`check-${check.id}`}
      aria-describedby={!leads && asked.situation ? `situation-${check.id}` : undefined}
      ref={section}
      onFocusCapture={(event) => {
        if (
          event.target.matches(':focus-visible') &&
          event.target !== feedback.current &&
          !event.target.closest('.feedback-actions')
        )
          uncover(event.target);
      }}
    >
      <div className="assessment-heading">
        <span className="course-meta">
          {kind === 'prediction'
            ? 'Prediction'
            : kind === 'transfer'
              ? 'A changed case'
              : 'A different retry'}{' '}
          · no time limit
        </span>
        {kind === 'prediction' && opening && <CaseRecap opening={opening} />}
        {kind === 'transfer' && opening && (
          <details className="first-case">
            <summary>The first case again</summary>
            <CaseRecap opening={opening} />
          </details>
        )}
        {/* The first question is put plainly; the others describe their case, then ask. */}
        {!leads && asked.situation && (
          <p className="question-situation" id={`situation-${check.id}`}>{asked.situation}</p>
        )}
        <h2 id={`check-${check.id}`}>{leads ? plainly : asked.question}</h2>
        {plainly && plainly !== displayedCheck.prompt && (
          <p className={leads ? 'exam-wording' : 'plain-question'}>
            {leads && <strong>Exam wording: </strong>}
            {leads ? displayedCheck.prompt : plainly}
          </p>
        )}
        <p>Choose the answer the facts support best.</p>
        {!attempt && earlier.answered && (
          <p className="assessment-hint question-rewritten">
            This question has been rewritten since you answered it. Your earlier
            answer is kept in Review, under your saved attempts.
            {kind !== 'retry' &&
              ' You know how this case ends, so the new answer is saved as assisted.'}
          </p>
        )}
        {!attempt && !earlier.answered && (draft.outcomeViewed || (kind !== 'retry' && earlier.seen)) && (
          <p className="assessment-hint">
            You have read the explanation, so this answer is saved as assisted.
            That is a good way to learn. A later review checks it without help.
          </p>
        )}
      </div>
      <fieldset disabled={!!attempt}>
        <legend className="sr-only">Choose your answer</legend>
        {displayedCheck.options.map((o, i) => (
          <label
            key={o.id}
            className={`assessment-option ${(attempt?.selected || draft.selected) === o.id ? 'is-selected' : ''} ${marksBest && o.correct ? 'is-best' : ''}`}
          >
            <input
              type="radio"
              name={check.id}
              value={o.id}
              checked={(attempt?.selected || draft.selected) === o.id}
              onChange={() => setDraft({ selected: o.id })}
            />
            <span className="option-letter" aria-hidden="true">
              {String.fromCharCode(65 + i)}
            </span>
            <span>
              {/* Only some published options end with a full stop, which hinted at the answer. */}
              {o.label.replace(/\.$/, '')}
              {marksBest && o.correct && (
                <strong className="best-mark">
                  <Check size={16} aria-hidden="true" /> Best answer
                </strong>
              )}
            </span>
          </label>
        ))}
      </fieldset>
        {!attempt && !!wordsUsed.length && (
          <div className="question-words">
            <h3>Words used here</h3>
            <dl>
            {wordsUsed.map(({ word, means }) => (
              <div key={word}>
                <dt>{word}</dt>
                <dd>{means}</dd>
              </div>
            ))}
            </dl>
          </div>
        )}
      {!attempt ? (
        <>
          <div className="assessment-tools">
            <label>
              <input
                type="checkbox"
                checked={draft.guess}
                onChange={(e) => setDraft({ guess: e.target.checked })}
              />
              I’m guessing or uncertain
            </label>
            <button
              className="text-button"
              onClick={() => setDraft({ hintUsed: true })}
              disabled={draft.hintUsed}
            >
              Show a hint
            </button>
          </div>
          {draft.hintUsed && <p className="assessment-hint">{spoken?.hints?.[kind] || check.hint}</p>}
          <button
            className="course-primary"
            disabled={!chosen}
            onClick={() => {
              checking.current = true;
              setState((s) =>
                recordCourseAnswer(
                  s,
                  unit.id,
                  check,
                  kind,
                  unit.releaseId,
                  Date.now(),
                  crypto.randomUUID(),
                ),
              );
            }}
          >
            Check my reasoning
            <ArrowRight size={18} />
          </button>
        </>
      ) : (
        <output
          ref={feedback}
          tabIndex={-1}
          className={`assessment-feedback ${attempt.correct ? 'is-correct' : 'needs-repair'}`}
        >
          <h3>
            <span className="feedback-mark" aria-hidden="true">
              {attempt.correct ? <Check size={20} /> : <RotateCcw size={18} />}
            </span>
            {attempt.correct
              ? 'Yes, the facts support that.'
              : 'Not this one. Here is why.'}
          </h3>
          <p>{(chosen && spoken?.why?.[kind]?.[chosen.id]) || chosen?.feedback}</p>
          {(attempt.outcomeViewed || attempt.guess || attempt.hintUsed) && (
            <p>
              {[
                attempt.outcomeViewed && 'Explanation read first',
                attempt.hintUsed && 'Hint used',
                attempt.guess && 'Uncertainty recorded',
              ]
                .filter(Boolean)
                .join(' · ')}
              {'. This lesson stays in your review list.'}
            </p>
          )}
          {!attempt.correct && !marksBest && (
            <p>
              The best answer stays hidden, so you can try again from memory.
            </p>
          )}
        </output>
      )}
      {attempt && (
        <AnswerPicture
          unit={unit}
          repairStateId={step || undefined}
          uncover={uncover}
          state={state}
        />
      )}
      {attempt && (
        <div className="feedback-actions">
        <button
          className={explains && !(next && attempt.correct) ? 'course-primary' : undefined}
          onClick={() => onRepair(step || chosen?.repairStateId || '')}
        >
          {!explained
            ? 'See the explanation'
            : step
              ? 'Show me in the explanation'
              : 'Go over the explanation'}
        </button>
        {next && (
          <a
            className={`next-lesson ${attempt.correct ? 'course-primary' : ''}`}
            href={unitLink(next.id)}
          >
            {next.objectiveIds[0] ? `Next lesson: ${next.objectiveIds[0]}` : 'Next case'}
            <span className="wide-label">{next.title}</span>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        )}
        {onNext && (
          <button
            className={explains ? undefined : 'course-primary'}
            onClick={onNext}
          >
            {kind === 'prediction'
              ? 'Try the changed case'
              : 'Go to review'}
            <ArrowRight size={18} />
          </button>
        )}
      </div>
      )}
      <details className="assessment-scope">
        <summary>What this question checks</summary>
        <ul>
          {check.conceptIds.map((id) => (
            <li key={id}>
              {!attempt ? (
                unit.concepts.find((c) => c.id === id)?.label || pretty(id)
              ) : (
              <a
                href={
                  unit.id.startsWith('cross-')
                    ? unitLink(unit.id, 'understand')
                    : `${unitLink(unit.id, 'understand')}/${id}`
                }
                onClick={
                  unit.id.startsWith('cross-')
                    ? (event) => {
                        event.preventDefault();
                        document
                          .getElementById('connection-source-ideas')
                          ?.scrollIntoView();
                      }
                    : undefined
                }
              >
                {unit.concepts.find((c) => c.id === id)?.label || pretty(id)}
              </a>
              )}
            </li>
          ))}
        </ul>
        <p>
          One response is evidence about this case; it does not establish
          mastery of the whole unit.
        </p>
      </details>
    </section>
  );
}
/** Show the relevant step beside feedback, unless it would reveal an unanswered check. */
function AnswerPicture({
  unit,
  repairStateId,
  state,
  uncover,
}: {
  unit: CourseUnit;
  repairStateId?: string;
  state: LearnerState;
  uncover: (part: Element) => void;
}) {
  // Details open under the picture, which can be off screen on a phone.
  const inspect = useCallback(
    (part: Element) => {
      const details = part.closest('.stage-shell')?.querySelector('.stage-inspector');
      if (details) uncover(details);
    },
    [uncover],
  );
  const model = unit.teaching;
  const position = state.units[unit.id];
  if (!model || !position || !repairStateId || !pictureIsSafe(position, model, repairStateId))
    return null;
  const { step, variant: variantId } = repairPosition(model, repairStateId);
  const variant = model.variants?.find((v) => v.id === variantId);
  const frame = (variant?.states || model.states)[step];
  const near = closeUp(effectiveTeaching(model, variant), frame);
  return (
    <div className="answer-picture" data-step={frame.id}>
      <h4>In the picture</h4>
      <VisualStage model={near.model} state={near.state} onInspect={inspect} />
    </div>
  );
}
function UnitReview({
  unit,
  guide,
  next,
  chooseAnother,
  state,
  setState,
  now,
  mapLink,
  onRepair,
}: {
  unit: CourseUnit;
  guide: LessonGuide | null;
  next?: LessonLink;
  chooseAnother: boolean;
  state: LearnerState;
  setState: Setter;
  now: number;
  /** The way back to the memory map, for lessons that have one. */
  mapLink?: ReactNode;
  onRepair: (id: string) => void;
}) {
  const [noteOpen, setNoteOpen] = useState(!!state.units[unit.id]?.note);
  const model = unit.teaching!,
    attempts = state.attempts.filter((a) => a.unitId === unit.id),
    review = state.reviews[unit.id],
    questionCount = new Set(attempts.map((a) => a.questionId)).size,
    repairCount = attempts.filter(
      (a) => !a.correct || a.guess || a.hintUsed || a.outcomeViewed,
    ).length;
  const submitted =
    state.units[unit.id]?.checks[model.retry.id]?.submittedAttemptId;
  // An answer from an earlier visit must not be on show when the review comes round again.
  const [earlier] = useState(submitted);
  const due = !!review && (review.needsReview || review.dueAt <= now);
  const comeBack = due && !!submitted && submitted === earlier;
  const page = useRef<HTMLDivElement>(null);
  const answerAgain = () => {
    // The blank question starts above this button.
    requestAnimationFrame(() =>
      page.current?.querySelector('.assessment')?.scrollIntoView({ block: 'start' }),
    );
    setState((s) => {
      const pos = s.units[unit.id];
      return {
        ...s,
        units: {
          ...s.units,
          [unit.id]: {
            ...pos,
            checks: { ...pos.checks, [model.retry.id]: emptyDraft() },
          },
        },
      };
    });
  };
  return (
    <div className="unit-review" ref={page}>
      <h2>Check what stayed with you</h2>
      {mapLink}
      <div className="review-evidence">
        <h3>Your evidence for this unit</h3>
        <p>
          {attempts.length
            ? `${questionCount} distinct ${questionCount === 1 ? 'question' : 'questions'} attempted. ${repairCount} ${repairCount === 1 ? 'response' : 'responses'} included a mistake, uncertainty, or assistance.`
            : 'No answers recorded yet. Reading and stepping are saved separately from practice evidence.'}
        </p>
        <p>
          {!review
            ? 'Your first answer in this lesson starts your review schedule.'
            : due
              ? 'Ready to review now. Answer the question below before you look back.'
              : `Next review: ${new Date(review.dueAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}. You can practice earlier.`}
        </p>
      </div>
      <details
        className="course-note-disclosure"
        open={noteOpen}
        onToggle={(event) => setNoteOpen(event.currentTarget.open)}
      >
        <summary>
          Your notes{state.units[unit.id]?.note ? ' · saved note' : ''}
        </summary>
        <label className="course-note">
          Explain the idea in your own words
          <textarea
            maxLength={4000}
            value={state.units[unit.id]?.note || ''}
            onChange={(e) =>
              setState((s) => ({
                ...s,
                units: {
                  ...s.units,
                  [unit.id]: {
                    ...(s.units[unit.id] || newPosition(Date.now())),
                    note: e.target.value,
                  },
                },
              }))
            }
            placeholder="Which fact controls the decision? What would change your answer?"
          />
        </label>
      </details>
      {comeBack ? (
        <div className="review-again">
          <h3>Time to try this one again</h3>
          <p>
            Your earlier answer is saved below. See if you can answer from
            memory.
          </p>
          <button className="course-primary" onClick={answerAgain}>
            Answer it again
            <ArrowRight size={18} />
          </button>
        </div>
      ) : (
        <>
          <Assessment
            unit={unit}
            guide={guide}
            check={model.retry}
            kind="retry"
            state={state}
            setState={setState}
            onRepair={onRepair}
            next={submitted && !comeBack ? next : undefined}
          />
          {submitted && (
            <button className="review-repeat" onClick={answerAgain}>
              <RotateCcw size={17} aria-hidden="true" />
              Answer it again
            </button>
          )}
        </>
      )}
      {/* The takeaway can answer the question above, so it waits for the learner's own answer. */}
      {submitted && !comeBack && (
        <>
          <h3 className="review-remember">Worth remembering</h3>
          <p className="review-takeaway">{model.takeaway}</p>
        </>
      )}
      {next && !(submitted && !comeBack) && (
        <a className="next-lesson" href={unitLink(next.id)}>
          {next.objectiveIds[0] ? `Next lesson: ${next.objectiveIds[0]}` : 'Next case:'}{' '}
          {next.title}
          <ArrowRight size={18} aria-hidden="true" />
        </a>
      )}
      {chooseAnother && (
        <a className="next-lesson" href="#/curriculum">
          Choose another lesson
          <ArrowRight size={18} aria-hidden="true" />
        </a>
      )}
      <details className="course-reference">
        <summary>Inspect your saved attempts</summary>
        {attempts.map((a) => (
          <article className="saved-attempt" key={a.id}>
            <h3>{a.snapshot.prompt}</h3>
            <p>
              Your answer:{' '}
              {a.snapshot.options.find((o) => o.id === a.selected)?.label}
            </p>
            <p>
              {a.correct ? 'Supported' : 'Needs repair'} ·{' '}
              {a.guess ? 'Uncertain' : 'No uncertainty flag'} ·{' '}
              {a.hintUsed ? 'Hint used' : 'No hint used'}
              {a.outcomeViewed
                ? ' · Assisted: outcome or explanation viewed before answer'
                : ''}
            </p>
            <small title={`Lesson version ${a.releaseId}`}>
              {new Date(a.at).toLocaleString()}
            </small>
          </article>
        ))}
      </details>
    </div>
  );
}
function Settings({ state, setState }: { state: LearnerState; setState: Setter }) {
  return (
    <>
      <div className="course-page-heading"><h1>Settings</h1></div>
      <section className="settings-section">
        <h2>Make the pace yours</h2>
        <div className="preference-fields">
          <label>
            Experience
            <select
              value={state.preferences.experience}
              onChange={(e) =>
                setState((s) => ({
                  ...s,
                  preferences: {
                    ...s.preferences,
                    experience: e.target.value as 'new' | 'experienced',
                  },
                }))
              }
            >
              <option value="new">New to this material</option>
              <option value="experienced">Returning / experienced</option>
            </select>
          </label>
          <label>
            Explanation pace
            <select
              value={state.preferences.pace}
              onChange={(e) =>
                setState((s) => ({
                  ...s,
                  preferences: {
                    ...s.preferences,
                    pace: e.target.value as 'step' | 'slow',
                  },
                }))
              }
            >
              <option value="step">Standard</option>
              <option value="slow">Slow</option>
            </select>
          </label>
          <label>
            Appearance
            <select
              value={state.preferences.theme}
              onChange={(e) =>
                setState((s) => ({
                  ...s,
                  preferences: {
                    ...s.preferences,
                    theme: e.target.value as 'light' | 'dark',
                  },
                }))
              }
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label className="checkbox-preference">
            <input
              type="checkbox"
              checked={state.preferences.reducedMotion}
              onChange={(e) =>
                setState((s) => ({
                  ...s,
                  preferences: {
                    ...s.preferences,
                    reducedMotion: e.target.checked,
                  },
                }))
              }
            />
            Use manual steps with reduced motion
          </label>
        </div>
        <p>
          Changing these preferences preserves your position and answers. Every
          lesson starts paused.
        </p>
      </section>
    </>
  );
}

function Connections({
  manifest,
  state,
  now,
}: {
  manifest: CourseManifest;
  state: LearnerState;
  now: number;
}) {
  const [active, setActive] = useState<string | null>(null);
  const statuses = unitStatuses(state, manifest, now);
  const [index, setIndex] = useState<ConnectionIndex | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadConnectionsIndex(manifest, controller.signal)
      .then(setIndex)
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      });
    return () => controller.abort();
  }, [manifest, reload]);
  return (
    <>
      <div className="course-page-heading">
        <h1>Connections</h1>
        <p>
          Real problems cross subjects. Each case here joins two or more
          lessons, so it works best after you have done those.
        </p>
      </div>
      {error ? (
        <div className="course-notice" role="alert">
          <p>{error} Your saved work is untouched.</p>
          <button onClick={() => window.location.reload()}>
            Reload course outline
          </button>
          <button
            onClick={() => {
              setError('');
              setReload((n) => n + 1);
            }}
          >
            Try cases again
          </button>
        </div>
      ) : !index ? (
        <output>Opening the linked cases…</output>
      ) : (
        <>
          <section className="connections-map" aria-label="Where the cases meet">
            <CourseMap
              manifest={manifest}
              statuses={statuses}
              cases={index.cases}
              activeCase={active}
              onCase={setActive}
            />
            <StationLegend />
          </section>
          <div className="connection-list">
            {index.cases.map((c) => (
              <a
                href={unitLink(c.id)}
                key={c.id}
                className={`connection-card ${active === c.id ? 'is-lit' : ''}`}
                onMouseEnter={() => setActive(c.id)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(c.id)}
                onBlur={() => setActive(null)}
              >
                <UnitGlyph id={c.id} />
                <div>
                  <span className="case-lines">
                    {Array.from(
                      new Set(
                        c.unitIds.map(
                          (id) =>
                            manifest.units.find((unit) => unit.id === id)
                              ?.domainId,
                        ),
                      ),
                    )
                      .filter((id) => id !== undefined)
                      .sort((a, b) => a - b)
                      .map((id) => (
                        <span key={id} className={`line-bullet line-${id}`}>
                          <span className="sr-only">Domain </span>
                          {id}
                        </span>
                      ))}
                  </span>
                  <h2>{c.title}</h2>
                  {state.units[c.id] && (
                    <small>{lessonFinished(state, c.id) ? 'Completed once' : 'In progress'}</small>
                  )}
                </div>
              </a>
            ))}
          </div>
          <details className="course-reference">
            <summary>
              {index.referenceRelationships.length} reference connections
            </summary>
            <p>
              These dependencies provide context. They are not developed into
              teaching cases and do not count as practiced relationships.
            </p>
            {index.referenceRelationships.map((r) => (
              <article className="concept-reference" key={r.id}>
                <h3>
                  {r.fromObjectiveId.replace(
                    /^d(\d)-o0?/,
                    'Domain $1 · objective ',
                  )}{' '}
                  →{' '}
                  {r.toObjectiveId.replace(
                    /^d(\d)-o0?/,
                    'Domain $1 · objective ',
                  )}
                </h3>
                <p>{r.rationale}</p>
                <div className="reference-unit-links">
                  {manifest.units
                    .filter(
                      (u) =>
                        u.id.startsWith(r.fromObjectiveId + '-') ||
                        u.id.startsWith(r.toObjectiveId + '-'),
                    )
                    .map((u) => (
                      <a href={unitLink(u.id)} key={u.id}>
                        {u.title}
                      </a>
                    ))}
                </div>
              </article>
            ))}
          </details>
        </>
      )}
    </>
  );
}

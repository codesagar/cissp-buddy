import { useMemo } from 'react';
import { ArrowRight, History } from 'lucide-react';
import type { ConnectionDetail, CourseManifest } from '../lib/course/types';
import type { LearnerState } from '../lib/course/learner-state';
import { dueUnits, lessonFinished, recommendCourseUnit } from '../lib/course/learner-state';
import { unitStatuses } from '../lib/course/unit-status';
import { connectionCases } from '../lib/course/connection-cases';
import { CourseLearningEvidence } from './course-learning-evidence';
import { CourseMap, StationLegend } from './course-map';
import { UnitGlyph } from './diagram-glyph';

export function CourseToday({
  manifest,
  state,
  now,
  connection,
  connectionError = '',
  retryConnection,
}: {
  manifest: CourseManifest;
  state: LearnerState;
  now: number;
  connection?: ConnectionDetail | null;
  connectionError?: string;
  retryConnection?: () => void;
}) {
  // A finished lesson hands over to the next one instead of asking to be resumed.
  const openId =
    state.lastUnitId && !lessonFinished(state, state.lastUnitId)
      ? state.lastUnitId
      : undefined;
  const resumedUnit = manifest.units.find((unit) => unit.id === openId);
  const crossResume = openId?.startsWith('cross-');
  const resumedConnection =
    crossResume && connection?.id === openId ? connection : null;
  const recommendation = recommendCourseUnit(state, manifest);
  const next =
    resumedUnit ||
    (resumedConnection
      ? {
          id: resumedConnection.id,
          title: resumedConnection.title,
          outcome: resumedConnection.model.scenario,
          estimatedMinutes: 15,
          domainId: 0,
        }
      : crossResume
        ? null
        : recommendation?.unit || manifest.units[0]);
  const resuming = !!(resumedUnit || resumedConnection);
  // A lesson opens with its memory map. Resuming leads to the part that was open last.
  const part = resuming ? state.units[next!.id]?.stage : undefined;
  const started = state.attempts.length > 0;
  const due = dueUnits(state, now);
  const statuses = useMemo(
    () => unitStatuses(state, manifest, now),
    [state, manifest, now],
  );
  const domain = manifest.domains.find((d) => d.id === next?.domainId);
  const other =
    resuming && recommendation && recommendation.unit.id !== next?.id
      ? recommendation
      : null;
  return (
    <>
      <div className="course-page-heading">
        <h1>Today</h1>
      </div>
      {next ? (
        <section
          className={`today-feature line-${next.domainId}`}
          aria-label={resuming ? 'Resume learning' : started ? 'Next lesson' : 'Start learning'}
        >
          <div className="today-words">
            <span className="course-meta">
              {domain && <span className="line-bullet">{domain.id}</span>}
              {domain && 'objectiveIds' in next
                ? `${next.objectiveIds[0]} ${domain.short}`
                : 'Cross-domain case'}{' '}
              ·{' '}
              {next.estimatedMinutes} min
            </span>
            <h2>{next.title}</h2>
            <p className={resuming ? 'today-preview' : undefined}>
              {next.outcome}
            </p>
            {!resuming && recommendation && (
              <p className="recommendation-reason">{recommendation.reason}</p>
            )}
            <a className="course-primary" href={`#/unit/${next.id}${part && part !== 'understand' ? `/${part}` : ''}`}>
              {resuming ? 'Resume learning' : started ? 'Start next lesson' : 'Start learning'}{' '}
              <ArrowRight size={18} />
            </a>
          </div>
          <UnitGlyph id={next.id} className="today-glyph" />
        </section>
      ) : (
        <section
          className="course-notice"
          aria-label="Resume cross-domain case"
        >
          {connectionError ? (
            <>
              <p>{connectionError} Your saved place is unchanged.</p>
              <button className="course-primary" onClick={retryConnection}>
                Try loading your case again
              </button>
              <a href={`#/unit/${state.lastUnitId}`}>Open saved case</a>
            </>
          ) : (
            <output>Opening your saved cross-domain case…</output>
          )}
        </section>
      )}
      {(!!due.length || other) && (
        <div className="today-side">
          {!!due.length && (
            <a className="today-card today-due" href="#/practice">
              <span className="today-due-count">{due.length}</span>
              <span>
                <strong>
                  {due.length === 1 ? 'unit' : 'units'} ready to review
                </strong>
                <small>
                  <History size={15} aria-hidden="true" /> Oldest first
                </small>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </a>
          )}
          {other && (
            <a
              className={`today-card line-${other.unit.domainId}`}
              href={`#/unit/${other.unit.id}`}
            >
              <UnitGlyph id={other.unit.id} />
              <span>
                <small>Next unanswered unit</small>
                <strong>{other.unit.title}</strong>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
      <section className="today-map" aria-labelledby="course-map-title">
        <div className="section-heading">
          <h2 id="course-map-title">Your course map</h2>
          <CourseLearningEvidence
            manifest={manifest}
            state={state}
            now={now}
            compact
          />
        </div>
        <CourseMap
          manifest={manifest}
          statuses={statuses}
          currentId={next?.id}
          cases={connectionCases(manifest)}
        />
        <StationLegend />
      </section>
    </>
  );
}

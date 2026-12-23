'use client';
/* eslint-disable jsx-a11y/prefer-tag-over-role -- The map is an inline SVG of links; no HTML element can group SVG content. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { ConnectionSummary, CourseManifest } from '../lib/course/types';
import { statusLabels } from '../lib/course/unit-status';
import type { UnitStatus } from '../lib/course/unit-status';
import { UnitGlyph } from './diagram-glyph';

/** Status is drawn as shape as well as fill, so color is never the only cue. */
export function StationMark({ status, x = 12, y = 12, r = 9 }: { status: UnitStatus; x?: number; y?: number; r?: number }) {
  return (
    <g className={`station station-${status}`} transform={`translate(${x} ${y})`}>
      <circle r={r} />
      {status === 'visited' && <circle className="station-dot" r={r * 0.36} />}
      {status === 'answered' && <path className="station-half" d={`M0 ${-r + 1.5}A${r - 1.5} ${r - 1.5} 0 0 1 0 ${r - 1.5}Z`} />}
      {status === 'supported' && <path className="station-tick" d={`M${-r * 0.42} ${r * 0.04}L${-r * 0.08} ${r * 0.38}L${r * 0.46} ${-r * 0.34}`} />}
      {status === 'due' && <path className="station-due" d={`M0 ${-r * 0.5}V${r * 0.12}M0 ${r * 0.46}V${r * 0.5}`} />}
    </g>
  );
}
export function StatusIcon({ status, size = 20 }: { status: UnitStatus; size?: number }) {
  return (
    <svg className="status-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <StationMark status={status} />
    </svg>
  );
}
export function StationLegend() {
  return (
    <ul className="station-legend" aria-label="Station symbols">
      {(Object.keys(statusLabels) as UnitStatus[]).map((status) => (
        <li key={status}>
          <StatusIcon status={status} /> {statusLabels[status]}
        </li>
      ))}
    </ul>
  );
}
const LEFT = 224,
  TOP = 30,
  ROW = 54;
type Point = { x: number; y: number };

export function CourseMap({
  manifest,
  statuses,
  currentId,
  cases = [],
  activeCase,
  onCase,
  initialWidth = 1120,
}: {
  manifest: CourseManifest;
  statuses: Map<string, UnitStatus>;
  currentId?: string | null;
  cases?: ConnectionSummary[];
  activeCase?: string | null;
  onCase?: (id: string | null) => void;
  initialWidth?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initialWidth);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const lines = useMemo(
    () =>
      manifest.domains.map((domain) => ({
        domain,
        units: manifest.units.filter((u) => u.domainId === domain.id),
      })),
    [manifest],
  );
  const longest = Math.max(2, ...lines.map((l) => l.units.length));
  const step = Math.min(50, (width - LEFT - 26) / (longest - 1));
  const compact = step < 25;
  const points = useMemo(() => {
    const map = new Map<string, Point>();
    lines.forEach((line, row) =>
      line.units.forEach((u, i) =>
        map.set(u.id, { x: LEFT + i * step, y: TOP + row * ROW }),
      ),
    );
    return map;
  }, [lines, step]);
  const stationsOf = (entry: ConnectionSummary) =>
    entry.unitIds
      .flatMap((id) => (points.has(id) ? [points.get(id)!] : []))
      .sort((a, b) => a.y - b.y || a.x - b.x);
  const active = cases.find((c) => c.id === activeCase);
  const interchange = new Set(cases.flatMap((c) => c.unitIds));
  const lit = new Set(active?.unitIds);
  // One tab stop per line; arrow keys travel along it.
  const travel = (event: KeyboardEvent<Element>, unitIndex: number, count: number) => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!move) return;
    const next = unitIndex + move;
    if (next < 0 || next >= count) return;
    event.preventDefault();
    const stops = event.currentTarget
      .closest('[data-line]')
      ?.querySelectorAll<HTMLElement | SVGElement>('[data-station]');
    stops?.[next]?.focus();
  };
  const station = (id: string, title: string) => {
    const status = statuses.get(id) || 'new';
    return {
      status,
      label: `${title}. ${statusLabels[status]}${id === currentId ? '. Your current unit' : ''}`,
    };
  };
  if (compact)
    return (
      <div className="course-map is-compact" ref={host}>
        {lines.map(({ domain, units }) => (
          <section className={`map-line line-${domain.id}`} key={domain.id} data-line>
            <a className="map-line-name" href={`#/domain/${domain.id}`}>
              <span className="line-bullet">{domain.id}</span>
              {domain.short}
              <small>{units.length} units</small>
            </a>
            <div className="map-line-stops">
              {units.map((u, i) => {
                const { status, label } = station(u.id, u.title);
                return (
                  <a
                    key={u.id}
                    href={`#/unit/${u.id}`}
                    data-station
                    tabIndex={i ? -1 : 0}
                    aria-label={label}
                    aria-current={u.id === currentId ? 'location' : undefined}
                    className={lit.has(u.id) ? 'is-lit' : undefined}
                    onKeyDown={(e) => travel(e, i, units.length)}
                  >
                    <StatusIcon status={status} size={26} />
                  </a>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    );
  const height = TOP + (lines.length - 1) * ROW + 34;
  const tip = shown ? manifest.units.find((u) => u.id === shown) : undefined;
  const tipPoint = shown ? points.get(shown) : undefined;
  const curve = (stops: Point[]) =>
    stops
      .map((p, i) => {
        if (!i) return `M${p.x} ${p.y}`;
        const q = stops[i - 1];
        if (q.y === p.y) return `Q${(p.x + q.x) / 2} ${p.y + 30} ${p.x} ${p.y}`;
        const half = (p.y - q.y) / 2;
        return `C${q.x} ${q.y + half} ${p.x} ${p.y - half} ${p.x} ${p.y}`;
      })
      .join('');
  return (
    <div
      className={`course-map ${active ? 'has-case' : ''}`}
      ref={host}
      onMouseLeave={() => setShown(null)}
    >
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-label="Course map: eight domain lines with one station per unit" role="group">
        <g className="map-interchanges" aria-hidden="true">
          {cases.map((c) => (
            <path
              key={c.id}
              d={curve(stationsOf(c))}
              className={c.id === activeCase ? 'is-lit' : ''}
              onMouseEnter={() => onCase?.(c.id)}
            />
          ))}
        </g>
        {lines.map(({ domain, units }, row) => {
          const y = TOP + row * ROW;
          return (
            <g key={domain.id} className={`line-${domain.id}`} data-line>
              <a href={`#/domain/${domain.id}`} className="map-line-link" aria-label={`Domain ${domain.id}: ${domain.name}, ${units.length} units`}>
                <rect x={0} y={y - 20} width={LEFT - 34} height={40} rx={20} className="map-line-hit" />
                <circle cx={16} cy={y} r={14} className="map-bullet" />
                <text x={16} y={y + 5.5} textAnchor="middle" className="map-bullet-text">{domain.id}</text>
                <text x={40} y={y + 5} className="map-line-text">{domain.short}</text>
              </a>
              <path className="map-track" d={`M${LEFT} ${y}H${LEFT + Math.max(0, units.length - 1) * step}`} />
              {units.map((u, i) => {
                const { status, label } = station(u.id, u.title);
                const x = LEFT + i * step;
                const current = u.id === currentId;
                return (
                  <a
                    key={u.id}
                    href={`#/unit/${u.id}`}
                    data-station
                    tabIndex={i ? -1 : 0}
                    aria-label={label}
                    aria-current={current ? 'location' : undefined}
                    className={`map-station ${lit.has(u.id) ? 'is-lit' : ''} ${interchange.has(u.id) ? 'is-interchange' : ''}`}
                    onMouseEnter={() => setShown(u.id)}
                    onFocus={() => setShown(u.id)}
                    onBlur={() => setShown(null)}
                    onKeyDown={(e) => travel(e, i, units.length)}
                  >
                    <rect x={x - step / 2} y={y - ROW / 2} width={step} height={ROW} fill="transparent" />
                    {current && <circle className="map-here" cx={x} cy={y} r={16} />}
                    {lit.has(u.id) && <circle className="map-lit" cx={x} cy={y} r={15} />}
                    <StationMark status={status} x={x} y={y} r={9.5} />
                  </a>
                );
              })}
            </g>
          );
        })}
      </svg>
      {tip && tipPoint && (
        <div
          className={`map-tip line-${tip.domainId}`}
          aria-hidden="true"
          style={{
            left: Math.max(0, Math.min(width - 290, tipPoint.x - 145)),
            ...(tipPoint.y > height / 2
              ? { bottom: height - tipPoint.y + 22 }
              : { top: tipPoint.y + 22 }),
          }}
        >
          <UnitGlyph id={tip.id} />
          <div>
            <strong>{tip.title}</strong>
            <span>
              <StatusIcon status={statuses.get(tip.id) || 'new'} size={18} />
              {statusLabels[statuses.get(tip.id) || 'new']} · {tip.estimatedMinutes} min
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

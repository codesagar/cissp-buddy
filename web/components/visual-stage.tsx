'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MousePointerClick, X } from 'lucide-react';
import { gridLayout, routeEdges, spreadBadges } from '../lib/course/stage-layout';
import type { Box } from '../lib/course/stage-layout';
import { wrapLabel } from '../lib/course/wrap-label';
import { nodeIcon } from '../lib/course/node-icon';
import type { TeachingModel, TeachingState } from '../lib/course/types';
import { NodeIcon } from './node-icon';

type Selection = { kind: 'node' | 'edge'; key: string } | null;
const kindNames = {
  flow: 'Leads to',
  dependency: 'Depends on',
  evidence: 'Evidence for',
  blocked: 'Blocked path',
};
/** Short states fit on a card; longer ones stay in the step panel and inspector. */
/** A card has room for a short status only; longer ones appear with the caption. */
export const cardStatus = (text?: string) => (text && text.length <= 44 ? text : '');

export function stageGeometry(
  model: Pick<TeachingModel, 'nodes' | 'edges' | 'lanes'>,
  width: number,
  statuses: Record<string, string> = {},
  extraGap = 0,
) {
  const wide = gridLayout(model);
  // Columns too slim to leave room for an arrow switch to the stacked layout.
  const narrow = width < 620 || (width - 44) / wide.cols < 190;
  const grid = narrow ? gridLayout(model, true) : wide;
  const pad = narrow ? 10 : 22;
  const laneTitle = (id: string) =>
    model.lanes?.find((l) => l.id === id)?.label || '';
  const colW = (width - pad * 2) / grid.cols;
  const cardW = Math.min(narrow ? 168 : 212, narrow ? colW - 14 : Math.max(150, colW * 0.74));
  // Slim cards put the pictogram above the label so words are not squeezed.
  const stacked = narrow || cardW < 184;
  const characters = Math.max(9, Math.floor((cardW - (stacked ? 28 : 74)) / 8.1));
  const cardH = Math.max(
    stacked ? 96 : 70,
    ...model.nodes.map(
      (n) =>
        wrapLabel(n.label, characters).length * 20 +
        (cardStatus(statuses[n.id])
          ? wrapLabel(cardStatus(statuses[n.id]), Math.floor((cardW - 24) / 6.8)).length * 17 + 8
          : 0) +
        (stacked ? 66 : 28),
    ),
  );
  const chipW = narrow ? 144 : Math.max(132, Math.min(176, colW - 10));
  const chipH = (label: string) =>
    wrapLabel(label, Math.floor((chipW - 24) / 7.9)).length * 17 + 18;
  const tallest = Math.max(40, ...model.edges.map((e) => chipH(e.label)));
  const gapY = Math.min(narrow ? 150 : 128, tallest + 34) + extraGap;
  const laneHead =
    grid.laneAxis === 'col'
      ? 22 +
        Math.max(
          ...grid.lanes.map(
            (l) => wrapLabel(laneTitle(l.id), Math.floor((colW - 24) / 7.6)).length * 19,
          ),
        )
      : grid.laneAxis === 'row'
        ? 38
        : 0;
  // Row lanes repeat their heading, so each band pushes the next one down.
  const top = (row: number) => {
    const bands =
      grid.laneAxis === 'row' ? grid.lanes.filter((l) => l.from <= row).length : 1;
    return pad + laneHead * bands + row * (cardH + gapY);
  };
  const boxes = new Map<string, Box>(
    model.nodes.map((n) => {
      const { col, row } = grid.cells.get(n.id)!;
      return [
        n.id,
        { x: pad + col * colW + (colW - cardW) / 2, y: top(row), w: cardW, h: cardH },
      ];
    }),
  );
  const height = top(grid.rows - 1) + cardH + pad + (narrow ? 12 : 26);
  const lanes = grid.lanes.map((l) => ({
    ...l,
    label: laneTitle(l.id),
    box:
      grid.laneAxis === 'col'
        ? { x: pad + l.from * colW + 5, y: 6, w: colW - 10, h: height - 12 }
        : {
            x: 4,
            y: top(l.from) - laneHead + 2,
            w: width - 8,
            h: top(l.to) + cardH + 14 - (top(l.from) - laneHead),
          },
  }));
  return { narrow, stacked, height, laneHead, boxes, lanes, chipW, chipH, routes: spreadBadges(routeEdges(model.edges, boxes)) };
}
type Geometry = ReturnType<typeof stageGeometry>;
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const touched = (box: Box, route: Geometry['routes'][number]) =>
  route
    ? route.samples.filter(
        (p) => p.x > box.x && p.x < box.x + box.w && p.y > box.y && p.y < box.y + box.h,
      ).length
    : 0;
/** A label lying on or beside somebody else's arrow would teach the wrong relationship. */
export const misleads = (chip: Box, i: number, routes: Geometry['routes']) => {
  const own = touched(chip, routes[i]);
  const near = { x: chip.x - 8, y: chip.y - 8, w: chip.w + 16, h: chip.h + 16 };
  if (routes.some((r, j) => j !== i && touched(own ? chip : near, r) > own)) return true;
  const middle = routes[i]?.middle;
  if (own || !middle) return false;
  const far = Math.hypot(
    Math.max(chip.x - middle.x, 0, middle.x - chip.x - chip.w),
    Math.max(chip.y - middle.y, 0, middle.y - chip.y - chip.h),
  );
  return far > 62;
};
/** Put each visible relation label beside its own arrow, clear of cards and other labels. */
export function placeChips(
  geometry: Geometry,
  edges: TeachingModel['edges'],
  shown: number[],
  width: number,
) {
  const placed = new Map<number, Box>();
  const place = (i: number) => {
    const route = geometry.routes[i];
    if (!route) return;
    const w = geometry.chipW,
      h = geometry.chipH(edges[i].label);
    let best: Box | null = null,
      score = Infinity;
    for (const at of [10, 8, 12, 6, 14, 4, 16])
      for (const dy of [0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, -1.5, 2.1, -2.1])
        for (const dx of [0, 0.2, -0.2, 0.35, -0.35, 0.6, -0.6, 0.85, -0.85]) {
          const p = route.samples[at];
          const box = {
            x: Math.max(4, Math.min(width - w - 4, p.x + dx * w - w / 2)),
            y: Math.max(4, Math.min(geometry.height - h - 4, p.y + dy * h - h / 2)),
            w,
            h,
          };
          let s = Math.hypot(dx * w, dy * h) * 1.4 + Math.abs(at - 10) * 3;
          for (const card of geometry.boxes.values()) s += overlap(box, card) * 6;
          for (const lane of geometry.lanes)
            s += overlap(box, { ...lane.box, h: geometry.laneHead }) * 4;
          geometry.routes.forEach((r, j) => {
            if (r && j !== i) s += touched(box, r) * 55;
            if (r && !shown.includes(j))
              s += overlap(box, { x: r.middle.x - 14, y: r.middle.y - 14, w: 28, h: 28 });
          });
          for (const [j, other] of placed)
            if (j !== i)
              s += overlap(box, { x: other.x - 5, y: other.y - 5, w: w + 10, h: other.h + 10 }) * 6;
          if (s < score) {
            score = s;
            best = box;
          }
        }
    if (best) placed.set(i, best);
  };
  // Later passes let earlier labels move aside for the ones placed after them.
  for (let pass = 0; pass < 4; pass++) shown.forEach(place);
  // With no honest place left, the arrow keeps its number and the key spells the relation out.
  for (const [i, box] of placed)
    if (misleads(box, i, geometry.routes)) placed.delete(i);
  return placed;
}

/** Where a label that had to move aside should be tied back to its arrow. */
function leader(chip: Box, arrow: { x: number; y: number }) {
  const x = Math.max(chip.x, Math.min(chip.x + chip.w, arrow.x)),
    y = Math.max(chip.y, Math.min(chip.y + chip.h, arrow.y));
  return Math.hypot(x - arrow.x, y - arrow.y) > 8 ? { x, y } : null;
}
const crowded = (chips: Map<number, Box>, cards: Iterable<Box>) => {
  const list = [...chips.values()];
  const all = [...cards];
  return list.some(
    (chip, i) =>
      all.some((card) => overlap(chip, card) > card.w * card.h * 0.06) ||
      list.slice(i + 1).some((other) => overlap(chip, other) > chip.w * chip.h * 0.06),
  );
};
/** Open the rows up only as far as this step's labels need. */
export function roomyGeometry(
  model: Pick<TeachingModel, 'nodes' | 'edges' | 'lanes'>,
  width: number,
  statuses: Record<string, string> = {},
  shown: number[] = [],
) {
  let geometry = stageGeometry(model, width, statuses);
  for (let extra = 24; extra <= 168; extra += 24) {
    if (!crowded(placeChips(geometry, model.edges, shown, width), geometry.boxes.values())) break;
    geometry = stageGeometry(model, width, statuses, extra);
  }
  return geometry;
}

/** The interactive diagram: cards are entities, numbered arrows are relationships. */
export function VisualStage({
  model,
  state,
  complete = false,
  highlight,
  initialWidth = 900,
  detailSlot,
  onInspect,
}: {
  model: TeachingModel;
  state: TeachingState;
  complete?: boolean;
  highlight?: string;
  initialWidth?: number;
  /** On small screens the details of a tapped card open here, beside the controls. */
  detailSlot?: HTMLElement | null;
  /** Called with a card or arrow once its details are on screen. */
  onInspect?: (part: Element) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initialWidth);
  // Selection belongs to one step; moving on returns to the guided view.
  const [picked, setPicked] = useState<{ step: string; selection: Selection }>({
    step: '',
    selection: null,
  });
  const selection = picked.step === state.id ? picked.selection : null;
  const select = (next: Selection) =>
    setPicked({
      step: state.id,
      selection:
        next && selection?.kind === next.kind && selection.key === next.key
          ? null
          : next,
    });
  // Measure before the first paint so the diagram never appears at the wrong width.
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    setWidth(Math.round(element.clientWidth) || initialWidth);
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [initialWidth]);
  const chosen = selection ? `${selection.kind}/${selection.key}` : '';
  useEffect(() => {
    const part = chosen && host.current?.querySelector('[aria-pressed="true"]');
    if (part) onInspect?.(part);
  }, [chosen, onInspect]);
  const statuses = state.statuses;
  const guided = useMemo(
    () => (complete ? model.edges.map((_, i) => i) : state.activeEdgeIndexes || []),
    [complete, model, state],
  );
  const geometry = useMemo(
    () => roomyGeometry(model, width, statuses, guided),
    [model, width, statuses, guided],
  );
  const activeNodes = new Set(
    complete ? model.nodes.map((n) => n.id) : state.activeNodeIds,
  );
  const pickedNode =
    selection?.kind === 'node'
      ? model.nodes.find((n) => n.id === selection.key)
      : undefined;
  const pickedEdge = selection?.kind === 'edge' ? Number(selection.key) : -1;
  // Inspecting one card shows its own relations; inspecting an arrow shows that one.
  const labelled = pickedNode
    ? model.edges.flatMap((e, i) =>
        e.from === pickedNode.id || e.to === pickedNode.id ? [i] : [],
      )
    : pickedEdge >= 0
      ? [pickedEdge]
      : guided;
  const visible = new Set(labelled);
  const chips = placeChips(geometry, model.edges, labelled, width);
  const focusNodes = pickedNode
    ? new Set([pickedNode.id, ...labelled.flatMap((i) => [model.edges[i].from, model.edges[i].to])])
    : pickedEdge >= 0
      ? new Set([model.edges[pickedEdge].from, model.edges[pickedEdge].to])
      : new Set([...activeNodes, ...labelled.flatMap((i) => [model.edges[i].from, model.edges[i].to])]);
  const names = new Map(model.nodes.map((n) => [n.id, n.label]));
  const unplaced = labelled.filter((i) => geometry.routes[i] && !chips.has(i));
  const edge = model.edges[pickedEdge];
  const detail = pickedNode ? (
    <>
      <strong>{pickedNode.label}</strong>
      <span>{pickedNode.detail}</span>
      {statuses?.[pickedNode.id] && (
        <span>
          <b>In this step:</b> {statuses[pickedNode.id]}
        </span>
      )}
    </>
  ) : edge ? (
    <>
      <strong>{kindNames[edge.kind || 'flow']}</strong>
      <span>
        {names.get(edge.from)} <b>{edge.label}</b> {names.get(edge.to)}
      </span>
    </>
  ) : null;
  return (
    <div className="stage-shell">
      <div
        className={`stage ${geometry.narrow ? 'is-narrow' : ''} ${geometry.stacked ? 'is-stacked' : ''}`}
        ref={host}
        style={{ height: geometry.height }}
      >
        {geometry.lanes.map((lane) => (
          <div
            className="stage-lane"
            key={lane.id}
            style={{ left: lane.box.x, top: lane.box.y, width: lane.box.w, height: lane.box.h }}
          >
            <span>{lane.label}</span>
          </div>
        ))}
        <svg
          className="stage-edges"
          viewBox={`0 0 ${width} ${geometry.height}`}
          width={width}
          height={geometry.height}
          aria-hidden="true"
        >
          {geometry.routes.map((route, i) => {
            if (!route) return null;
            const blocked = model.edges[i].kind === 'blocked';
            // Moving dashes only read as motion on a solid arrow with some length.
            const flows =
              (model.edges[i].kind || 'flow') === 'flow' &&
              Math.hypot(route.end.x - route.start.x, route.end.y - route.start.y) > 72;
            const chip = chips.get(i);
            const near = chip && leader(chip, route.middle);
            const degrees = (route.angle * 180) / Math.PI;
            return (
              <g
                key={i}
                className={`stage-edge edge-${model.edges[i].kind || 'flow'} ${visible.has(i) ? 'is-active' : ''}`}
              >
                {near && (
                  <line className="chip-leader" x1={near.x} y1={near.y} x2={route.middle.x} y2={route.middle.y} />
                )}
                <path className="edge-line" d={route.path} />
                {visible.has(i) && flows && <path className="edge-pulse" d={route.path} />}
                <path
                  className="edge-head"
                  d={blocked ? 'M0 -11V11' : 'M-10 -6L1 0L-10 6Z'}
                  transform={`translate(${route.end.x} ${route.end.y}) rotate(${degrees})`}
                />
              </g>
            );
          })}
        </svg>
        {model.nodes.map((node) => {
          const box = geometry.boxes.get(node.id)!;
          const status = cardStatus(statuses?.[node.id]);
          return (
            <button
              type="button"
              key={node.id}
              data-node={node.id}
              className={`stage-node ${focusNodes.has(node.id) ? 'is-active' : ''} ${highlight && node.conceptIds.includes(highlight) ? 'is-concept' : ''}`}
              aria-pressed={pickedNode?.id === node.id}
              onClick={() => select({ kind: 'node', key: node.id })}
              style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h }}
            >
              <span className="stage-node-main">
                <span className="stage-node-icon">
                  <NodeIcon name={nodeIcon(node.label)} />
                </span>
                <span className="stage-node-label">{node.label}</span>
              </span>
              {status && <span className="stage-node-status">{status}</span>}
            </button>
          );
        })}
        {model.edges.map((e, i) => {
          const chip = chips.get(i),
            route = geometry.routes[i];
          if (!route) return null;
          const label = `Relationship ${i + 1}: ${names.get(e.from)} — ${e.label} — ${names.get(e.to)}`;
          return chip ? (
            <button
              type="button"
              key={i}
              className={`stage-chip chip-${e.kind || 'flow'}`}
              aria-pressed={pickedEdge === i}
              aria-label={label}
              onClick={() => select({ kind: 'edge', key: String(i) })}
              style={{ left: chip.x, top: chip.y, width: chip.w, minHeight: chip.h }}
            >
              {e.label}
            </button>
          ) : (
            <button
              type="button"
              key={i}
              className={`stage-dot ${visible.has(i) ? 'is-active' : ''}`}
              aria-label={label}
              onClick={() => select({ kind: 'edge', key: String(i) })}
              style={{ left: route.middle.x, top: route.middle.y }}
            >
              <span>{i + 1}</span>
            </button>
          );
        })}
      </div>
      {unplaced.length > 0 && (
        <ul className="stage-key" aria-label="Numbered arrows in this step">
          {unplaced.map((i) => (
            <li key={i}>
              <span aria-hidden="true">{i + 1}</span>
              <p>
                {names.get(model.edges[i].from)} <b>{model.edges[i].label}</b>{' '}
                {names.get(model.edges[i].to)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {detailSlot ? (
        detail && createPortal(
          <div className="stage-detail">
            {detail}
            <button type="button" aria-label="Close details" onClick={() => setPicked({ step: '', selection: null })}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>,
          detailSlot,
        )
      ) : (
        <output className="stage-inspector">
          {detail || (
            <span className="stage-hint">
              <MousePointerClick size={18} aria-hidden="true" /> Select any card or
              numbered arrow to look closer.
            </span>
          )}
        </output>
      )}
    </div>
  );
}

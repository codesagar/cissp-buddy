/**
 * Places a teaching graph on a small grid so the picture can be read at a glance.
 * One deterministic layout drives the lesson stage, its step thumbnails and the
 * unit glyphs, so a learner recognizes the same shape everywhere.
 */
export type GraphInput = {
  nodes: { id: string; lane?: string }[];
  edges: { from: string; to: string }[];
  lanes?: { id: string }[];
};
export type Cell = { col: number; row: number };
export type GridLayout = {
  cols: number;
  rows: number;
  cells: Map<string, Cell>;
  /** Lane bands run down columns on a wide stage and across rows on a narrow one. */
  lanes: { id: string; from: number; to: number }[];
  laneAxis: 'col' | 'row' | null;
};
type P = { x: number; y: number };

function touches(a: P, b: P, c: P, half: number) {
  // Does segment a–b pass within a cell-sized box around c?
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  if (!length) return false;
  const t = Math.max(
    0,
    Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / length),
  );
  return (
    Math.abs(a.x + t * dx - c.x) < half && Math.abs(a.y + t * dy - c.y) < half
  );
}
function crosses(a: P, b: P, c: P, d: P) {
  const side = (p: P, q: P, r: P) =>
    Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return (
    side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
  );
}
function cost(cells: P[], links: [number, number][], narrow: boolean) {
  let total = 0;
  for (let i = 0; i < links.length; i++) {
    const a = cells[links[i][0]],
      b = cells[links[i][1]];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    total += dx * dx + dy * dy;
    // Reading order: relations should mostly run rightward and downward.
    if (dy < 0) total += 1.4;
    if (dy === 0 && dx < 0) total += 1.4;
    // A narrow stage has little room for a sideways label.
    if (narrow && dy === 0) total += 5;
    for (let n = 0; n < cells.length; n++)
      if (
        n !== links[i][0] &&
        n !== links[i][1] &&
        touches(a, b, cells[n], 0.42)
      )
        total += 40;
    for (let j = i + 1; j < links.length; j++) {
      const c = cells[links[j][0]],
        d = cells[links[j][1]];
      if (crosses(a, b, c, d)) total += 9;
      // Two labels cannot share one midpoint.
      if (
        Math.abs((a.x + b.x - c.x - d.x) / 2) < 0.4 &&
        Math.abs((a.y + b.y - c.y - d.y) / 2) < 0.4 &&
        !sameLink(links[i], links[j])
      )
        total += 12;
    }
  }
  return total;
}
const sameLink = (a: [number, number], b: [number, number]) =>
  (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);

const cache = new Map<string, GridLayout>();
export function gridLayout(graph: GraphInput, narrow = false): GridLayout {
  const key = JSON.stringify([
    narrow,
    graph.nodes.map((n) => [n.id, n.lane]),
    graph.edges.map((e) => [e.from, e.to]),
    graph.lanes?.map((l) => l.id),
  ]);
  const saved = cache.get(key);
  if (saved) return saved;
  const result = place(graph, narrow);
  cache.set(key, result);
  return result;
}
function place(graph: GraphInput, narrow: boolean): GridLayout {
  const { nodes } = graph;
  const count = nodes.length;
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const links = graph.edges.flatMap((e): [number, number][] => {
    const from = index.get(e.from),
      to = index.get(e.to);
    return from === undefined || to === undefined || from === to
      ? []
      : [[from, to]];
  });
  const used = (graph.lanes || []).filter((l) =>
    nodes.some((n) => n.lane === l.id),
  );
  // Lanes only help when they group entities and every entity belongs to one.
  const lanes =
    used.length > 1 &&
    used.length < count &&
    (narrow || used.length <= 4) &&
    nodes.every((n) => used.some((l) => l.id === n.lane))
      ? used
      : [];
  // allowed[n] lists the grid cells open to node n.
  let cols: number, rows: number;
  const bands: GridLayout['lanes'] = [];
  const open: P[][] = [];
  const grid = (fromCol: number, toCol: number, fromRow: number, toRow: number) => {
    const list: P[] = [];
    for (let y = fromRow; y <= toRow; y++)
      for (let x = fromCol; x <= toCol; x++) list.push({ x, y });
    return list;
  };
  if (lanes.length && !narrow) {
    cols = lanes.length;
    rows = Math.max(
      ...lanes.map((l) => nodes.filter((n) => n.lane === l.id).length),
    );
    if (rows < 3 && count > cols) rows += 1;
    lanes.forEach((l, i) => bands.push({ id: l.id, from: i, to: i }));
    for (const n of nodes) {
      const lane = lanes.findIndex((l) => l.id === n.lane);
      open.push(grid(lane, lane, 0, rows - 1));
    }
  } else if (lanes.length) {
    cols = 2;
    rows = 0;
    for (const l of lanes) {
      const size = Math.ceil(nodes.filter((n) => n.lane === l.id).length / 2);
      bands.push({ id: l.id, from: rows, to: rows + size - 1 });
      rows += size;
    }
    for (const n of nodes) {
      const band = bands[lanes.findIndex((l) => l.id === n.lane)];
      open.push(grid(0, 1, band.from, band.to));
    }
  } else {
    cols = narrow ? 2 : 3;
    rows = Math.ceil(count / cols) + (narrow ? 1 : count > 6 ? 0 : 1);
    const all = grid(0, cols - 1, 0, rows - 1);
    for (let i = 0; i < count; i++) open.push(all);
  }
  // Deterministic hill climbing: at most seven nodes, so this takes milliseconds.
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = (p: P) => p.y * cols + p.x;
  let best: P[] = [],
    bestCost = Infinity;
  for (let start = 0; start < 14; start++) {
    const taken = new Set<number>();
    const cells = nodes.map((_, i) => {
      const free = open[i].filter((p) => !taken.has(at(p)));
      const p = start ? free[Math.floor(random() * free.length)] : free[0];
      taken.add(at(p));
      return p;
    });
    let current = cost(cells, links, narrow);
    for (let improved = true; improved; ) {
      improved = false;
      for (let i = 0; i < count; i++)
        for (const p of open[i]) {
          const before = cells[i];
          if (p === before || at(p) === at(before)) continue;
          const other = cells.findIndex((c) => at(c) === at(p));
          if (other >= 0 && !open[other].some((c) => at(c) === at(before)))
            continue;
          cells[i] = p;
          if (other >= 0) cells[other] = before;
          const next = cost(cells, links, narrow);
          if (next < current - 1e-9) {
            current = next;
            improved = true;
          } else {
            cells[i] = before;
            if (other >= 0) cells[other] = p;
          }
        }
    }
    if (current < bestCost - 1e-9) {
      bestCost = current;
      best = [...cells];
    }
  }
  // Close rows and (outside lanes) columns that ended up empty.
  const compact = (axis: 'x' | 'y', size: number) => {
    const kept = Array.from({ length: size }, (_, v) => v).filter((v) =>
      best.some((p) => p[axis] === v),
    );
    return { size: kept.length, map: new Map(kept.map((v, i) => [v, i])) };
  };
  const x = compact('x', cols),
    y = compact('y', rows);
  return {
    cols: x.size,
    rows: y.size,
    cells: new Map(
      nodes.map((n, i) => [
        n.id,
        { col: x.map.get(best[i].x)!, row: y.map.get(best[i].y)! },
      ]),
    ),
    lanes: bands,
    laneAxis: bands.length ? (narrow ? 'row' : 'col') : null,
  };
}

export type Box = { x: number; y: number; w: number; h: number };
/** A straight connector clipped to both cards, bent when parallel or obstructed. */
export function connector(
  from: Box,
  to: Box,
  options: { bend?: number; startGap?: number; endGap?: number } = {},
) {
  const { bend = 0, startGap = 2, endGap = 8 } = options;
  const a = { x: from.x + from.w / 2, y: from.y + from.h / 2 },
    b = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const control = {
    x: (a.x + b.x) / 2 - ((b.y - a.y) / length) * bend * 2,
    y: (a.y + b.y) / 2 + ((b.x - a.x) / length) * bend * 2,
  };
  const point = (t: number): P => ({
    x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * control.x + t * t * b.x,
    y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * control.y + t * t * b.y,
  });
  const inside = (p: P, box: Box, gap: number) =>
    p.x > box.x - gap &&
    p.x < box.x + box.w + gap &&
    p.y > box.y - gap &&
    p.y < box.y + box.h + gap;
  let t0 = 0,
    t1 = 1;
  const step = 1 / 240;
  while (t0 < 0.49 && inside(point(t0), from, startGap)) t0 += step;
  while (t1 > 0.51 && inside(point(t1), to, endGap)) t1 -= step;
  const start = point(t0),
    end = point(t1);
  // Sub-curve control point keeps the drawn part on the original curve.
  const mix = (p: P, q: P, t: number) => ({
    x: p.x + (q.x - p.x) * t,
    y: p.y + (q.y - p.y) * t,
  });
  const sub = mix(mix(a, control, t0), mix(control, b, t0), t1);
  const tail = point(t1 - step * 4);
  return {
    start,
    end,
    middle: point((t0 + t1) / 2),
    angle: Math.atan2(end.y - tail.y, end.x - tail.x),
    path: `M${round(start.x)} ${round(start.y)}Q${round(sub.x)} ${round(sub.y)} ${round(end.x)} ${round(end.y)}`,
    samples: Array.from({ length: 21 }, (_, i) =>
      point(t0 + ((t1 - t0) * i) / 20),
    ),
  };
}
const round = (n: number) => Math.round(n * 10) / 10;

/** Choose a bend for every edge that clears unrelated cards and separates pairs. */
export function routeEdges(
  edges: { from: string; to: string; kind?: string }[],
  boxes: Map<string, Box>,
  arrowGap = 8,
) {
  const hits = (samples: P[], skip: string[]) =>
    [...boxes].reduce(
      (n, [id, b]) =>
        skip.includes(id)
          ? n
          : n +
            samples.filter(
              (p) =>
                p.x > b.x - 6 &&
                p.x < b.x + b.w + 6 &&
                p.y > b.y - 6 &&
                p.y < b.y + b.h + 6,
            ).length,
      0,
    );
  const widest = Math.max(...[...boxes.values()].map((b) => b.x + b.w), 0),
    lowest = Math.max(...[...boxes.values()].map((b) => b.y + b.h), 0);
  return edges.map((edge, i) => {
    const from = boxes.get(edge.from),
      to = boxes.get(edge.to);
    if (!from || !to || from === to) return null;
    const twins = edges.flatMap((e, j) =>
      (e.from === edge.from && e.to === edge.to) ||
      (e.from === edge.to && e.to === edge.from)
        ? [j]
        : [],
    );
    const endGap = edge.kind === 'blocked' ? 26 : arrowGap;
    const spread = twins.length > 1 ? 26 * (twins.indexOf(i) ? 1 : -1) : 0;
    // Reversed twins already bend to opposite sides because direction flips.
    const base =
      twins.length > 1 && edges[twins[0]].from !== edge.from
        ? Math.abs(spread)
        : twins.length > 1
          ? spread
          : 0;
    const reversed =
      twins.length > 1 && edges.some((e, j) => twins.includes(j) && e.from !== edge.from);
    const first = reversed ? 26 : base;
    let choice = connector(from, to, { bend: first, endGap }),
      score = Infinity;
    for (const bend of [first, 40, -40, 80, -80, 120, -120, 160, -160, 200, -200]) {
      const candidate = connector(from, to, { bend, endGap });
      const outside = candidate.samples.some(
        (p) => p.x < 4 || p.y < 4 || p.x > widest + 12 || p.y > lowest + 12,
      );
      const s =
        hits(candidate.samples, [edge.from, edge.to]) * 100 +
        (outside ? 60 : 0) +
        Math.abs(bend - first) / 10;
      if (s < score) {
        score = s;
        choice = candidate;
      }
    }
    return choice;
  });
}

import { useMemo } from 'react';
import { gridLayout, routeEdges } from '../lib/course/stage-layout';
import type { Box } from '../lib/course/stage-layout';
import { nodeIcon } from '../lib/course/node-icon';
import type { NodeIconName } from '../lib/course/node-icon';
import type { TeachingModel, TeachingState } from '../lib/course/types';
import topology from '../lib/data/course-topology.json' with { type: 'json' };
import { NodeIcon } from './node-icon';

type Shape = {
  grid: number[];
  lanes: number;
  nodes: [number, number, NodeIconName][];
  edges: number[][];
  steps: number;
};
const graphs = topology.graphs as unknown as Record<string, Shape>;
export const diagramShape = (id: string): Shape | undefined => graphs[id];

const cellW = 58,
  cellH = 48,
  cardW = 34,
  cardH = 28;
function Drawing({
  grid,
  nodes,
  edges,
  lanes,
  activeNodes,
  activeEdges,
  className = '',
}: Omit<Shape, 'steps'> & {
  activeNodes?: Set<number>;
  activeEdges?: Set<number>;
  className?: string;
}) {
  const routes = useMemo(() => {
    const boxes = new Map<string, Box>(
      nodes.map(([col, row], i) => [
        String(i),
        {
          x: col * cellW + (cellW - cardW) / 2,
          y: row * cellH + (cellH - cardH) / 2,
          w: cardW,
          h: cardH,
        },
      ]),
    );
    return routeEdges(
      edges.map(([from, to]) => ({ from: String(from), to: String(to) })),
      boxes,
      3,
    );
  }, [nodes, edges]);
  const width = grid[0] * cellW,
    height = grid[1] * cellH;
  return (
    <svg
      className={`diagram-glyph ${className}`}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      focusable="false"
    >
      {lanes > 1 &&
        lanes === grid[0] &&
        Array.from({ length: lanes }, (_, i) => (
          <rect key={i} className="glyph-lane" x={i * cellW + 3} y={1} width={cellW - 6} height={height - 2} rx={7} />
        ))}
      {routes.map(
        (route, i) =>
          route && (
            <g key={i} className={activeEdges?.has(i) ? 'glyph-edge is-active' : 'glyph-edge'}>
              <path d={route.path} />
              <circle cx={route.end.x} cy={route.end.y} r={2.6} />
            </g>
          ),
      )}
      {nodes.map(([col, row, icon], i) => (
        <g
          key={i}
          className={activeNodes?.has(i) ? 'glyph-node is-active' : 'glyph-node'}
          transform={`translate(${col * cellW + (cellW - cardW) / 2} ${row * cellH + (cellH - cardH) / 2})`}
        >
          <rect width={cardW} height={cardH} rx={7} />
          <NodeIcon name={icon} size={16} x={(cardW - 16) / 2} y={(cardH - 16) / 2} />
        </g>
      ))}
    </svg>
  );
}
/** The recognizable shape of a unit's diagram, without any of its wording. */
export function UnitGlyph({ id, className }: { id: string; className?: string }) {
  const shape = graphs[id];
  return shape ? <Drawing {...shape} className={className} /> : null;
}
/** One frame of the lesson: the same shape with this step's part lit. */
export function StepGlyph({ model, state }: { model: TeachingModel; state: TeachingState }) {
  const shape = useMemo(() => {
    const layout = gridLayout(model);
    const order = new Map(model.nodes.map((n, i) => [n.id, i]));
    return {
      grid: [layout.cols, layout.rows],
      lanes: layout.lanes.length,
      nodes: model.nodes.map((n): [number, number, NodeIconName] => {
        const cell = layout.cells.get(n.id)!;
        return [cell.col, cell.row, nodeIcon(n.label)];
      }),
      edges: model.edges.map((e) => [order.get(e.from)!, order.get(e.to)!]),
    };
  }, [model]);
  return (
    <Drawing
      {...shape}
      activeNodes={new Set(model.nodes.flatMap((n, i) => (state.activeNodeIds.includes(n.id) ? [i] : [])))}
      activeEdges={new Set(state.activeEdgeIndexes || [])}
    />
  );
}

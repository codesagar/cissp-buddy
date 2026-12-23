/** Shape-only index of every authored diagram. Labels stay in lazily loaded lessons. */
import fs from 'node:fs';
import { gridLayout } from '../lib/course/stage-layout.ts';
import { nodeIcon } from '../lib/course/node-icon.ts';
const course = new URL('../lib/data/course/', import.meta.url);
const target = new URL('../lib/data/course-topology.json', import.meta.url);
const read = (path) => JSON.parse(fs.readFileSync(new URL(path, course), 'utf8'));
const { releaseId } = read('manifest.json');
const graphs = {};
for (const folder of ['connections', 'units'])
  for (const file of fs.readdirSync(new URL(`${folder}/`, course)).sort()) {
    const lesson = read(`${folder}/${file}`);
    const model = lesson.teaching || lesson.model;
    if (!model) continue;
    const layout = gridLayout(model);
    const order = new Map(model.nodes.map((n, i) => [n.id, i]));
    graphs[lesson.id] = {
      grid: [layout.cols, layout.rows],
      lanes: layout.lanes.length,
      nodes: model.nodes.map((n) => {
        const cell = layout.cells.get(n.id);
        return [cell.col, cell.row, nodeIcon(n.label)];
      }),
      edges: model.edges.map((e) => [order.get(e.from), order.get(e.to)]),
      steps: model.states.length,
    };
  }
const body = `{\n"releaseId":${JSON.stringify(releaseId)},\n"graphs":{\n${Object.entries(graphs)
  .map(([id, g]) => `${JSON.stringify(id)}:${JSON.stringify(g)}`)
  .join(',\n')}\n}}\n`;
if (process.argv.includes('--check')) {
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== body)
    throw new Error('Diagram topology is stale. Run npm run course:topology.');
  console.log(`topology: ${Object.keys(graphs).length} diagrams current`);
} else {
  fs.writeFileSync(target, body);
  console.log(`topology: wrote ${Object.keys(graphs).length} diagrams`);
}

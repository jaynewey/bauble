import cards from "../src/data/cards.json";
import edges from "../src/data/edges.json";
import {
  buildGraph,
  degree,
  distancesFrom,
  topHubs,
  type CardDef,
  type EdgeDef,
} from "../src/core/graph";

const errors: string[] = [];
const ids = new Set<string>();
for (const c of cards as CardDef[]) {
  if (ids.has(c.id)) errors.push(`duplicate card ${c.id}`);
  ids.add(c.id);
}
const seen = new Set<string>();
for (const e of edges as EdgeDef[]) {
  if (!ids.has(e.a) || !ids.has(e.b)) errors.push(`dangling edge ${e.a}-${e.b}`);
  if (e.a === e.b) errors.push(`self edge ${e.a}`);
  if (!e.reason.trim()) errors.push(`empty reason ${e.a}-${e.b}`);
  const k = [e.a, e.b].sort().join("|");
  if (seen.has(k)) errors.push(`duplicate edge ${k}`);
  seen.add(k);
}

const g = buildGraph(cards as CardDef[], edges as EdgeDef[]);
for (const id of g.ids) {
  if (degree(g, id) < 2) errors.push(`${id} has degree ${degree(g, id)} (<2)`);
}
if (distancesFrom(g, g.ids[0] as string).size !== g.ids.length) errors.push("graph not connected");

const hist = new Map<number, number>();
for (const a of g.ids) {
  for (const [b, d] of distancesFrom(g, a)) if (a < b) hist.set(d, (hist.get(d) ?? 0) + 1);
}
console.log("cards", g.ids.length, "edges", g.edges.length);
console.log("hubs", [...topHubs(g, 5)].join(", "));
console.log(
  "distance histogram",
  [...hist]
    .sort((x, y) => x[0] - y[0])
    .map(([d, n]) => `${d}:${n}`)
    .join(" "),
);

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("data OK");

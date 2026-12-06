import cardsJson from "../data/cards.json";
import edgesJson from "../data/edges.json";
import { hashString } from "./rng";

export interface CardDef {
  id: string;
  name: string;
  emoji: string;
}

export interface EdgeDef {
  a: string;
  b: string;
  reason: string;
}

export interface Graph {
  cards: ReadonlyMap<string, CardDef>;
  /** card ids in authoring order, so iteration is deterministic */
  ids: readonly string[];
  adjacency: ReadonlyMap<string, ReadonlySet<string>>;
  edges: readonly EdgeDef[];
  /** fingerprint of the card and edge data, used to invalidate saved games */
  dataHash: string;
}

const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function buildGraph(cards: readonly CardDef[], edges: readonly EdgeDef[]): Graph {
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const adjacency = new Map<string, Set<string>>(cards.map((c) => [c.id, new Set()]));
  for (const e of edges) {
    adjacency.get(e.a)?.add(e.b);
    adjacency.get(e.b)?.add(e.a);
  }
  return {
    cards: cardMap,
    ids: cards.map((c) => c.id),
    adjacency,
    edges,
    dataHash: hashString(JSON.stringify([cards, edges])).toString(36),
  };
}

export const defaultGraph: Graph = buildGraph(cardsJson as CardDef[], edgesJson as EdgeDef[]);

export function neighbours(graph: Graph, id: string): ReadonlySet<string> {
  return graph.adjacency.get(id) ?? new Set();
}

export function areLinked(graph: Graph, a: string, b: string): boolean {
  return neighbours(graph, a).has(b);
}

export function edgeReason(graph: Graph, a: string, b: string): string {
  const key = edgeKey(a, b);
  const edge = graph.edges.find((e) => edgeKey(e.a, e.b) === key);
  if (!edge) throw new Error(`No edge between ${a} and ${b}`);
  return edge.reason;
}

export function degree(graph: Graph, id: string): number {
  return neighbours(graph, id).size;
}

/** highest-degree cards, ties broken by id so the result is stable */
export function topHubs(graph: Graph, count: number): Set<string> {
  const ranked = [...graph.ids].sort(
    (x, y) => degree(graph, y) - degree(graph, x) || (x < y ? -1 : 1),
  );
  return new Set(ranked.slice(0, count));
}

/** BFS distances from `from` over the whole graph or an allowed subset */
export function distancesFrom(
  graph: Graph,
  from: string,
  allowed?: ReadonlySet<string>,
): Map<string, number> {
  const dist = new Map<string, number>([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const u = queue[i] as string;
    for (const v of neighbours(graph, u)) {
      if (dist.has(v) || (allowed && !allowed.has(v))) continue;
      dist.set(v, (dist.get(u) as number) + 1);
      queue.push(v);
    }
  }
  return dist;
}

/** every shortest path from `from` to `to`, as arrays of ids including both ends */
export function allShortestPaths(graph: Graph, from: string, to: string): string[][] {
  const dist = distancesFrom(graph, from);
  const target = dist.get(to);
  if (target === undefined) return [];
  const toDist = distancesFrom(graph, to);
  const paths: string[][] = [];
  const walk = (node: string, path: string[]) => {
    if (node === to) {
      paths.push(path);
      return;
    }
    const d = dist.get(node) as number;
    for (const next of [...neighbours(graph, node)].sort()) {
      if (dist.get(next) === d + 1 && (toDist.get(next) as number) === target - d - 1) {
        walk(next, [...path, next]);
      }
    }
  };
  walk(from, [from]);
  return paths;
}

import {
  allShortestPaths,
  areLinked,
  defaultGraph,
  distancesFrom,
  topHubs,
  type Graph,
} from "./graph";
import { createRng, pick, randomInt, shuffle } from "./rng";

export const HAND_SIZE = 7;
export const MIN_DISTANCE = 4;
export const MAX_DISTANCE = 7;
// cards this popular never sit on the intended route, else every day routes via Santa
export const HUB_COUNT = 2;
const MAX_ATTEMPTS = 5000;

export interface Puzzle {
  date: string;
  /** which seeded retry produced this puzzle - part of the deterministic output */
  attempt: number;
  start: string;
  target: string;
  hand: string[];
}

/** deterministically builds the puzzle for a date, retrying with sub-seed until valid */
export function generatePuzzle(date: string, graph: Graph = defaultGraph): Puzzle {
  const hubs = topHubs(graph, HUB_COUNT);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const puzzle = tryGenerate(date, attempt, graph, hubs);
    if (puzzle) return puzzle;
  }
  throw new Error(`No valid puzzle found for ${date}`);
}

function tryGenerate(
  date: string,
  attempt: number,
  graph: Graph,
  hubs: ReadonlySet<string>,
): Puzzle | null {
  const rng = createRng(`${date}#${attempt}`);
  const start = pick(rng, graph.ids);
  const target = pick(
    rng,
    graph.ids.filter((id) => id !== start),
  );

  const distance = distancesFrom(graph, start).get(target);
  if (distance === undefined || distance < MIN_DISTANCE || distance > MAX_DISTANCE) return null;

  const routes = allShortestPaths(graph, start, target).filter((path) =>
    path.slice(1, -1).every((id) => !hubs.has(id)),
  );
  if (routes.length === 0) return null;

  const route = pick(rng, routes);
  const intermediates = route.slice(1, -1);
  // at least 2 on the route, but never the whole route, so a draw is always needed
  const held = 2 + randomInt(rng, intermediates.length - 2);
  const fromRoute = shuffle(rng, intermediates).slice(0, held);

  const decoyPool = graph.ids.filter(
    (id) => id !== start && id !== target && !intermediates.includes(id),
  );
  const decoys = shuffle(rng, decoyPool).slice(0, HAND_SIZE - held);
  const hand = shuffle(rng, [...fromRoute, ...decoys]);

  const touchesEnd = hand.some((id) => areLinked(graph, id, start) || areLinked(graph, id, target));
  if (!touchesEnd) return null;

  const handOnly = new Set([start, target, ...hand]);
  if (distancesFrom(graph, start, handOnly).has(target)) return null;

  return { date, attempt, start, target, hand };
}

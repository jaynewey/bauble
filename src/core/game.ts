import {
  allShortestPaths,
  areLinked,
  buildGraph,
  distancesFrom,
  edgeReason,
  type Graph,
} from "./graph";
import { createRng, shuffle } from "./rng";
import type { Puzzle } from "./generator";

export const PLAY_OFFER_SIZE = 3;
export const DISCARD_OFFER_SIZE = 5;
export const DISCARD_LIMIT = 3;
/** Hand cards one discard action can remove. */
export const MAX_DISCARD_CARDS = 3;

export type Phase = "play" | "offer" | "won" | "lost";

export interface BoardEdge {
  a: string;
  b: string;
  reason: string;
  /** Index into `moves` of the play that created this edge. */
  move: number;
}

export type Move = { kind: "play"; card: string } | { kind: "discard"; cards: string[] };

export interface GameState {
  puzzle: Puzzle;
  phase: Phase;
  /** cards on the board, START and TARGET first, then in play order */
  board: string[];
  edges: BoardEdge[];
  hand: string[];
  /** cards still to be offered, top of the pile first. offers are the top cards, unpicked ones go to the bottom */
  deck: string[];
  offers: string[];
  /** offers still to be picked. play draws 1 pick, discard of N cards draws N */
  picksLeft: number;
  /** discarded cards are removed permanently */
  discardsLeft: number;
  drawNumber: number;
  moves: Move[];
}

export type Action =
  | { type: "play"; card: string; at?: { x: number; y: number } }
  | { type: "discard"; cards: string[] }
  | { type: "pick"; card: string };

export type ActionError =
  | "wrong-phase"
  | "not-in-hand"
  | "no-connection"
  | "not-offered"
  | "deck-empty"
  | "no-discards"
  | "invalid-discard";

export type ActionResult =
  | { ok: true; state: GameState; formed: BoardEdge[] }
  | { ok: false; error: ActionError };

/** score = number of cards played */
export const score = (state: GameState): number =>
  state.moves.filter((m) => m.kind === "play").length;

export function createGame(puzzle: Puzzle, graph: Graph): GameState {
  const taken = new Set([puzzle.start, puzzle.target, ...puzzle.hand]);
  return {
    puzzle,
    phase: "play",
    board: [puzzle.start, puzzle.target],
    edges: [],
    hand: [...puzzle.hand],
    deck: shuffle(
      createRng(`${puzzle.date}:deck`),
      graph.ids.filter((id) => !taken.has(id)).sort(),
    ),
    offers: [],
    picksLeft: 0,
    discardsLeft: DISCARD_LIMIT,
    drawNumber: 0,
    moves: [],
  };
}

/** board nodes a card would connect to if played now */
export function connectionsFor(graph: Graph, state: GameState, card: string): string[] {
  return state.board.filter((node) => areLinked(graph, card, node));
}

function connected(state: GameState): boolean {
  const adjacent = new Map<string, string[]>();
  for (const e of state.edges) {
    adjacent.set(e.a, [...(adjacent.get(e.a) ?? []), e.b]);
    adjacent.set(e.b, [...(adjacent.get(e.b) ?? []), e.a]);
  }
  const seen = new Set([state.puzzle.start]);
  const queue = [state.puzzle.start];
  for (let i = 0; i < queue.length; i++) {
    for (const next of adjacent.get(queue[i] as string) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen.has(state.puzzle.target);
}

/** draws `size` offers and asks for `picks` of them, capped by how many cards the deck can offer */
function startDraw(state: GameState, size: number, picks: number): GameState {
  if (state.deck.length === 0) return { ...state, phase: "play", offers: [], picksLeft: 0 };
  const offers = state.deck.slice(0, size);
  return {
    ...state,
    phase: "offer",
    offers,
    picksLeft: Math.min(picks, offers.length),
    drawNumber: state.drawNumber + 1,
  };
}

export function applyAction(state: GameState, action: Action, graph: Graph): ActionResult {
  if (action.type === "pick") return pick(state, action.card, graph);
  if (state.phase !== "play") return { ok: false, error: "wrong-phase" };
  if (action.type === "discard") return discard(state, action.cards, graph);
  if (!state.hand.includes(action.card)) return { ok: false, error: "not-in-hand" };
  return play(state, action.card, graph);
}

/** ends the game if no route can still be built, or if the player is stuck with no discards left */
function settle(state: GameState, graph: Graph): GameState {
  const pool = new Set([...state.board, ...state.hand, ...state.deck]);
  if (!distancesFrom(graph, state.puzzle.start, pool).has(state.puzzle.target)) {
    return { ...state, phase: "lost", offers: [] };
  }
  const playable = state.hand.some((card) => connectionsFor(graph, state, card).length > 0);
  if (state.phase === "play" && !playable && state.discardsLeft === 0) {
    return { ...state, phase: "lost", offers: [] };
  }
  return state;
}

function play(state: GameState, card: string, graph: Graph): ActionResult {
  const links = connectionsFor(graph, state, card);
  if (links.length === 0) return { ok: false, error: "no-connection" };

  const move = state.moves.length;
  const formed = links.map((node) => ({
    a: card,
    b: node,
    reason: edgeReason(graph, card, node),
    move,
  }));
  const next: GameState = {
    ...state,
    board: [...state.board, card],
    edges: [...state.edges, ...formed],
    hand: state.hand.filter((id) => id !== card),
    moves: [...state.moves, { kind: "play", card }],
  };
  if (connected(next)) return { ok: true, state: { ...next, phase: "won", offers: [] }, formed };
  return { ok: true, state: settle(startDraw(next, PLAY_OFFER_SIZE, 1), graph), formed };
}

/** one discard charge removes 1 to MAX_DISCARD_CARDS distinct hand cards and draws once */
function discard(state: GameState, cards: string[], graph: Graph): ActionResult {
  if (state.discardsLeft === 0) return { ok: false, error: "no-discards" };
  if (state.deck.length === 0) return { ok: false, error: "deck-empty" };
  if (
    cards.length < 1 ||
    cards.length > MAX_DISCARD_CARDS ||
    new Set(cards).size !== cards.length
  ) {
    return { ok: false, error: "invalid-discard" };
  }
  if (!cards.every((card) => state.hand.includes(card))) return { ok: false, error: "not-in-hand" };
  const next: GameState = {
    ...state,
    hand: state.hand.filter((id) => !cards.includes(id)),
    discardsLeft: state.discardsLeft - 1,
    moves: [...state.moves, { kind: "discard", cards: [...cards] }],
  };
  const drawn = startDraw(next, DISCARD_OFFER_SIZE, cards.length);
  return { ok: true, state: settle(drawn, graph), formed: [] };
}

/** removes the picked card and sends the remaining offers to the bottom of the deck */
function requeue(state: GameState, card: string): string[] {
  const rest = state.offers.filter((id) => id !== card);
  return [...state.deck.filter((id) => id !== card && !rest.includes(id)), ...rest];
}

/** takes one offered card into hand. The offer ends once every pick has been used */
function pick(state: GameState, card: string, graph: Graph): ActionResult {
  if (state.phase !== "offer") return { ok: false, error: "wrong-phase" };
  if (!state.offers.includes(card)) return { ok: false, error: "not-offered" };
  const picksLeft = state.picksLeft - 1;
  const done = picksLeft === 0;
  const next: GameState = {
    ...state,
    phase: done ? "play" : "offer",
    picksLeft,
    hand: [...state.hand, card],
    deck: done ? requeue(state, card) : state.deck.filter((id) => id !== card),
    offers: done ? [] : state.offers.filter((id) => id !== card),
  };
  return { ok: true, formed: [], state: settle(next, graph) };
}

/** rebuilds a game from its action log; throws if the log is not valid for this puzzle */
export function replay(puzzle: Puzzle, actions: readonly Action[], graph: Graph): GameState {
  let state = createGame(puzzle, graph);
  for (const action of actions) {
    const result = applyAction(state, action, graph);
    if (!result.ok) throw new Error(`Invalid saved action: ${result.error}`);
    state = result.state;
  }
  return state;
}

/** every shortest START–TARGET path through the edges the player formed, ends included */
export function playedRoutes(graph: Graph, state: GameState): string[][] {
  const own = buildGraph([...graph.cards.values()], state.edges);
  return allShortestPaths(own, state.puzzle.start, state.puzzle.target);
}

/** the player's edges along the given routes, ordered outwards from START, each listed once */
export function routeSteps(routes: readonly string[][], edges: readonly BoardEdge[]): BoardEdge[] {
  const steps: BoardEdge[] = [];
  const longest = Math.max(0, ...routes.map((path) => path.length - 1));
  for (let hop = 0; hop < longest; hop++) {
    for (const path of routes) {
      const a = path[hop];
      const b = path[hop + 1];
      if (a === undefined || b === undefined) continue;
      const edge = edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
      if (edge && !steps.includes(edge)) steps.push(edge);
    }
  }
  return steps;
}

/** cards on at least one shortest START–TARGET path of the final board, excluding both ends */
export function routeCards(graph: Graph, state: GameState): Set<string> {
  const adjacent = new Map<string, string[]>();
  for (const e of state.edges) {
    adjacent.set(e.a, [...(adjacent.get(e.a) ?? []), e.b]);
    adjacent.set(e.b, [...(adjacent.get(e.b) ?? []), e.a]);
  }
  const bfs = (from: string) => {
    const dist = new Map([[from, 0]]);
    const queue = [from];
    for (let i = 0; i < queue.length; i++) {
      const u = queue[i] as string;
      for (const v of adjacent.get(u) ?? []) {
        if (!dist.has(v)) {
          dist.set(v, (dist.get(u) as number) + 1);
          queue.push(v);
        }
      }
    }
    return dist;
  };
  const { start, target } = state.puzzle;
  const fromStart = bfs(start);
  const fromTarget = bfs(target);
  const total = fromStart.get(target);
  const route = new Set<string>();
  if (total === undefined) return route;
  for (const node of state.board) {
    if (node === start || node === target) continue;
    if ((fromStart.get(node) ?? Infinity) + (fromTarget.get(node) ?? Infinity) === total) {
      route.add(node);
    }
  }
  return route;
}

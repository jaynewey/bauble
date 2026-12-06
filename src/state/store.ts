import { createSignal } from "solid-js";
import {
  applyAction,
  createGame,
  replay,
  type Action,
  type ActionError,
  type BoardEdge,
  type GameState,
} from "../core/game";
import { generatePuzzle } from "../core/generator";
import { defaultGraph as graph } from "../core/graph";
import { MAX_DISCARD_CARDS } from "../core/game";

interface Saved {
  hash: string;
  actions: Action[];
}

const storageKey = (date: string) => `bauble:${date}`;

function load(date: string): Action[] {
  try {
    const raw = localStorage.getItem(storageKey(date));
    if (!raw) return [];
    const saved = JSON.parse(raw) as Saved;
    return saved.hash === graph.dataHash ? saved.actions : [];
  } catch {
    return [];
  }
}

function save(date: string, actions: Action[]) {
  try {
    localStorage.setItem(
      storageKey(date),
      JSON.stringify({ hash: graph.dataHash, actions } satisfies Saved),
    );
  } catch {
    // storage unavailable
  }
}

export const errorText: Record<ActionError, string> = {
  "wrong-phase": "Not now",
  "not-in-hand": "That card isn't in your hand",
  "no-connection": "That card doesn't connect to anything on the board",
  "not-offered": "That card wasn't offered",
  "deck-empty": "The deck is empty",
  "no-discards": "No discards left",
  "invalid-discard": `Pick 1 to ${MAX_DISCARD_CARDS} cards to discard`,
};

export function createGameStore(date: string) {
  const puzzle = generatePuzzle(date, graph);
  let actions = load(date);
  let initial: GameState;
  try {
    initial = replay(puzzle, actions, graph);
  } catch {
    actions = [];
    initial = createGame(puzzle, graph);
  }
  const [state, setState] = createSignal(initial);

  /** returns the edges the action formed, or null if it was rejected */
  function dispatch(action: Action): BoardEdge[] | null {
    const result = applyAction(state(), action, graph);
    if (!result.ok) return null;
    actions = [...actions, action];
    save(date, actions);
    setState(result.state);
    return result.formed;
  }

  return { state, dispatch, graph };
}

export type GameStore = ReturnType<typeof createGameStore>;

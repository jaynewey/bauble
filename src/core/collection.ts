import { playedRoutes, replay, type Action } from "./game";
import { generatePuzzle } from "./generator";
import type { Graph } from "./graph";

export interface CollectionEntry {
  /** puzzle date the card was first used in a successful route */
  date: string;
  start: string;
  target: string;
}

const SAVE_KEY = /^bauble:(\d{4}-\d{2}-\d{2})$/;

/** cards that counted in a winning route of any saved game, with the earliest date each was achieved */
export function loadCollection(graph: Graph): Map<string, CollectionEntry> {
  const found = new Map<string, CollectionEntry>();
  const saves: { date: string; actions: Action[] }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const date = SAVE_KEY.exec(localStorage.key(i) ?? "")?.[1];
      if (!date) continue;
      const saved = JSON.parse(localStorage.getItem(`bauble:${date}`) ?? "null");
      if (saved?.hash === graph.dataHash && Array.isArray(saved.actions)) {
        saves.push({ date, actions: saved.actions });
      }
    }
  } catch {
    return found;
  }
  saves.sort((a, b) => a.date.localeCompare(b.date));
  for (const { date, actions } of saves) {
    try {
      const state = replay(generatePuzzle(date, graph), actions, graph);
      if (state.phase !== "won") continue;
      for (const path of playedRoutes(graph, state)) {
        const name = (id: string) => graph.cards.get(id)?.name ?? id;
        const entry = { date, start: name(state.puzzle.start), target: name(state.puzzle.target) };
        for (const id of path) if (!found.has(id)) found.set(id, entry);
      }
    } catch {
      // stale or invalid save
    }
  }
  return found;
}

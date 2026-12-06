import { routeCards, score, type GameState } from "./game";
import type { Graph } from "./graph";

/** one emoji per play - green = route cards, red = others, loss = X */
export function shareSquares(graph: Graph, state: GameState): string {
  const route = routeCards(graph, state);

  if (state.phase === "lost") return "❌";

  return state.moves
    .flatMap((m) => (m.kind === "play" ? [route.has(m.card) ? "🟩" : "🟥"] : []))
    .join("");
}

/** spoiler-free result for pasting into chat */
export function shareText(graph: Graph, state: GameState): string {
  const name = (id: string) => graph.cards.get(id)?.name ?? "";
  const emoji = (id: string) => graph.cards.get(id)?.emoji ?? "";

  return [
    `Bauble ${state.puzzle.date}`,
    `${emoji(state.puzzle.start)} ${name(state.puzzle.start)} → ${emoji(state.puzzle.target)} ${name(state.puzzle.target)}`,
    `${score(state)} cards${state.phase === "lost" ? ", not connected" : ""}`,
    shareSquares(graph, state),
  ].join("\n");
}

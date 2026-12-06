import { For, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { playedRoutes, routeSteps, score, type BoardEdge, type GameState } from "../core/game";
import type { Graph } from "../core/graph";
import { shareSquares, shareText } from "../core/share";
import IconCharmCopy from "~icons/charm/copy";
import IconCharmTick from "~icons/charm/tick";
import FaceFrown from "~icons/charm/face-frown";
import { Board } from "./Board";
import { CardNumber } from "./Deck";

// pause before the first route tooltip, so the board has settled
export const ROUTE_START_MS = 600;
// how long each route tooltip stays up before the next one replaces it
export const ROUTE_STEP_MS = 1600;

export function Result(props: { graph: Graph; state: GameState; lost: boolean }) {
  const [copied, setCopied] = createSignal(false);
  const text = () => shareText(props.graph, props.state);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy your result:", text());
    }
  };

  const secondsToMidnight = () => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return Math.max(0, Math.ceil((next.getTime() - now.getTime()) / 1000));
  };
  const [left, setLeft] = createSignal(secondsToMidnight());
  const tick = window.setInterval(() => setLeft(secondsToMidnight()), 1000);
  onCleanup(() => clearInterval(tick));
  const units = (): [number, string][] => {
    const s = left();
    return [
      [Math.floor(s / 3600), "hour"],
      [Math.floor(s / 60) % 60, "min"],
      [s % 60, "sec"],
    ];
  };

  const routes = createMemo(() => playedRoutes(props.graph, props.state));
  const onRoute = createMemo(() => new Set(routes().flat()));
  const muted = createMemo(() => new Set(props.state.board.filter((id) => !onRoute().has(id))));
  const [routeTip, setRouteTip] = createSignal<BoardEdge[]>([]);
  const timers: number[] = [];
  onMount(() => {
    const steps = routeSteps(routes(), props.state.edges);
    steps.forEach((edge, i) => {
      timers.push(window.setTimeout(() => setRouteTip([edge]), ROUTE_START_MS + i * ROUTE_STEP_MS));
    });
    timers.push(
      window.setTimeout(() => setRouteTip([]), ROUTE_START_MS + steps.length * ROUTE_STEP_MS),
    );
  });
  onCleanup(() => timers.forEach((t) => clearTimeout(t)));
  return (
    <section class="flex min-h-0 w-full flex-1 flex-col items-center gap-8 mb-8">
      <div class="relative min-h-0 w-full flex-1">
        <Board
          graph={props.graph}
          state={props.state}
          highlight={new Set()}
          spawns={new Map()}
          setRef={() => {}}
          revealed={routeTip()}
          muted={muted()}
          small
        />
      </div>
      <div class="pointer-events-none flex flex-col items-center gap-2 text-sm text-amber-50 sm:text-base rounded-2xl bg-red-950/70 p-4">
        <div class="flex items-center gap-2 mb-2">
          <Show
            when={!props.lost}
            fallback={
              <>
                <span>You ran out of routes</span>
                <CardNumber>
                  <FaceFrown width={16} />
                </CardNumber>
              </>
            }
          >
            <span>Solved in</span>
            <CardNumber>{score(props.state)}</CardNumber>
            <span>{score(props.state) === 1 ? "card" : "cards"}</span>
          </Show>
        </div>
        <span class="text-xs">Next puzzle in:</span>
        <div class="flex items-center gap-2 font-bold">
          <For each={units().filter(([n]) => n > 0)}>
            {([n, label]) => (
              <>
                <span></span>
                <span>{n === 1 ? `${n} ${label}` : `${n} ${label}s`}</span>
              </>
            )}
          </For>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <div class="rounded-2xl bg-red-950/70 px-4 py-3 text-center text-lg">
          {shareSquares(props.graph, props.state)}
        </div>
        <button
          type="button"
          aria-label={copied() ? "Copied" : "Copy result"}
          title={copied() ? "Copied!" : "Copy result"}
          class="relative h-10 w-10 text-xl text-stone-900 perspective-near hover:scale-105"
          onClick={copy}
        >
          <span
            class="absolute inset-0 transition-transform duration-300 transform-3d"
            style={{ transform: copied() ? "rotateY(180deg)" : "rotateY(0)" }}
          >
            <span class="absolute inset-0 flex items-center justify-center rounded-lg border-2 border-stone-600 bg-amber-50 shadow-lg shadow-black/40 backface-hidden">
              <IconCharmCopy width={16} />
            </span>
            <span class="absolute inset-0 flex items-center justify-center rounded-lg border-2 border-stone-600 bg-amber-50 shadow-lg shadow-black/40 backface-hidden rotate-y-180">
              <IconCharmTick class="text-green-700" width={16} />
            </span>
          </span>
        </button>
      </div>
    </section>
  );
}

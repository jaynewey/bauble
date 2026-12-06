import { For, Show, createSignal, onCleanup, onMount } from "solid-js";
import { applyAction, createGame, playedRoutes, routeSteps, type BoardEdge } from "../core/game";
import { defaultGraph } from "../core/graph";
import IconCharmCross from "~icons/charm/cross";
import { Board } from "./Board";
import { ROUTE_START_MS, ROUTE_STEP_MS } from "./Result";

const graph = defaultGraph;
const example = (() => {
  let state = createGame(
    {
      date: "info",
      attempt: 0,
      start: "santa",
      target: "cracker",
      hand: ["present", "wise_men", "paper_crown"],
    },
    graph,
  );
  for (const card of state.hand) {
    const played = applyAction(state, { type: "play", card }, graph);
    if (!played.ok) throw new Error("Info example is out of date with the card data");
    // skip the offer phase so the next card can be played straight away
    state = { ...played.state, phase: "play", offers: [] };
  }
  return state;
})();

function ExampleBoard() {
  const [tip, setTip] = createSignal<BoardEdge[]>([]);
  const timers: number[] = [];
  onMount(() => {
    const steps = routeSteps(playedRoutes(graph, example), example.edges);
    steps.forEach((edge, i) => {
      timers.push(window.setTimeout(() => setTip([edge]), ROUTE_START_MS + i * ROUTE_STEP_MS));
    });
    timers.push(window.setTimeout(() => setTip([]), ROUTE_START_MS + steps.length * ROUTE_STEP_MS));
  });
  onCleanup(() => timers.forEach((t) => clearTimeout(t)));
  return (
    <div class="relative h-72 w-full rounded-2xl bg-red-900/50">
      <Board
        graph={graph}
        state={example}
        highlight={new Set()}
        spawns={new Map()}
        setRef={() => {}}
        revealed={tip()}
        small
      />
    </div>
  );
}

const TABS = [
  { id: "how", label: "How to play" },
  { id: "more", label: "More info" },
] as const;

export function Info(props: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = createSignal<(typeof TABS)[number]["id"]>("how");
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
  onMount(() => window.addEventListener("keydown", onKey));
  onCleanup(() => window.removeEventListener("keydown", onKey));

  return (
    <Show when={props.open}>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-2 sm:p-4"
        onClick={props.onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Info"
          class="relative flex max-h-full w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded-2xl bg-red-950 p-4 text-amber-50 shadow-xl sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Close info"
            title="Close"
            class="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-lg border-2 border-stone-600 bg-amber-50 text-stone-900 shadow-lg shadow-black/40 hover:scale-105"
            onClick={props.onClose}
          >
            <IconCharmCross width={14} />
          </button>
          <div role="tablist" class="flex gap-2 pr-10">
            <For each={TABS}>
              {(t) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab() === t.id}
                  class="rounded-lg px-3 py-1 text-lg font-bold"
                  classList={{
                    "bg-amber-50 text-stone-900": tab() === t.id,
                    "hover:bg-red-900": tab() !== t.id,
                  }}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              )}
            </For>
          </div>
          <Show when={tab() === "more"}>
            <div class="flex flex-col gap-3">
              <p>
                Bauble is open source. The source code is available on GitHub at{" "}
                <a
                  class="underline"
                  href="https://github.com/jaynewey/bauble"
                  target="_blank"
                  rel="noreferrer"
                >
                  github.com/jaynewey/bauble
                </a>
                .
              </p>
              <h3 class="text-lg font-bold">Attribution</h3>
              <p class="text-sm sm:text-base">
                Emoji artwork is{" "}
                <a
                  class="underline"
                  href="https://github.com/googlefonts/noto-emoji"
                  target="_blank"
                  rel="noreferrer"
                >
                  Google Noto Emoji 3D
                </a>
                , © Google, used under the{" "}
                <a
                  class="underline"
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer"
                >
                  CC BY 4.0
                </a>{" "}
                license.
              </p>
              <p class="text-sm sm:text-base">
                Icons are from{" "}
                <a
                  class="underline"
                  href="https://github.com/jaynewey/charm-icons"
                  target="_blank"
                  rel="noreferrer"
                >
                  Charm Icons
                </a>
                , used under the MIT license.
              </p>
            </div>
          </Show>
          <Show when={tab() === "how"}>
            <p>
              Each day you get a <b>start</b> and a <b>target</b> card. Link them together using as
              few cards as you can.
            </p>
            <ExampleBoard />
            <p class="text-sm">
              Example: <b>Santa</b> and <b>Cracker</b> aren't linked directly, but playing{" "}
              <b>Present</b>, <b>Wise Men</b> and <b>Paper Crown</b> from your hand connects them.
            </p>
            <ul class="list-disc space-y-1 pl-5 text-sm sm:text-base">
              <li>Play a card from your hand if it's linked to a card on the board.</li>
              <li>After each play, choose a card offered from the deck to add to your hand.</li>
              <li>
                You also have <b>3 discards</b>. Each discard removes up to <b>3 cards</b> from your
                hand permanently, which allows you to draw new cards from the deck.
              </li>
              <li>If no route can be made from the cards left in your hand or deck, you lose.</li>
            </ul>
          </Show>
          <button
            type="button"
            class="self-center rounded-lg border-2 border-stone-600 bg-amber-50 px-6 py-2 font-bold text-stone-900 shadow-lg shadow-black/40 hover:scale-105"
            onClick={props.onClose}
          >
            Play
          </button>
        </div>
      </div>
    </Show>
  );
}

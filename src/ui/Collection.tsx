import { For, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import IconCharmCross from "~icons/charm/cross";
import { loadCollection } from "../core/collection";
import { defaultGraph } from "../core/graph";
import { CardFace } from "./Card";
import { Tooltip } from "./tooltip";

const graph = defaultGraph;
const ROWS = 3;

export function Collection(props: { open: boolean; onClose: () => void }) {
  const [tip, setTip] = createSignal<{ id: string; x: number; y: number } | null>(null);
  const found = createMemo(() => (props.open ? loadCollection(graph) : new Map()));
  const cards = [...graph.cards.values()];
  // pad to whole columns so the last column still shows placeholders
  const slots = Math.ceil(cards.length / ROWS) * ROWS;
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
  onMount(() => window.addEventListener("keydown", onKey));
  onCleanup(() => window.removeEventListener("keydown", onKey));

  const showTip = (id: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setTip({ id, x: r.left + r.width / 2, y: r.top });
  };
  const tipEntry = () => {
    const t = tip();
    return t ? found().get(t.id) : undefined;
  };

  return (
    <Show when={props.open}>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-md sm:p-4"
        onClick={props.onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Collection"
          class="relative flex max-h-full w-full max-w-5xl flex-col gap-4 rounded-2xl bg-red-950 p-4 text-amber-50 shadow-xl sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Close collection"
            title="Close"
            class="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-lg border-2 border-stone-600 bg-amber-50 text-stone-900 shadow-lg shadow-black/40 hover:scale-105"
            onClick={props.onClose}
          >
            <IconCharmCross width={14} />
          </button>
          <h2 class="pr-10 text-lg font-bold">
            Collection{" "}
            <span class="text-sm font-normal opacity-70">
              {found().size} / {cards.length}
            </span>
          </h2>
          <p>
            Here are all the cards you've used in a successful route so far.
            <Show
              when={found().size < cards.length}
              fallback={<span>Well done, you have completed the collection!</span>}
            >
              Keep playing to complete the collection!
            </Show>
          </p>
          <div
            class="p-2"
            style={{ "overflow-x": "auto", "overflow-y": "hidden" }}
            onScroll={() => setTip(null)}
          >
            <div
              class="w-max gap-3"
              style={{
                display: "grid",
                "grid-auto-flow": "column",
                "grid-template-rows": `repeat(${ROWS}, auto)`,
              }}
            >
              <For each={Array.from({ length: slots }, (_, i) => cards[i])}>
                {(card) => (
                  <Show
                    when={card && found().has(card.id) ? card : undefined}
                    fallback={
                      <div class="h-10 w-8 rounded-lg border-2 border-dashed border-stone-600 bg-amber-50/20 opacity-40 sm:h-20 sm:w-16 sm:rounded-xl" />
                    }
                  >
                    {(c) => (
                      <div
                        onPointerEnter={(e) => showTip(c().id, e.currentTarget)}
                        onPointerLeave={() => setTip(null)}
                      >
                        <CardFace card={c()} small />
                      </div>
                    )}
                  </Show>
                )}
              </For>
            </div>
          </div>
        </div>
        <Show when={tip()}>
          {(t) => (
            <div
              class="pointer-events-none fixed left-0 top-0 z-10 font-bold"
              style={{
                transform: `translate(${t().x}px, ${t().y}px) translate(-50%, -100%) translateY(-8px)`,
              }}
            >
              <Tooltip>
                <div class="font-bold">{graph.cards.get(t().id)?.name}</div>
                <div class="font-normal">
                  {tipEntry()?.start} → {tipEntry()?.target}
                </div>
                <div class="text-xs font-normal opacity-70">First found on {tipEntry()?.date}</div>
              </Tooltip>
            </div>
          )}
        </Show>
      </div>
    </Show>
  );
}

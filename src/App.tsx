import { KeyboardSensor, PointerActivationConstraints, PointerSensor } from "@dnd-kit/dom";
import { DragDropProvider, DragOverlay, useDroppable } from "@dnd-kit/solid";
import { createMemo, createSignal, For, Show, type JSX } from "solid-js";
import IconCharmBook from "~icons/charm/book";
import IconCharmInfo from "~icons/charm/info";
import { Collection } from "./ui/Collection";
import IconCharmGitRequest from "~icons/charm/git-request";
import IconCharmGitRequestCross from "~icons/charm/git-request-cross";
import { dateKey } from "./core/rng";
import { connectionsFor, MAX_DISCARD_CARDS, type BoardEdge } from "./core/game";
import { neighbours } from "./core/graph";
import { createGameStore, errorText } from "./state/store";
import { Board } from "./ui/Board";
import { CardFace } from "./ui/Card";
import { Info } from "./ui/Info";
import { Hand } from "./ui/Hand";
import { Logo } from "./ui/Logo";
import { CountBadge, DiscardZone, OfferFan } from "./ui/Deck";
import { dropZoneClass } from "./ui/dropZone";
import { Result } from "./ui/Result";
import { Snowfall } from "./ui/Snowfall";
import { Tooltip } from "./ui/tooltip";

// how long each edge reason stays on the board after a successful play
const REVEAL_MS = 2000;
// each reason appears this long after the previous one, so they overlap for the last half-second of each
const REVEAL_STEP_MS = 1500;
const listFormat = new Intl.ListFormat("en", {
  style: "long",
  type: "conjunction",
});
/** touch drags start as soon as the finger moves instead of dnd-kit default */
const SENSORS = [
  PointerSensor.configure({
    activationConstraints: (event) =>
      event.pointerType === "touch"
        ? [new PointerActivationConstraints.Distance({ value: 5 })]
        : [
            new PointerActivationConstraints.Delay({
              value: 200,
              tolerance: 10,
            }),
            new PointerActivationConstraints.Distance({ value: 5 }),
          ],
  }),
  KeyboardSensor,
];
/** the board is a drop target while a card is dragged, and a play button while a single card is selected */
function BoardDrop(props: {
  children: JSX.Element;
  /** name of the card being dragged or selected, or null when neither */
  name: string | null;
  placeable: boolean;
  clickable: boolean;
  onPlay: () => void;
}) {
  const { ref, isDropTarget } = useDroppable({ id: "board" });
  return (
    <div
      class={`relative h-full rounded-2xl transition ${props.clickable ? "cursor-pointer" : ""} ${dropZoneClass(
        {
          dragging: props.name !== null,
          placeable: props.placeable,
          over: isDropTarget(),
        },
      )}`}
      ref={ref}
      onClick={props.onPlay}
    >
      {props.children}
      <Show when={isDropTarget() && !props.placeable}>
        <Tooltip class="pointer-events-none absolute bottom-16 left-1/2 z-10 w-max -translate-x-1/2 font-bold">
          {errorText["no-connection"]}
        </Tooltip>
      </Show>
      <Show when={props.name}>
        {(_name) => (
          <div class="pointer-events-none absolute inset-0 flex items-end justify-center p-4">
            <Show
              when={props.placeable}
              fallback={
                <div class="flex items-center gap-x-2 text-rose-400">
                  <IconCharmGitRequestCross width={16} />
                  <p class="text-center text-sm sm:text-lg">Can't play</p>
                </div>
              }
            >
              <div class="flex items-center gap-x-2 text-amber-400">
                <IconCharmGitRequest width={16} />
                <p class="animate-pulse text-center text-sm sm:text-lg">Play</p>
              </div>
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
}

const INFO_SEEN_KEY = "bauble:help-seen";
const infoSeen = () => {
  try {
    return localStorage.getItem(INFO_SEEN_KEY) !== null;
  } catch {
    return false;
  }
};

export default function App() {
  const store = createGameStore(dateKey());
  const { state, graph } = store;
  const [dragging, setDragging] = createSignal<string | null>(null);
  /** Hand cards picked for discard, or the one card to play. Clicking a selected card deselects it. */
  const [selected, setSelected] = createSignal<string[]>([]);
  const [hovered, setHovered] = createSignal<string | null>(null);
  const [overTarget, setOverTarget] = createSignal<string | null>(null);
  const [revealed, setRevealed] = createSignal<BoardEdge[]>([]);
  /** True from a successful play until every edge reason has been shown. */
  const [revealing, setRevealing] = createSignal(false);
  const [infoOpen, setInfoOpen] = createSignal(!infoSeen());
  const [collectionOpen, setCollectionOpen] = createSignal(false);
  const closeInfo = () => {
    setInfoOpen(false);
    try {
      localStorage.setItem(INFO_SEEN_KEY, "1");
    } catch {
      // storage unavailable; info will show again next load
    }
  };
  const spawns = new Map<string, { x: number; y: number }>();
  let boardEl: HTMLDivElement | undefined;
  let revealTimers: number[] = [];

  const single = () => (selected().length === 1 ? (selected()[0] ?? null) : null);
  const multi = () => selected().length > 1;
  const active = () => dragging() ?? hovered() ?? single();
  const over = () => state().phase === "won" || state().phase === "lost";
  /** Board cards the active card would connect to if played. */
  const connections = createMemo(() => {
    const id = active();
    return id && !over() ? connectionsFor(graph, state(), id) : [];
  });
  /** Every card on the board, in hand or on offer that is linked to the active card. */
  const highlight = createMemo(() => {
    const id = active();
    if (!id || over()) return new Set<string>();
    const links = neighbours(graph, id);
    const s = state();
    return new Set([...s.board, ...s.hand, ...s.offers].filter((c) => links.has(c)));
  });
  /** The card being dragged, or else the single selected card. */
  const focused = () => dragging() ?? single();
  const focusedName = () => {
    const id = focused();
    return id === null ? null : card(id).name;
  };
  const playable = createMemo(() => {
    const id = focused();
    return (
      id !== null &&
      !multi() &&
      state().phase !== "won" &&
      state().phase !== "lost" &&
      connectionsFor(graph, state(), id).length > 0
    );
  });
  const offering = () => state().phase === "offer" && !revealing();
  const canDiscard = () => state().deck.length > 0 && state().discardsLeft > 0;
  const showResult = () => (state().phase === "won" || state().phase === "lost") && !revealing();
  const showLost = () => state().phase === "lost";
  const card = (id: string) => graph.cards.get(id)!;
  const hideReveal = () => {
    for (const t of revealTimers) clearTimeout(t);
    revealTimers = [];
    setRevealed([]);
    setRevealing(false);
  };
  const showReveal = (edges: BoardEdge[]) => {
    hideReveal();
    setRevealing(true);
    edges.forEach((edge, i) => {
      revealTimers.push(
        window.setTimeout(() => setRevealed((list) => [...list, edge]), i * REVEAL_STEP_MS),
      );
      revealTimers.push(
        window.setTimeout(
          () => setRevealed((list) => list.filter((e) => e !== edge)),
          i * REVEAL_STEP_MS + REVEAL_MS,
        ),
      );
    });
    revealTimers.push(
      window.setTimeout(() => setRevealing(false), (edges.length - 1) * REVEAL_STEP_MS + REVEAL_MS),
    );
  };
  const play = (id: string, at?: { x: number; y: number }) => {
    if (at) spawns.set(id, at);
    const formed = store.dispatch({ type: "play", card: id });
    if (formed === null) {
      spawns.delete(id);
      return;
    }
    setSelected([]);
    showReveal(formed);
  };
  const discardCards = (ids: string[]) => {
    if (store.dispatch({ type: "discard", cards: ids }) === null) return;
    setSelected([]);
  };
  const toggleSelect = (id: string) =>
    state().phase === "play" &&
    setSelected((list) =>
      list.includes(id)
        ? list.filter((c) => c !== id)
        : list.length < MAX_DISCARD_CARDS
          ? [...list, id]
          : list,
    );
  const onDiscardZone = () => {
    if (canDiscard() && selected().length > 0) discardCards(selected());
  };

  return (
    <DragDropProvider
      sensors={SENSORS}
      onDragStart={(e) => {
        const id = String(e.operation.source?.id);
        if (!selected().includes(id)) setSelected([]);
        setHovered(null);
        hideReveal();
        setDragging(id);
      }}
      onDragOver={(e) =>
        setOverTarget(e.operation.target?.id ? String(e.operation.target.id) : null)
      }
      onDragEnd={(e) => {
        const id = String(e.operation.source?.id);
        setDragging(null);
        setOverTarget(null);
        if (e.canceled) return;
        if (e.operation.target?.id === "deck") {
          discardCards(selected().includes(id) ? selected() : [id]);
          return;
        }
        if (e.operation.target?.id !== "board" || !boardEl || multi()) return;
        const r = boardEl.getBoundingClientRect();
        const p = e.operation.position.current;
        play(id, { x: p.x - r.left, y: p.y - r.top });
      }}
    >
      <div class="h-full overflow-x-hidden bg-radial from-red-900 to-red-950">
        <Snowfall />
        <main class="text-amber-50 relative mx-auto flex h-full w-full max-w-5xl flex-col gap-6 px-2 sm:px-4 short:gap-1">
          <button
            type="button"
            aria-label="Collection"
            title="Collection"
            class="absolute left-2 top-6 z-20 flex h-10 w-10 items-center justify-center rounded-lg border-2 border-stone-600 bg-amber-50 text-xl text-stone-900 shadow-lg shadow-black/40 hover:scale-105 sm:left-4 short:top-1"
            onClick={() => setCollectionOpen(true)}
          >
            <IconCharmBook width={16} />
          </button>
          <button
            type="button"
            aria-label="Info"
            title="Info"
            class="absolute right-2 top-6 z-20 flex h-10 w-10 items-center justify-center rounded-lg border-2 border-stone-600 bg-amber-50 text-xl text-stone-900 shadow-lg shadow-black/40 hover:scale-105 sm:right-4 short:top-1"
            onClick={() => setInfoOpen(true)}
          >
            <IconCharmInfo width={16} />
          </button>
          <header class="flex flex-col items-center pt-6 px-2 short:hidden">
            <Logo solved={state().phase === "won" && !revealing()} />
          </header>

          <Show
            when={!showResult()}
            fallback={
              <div class="flex min-h-0 flex-1 flex-col">
                <Result graph={graph} state={state()} lost={showLost()} />
              </div>
            }
          >
            <div class="relative min-h-0 flex-[3]">
              <BoardDrop
                name={focusedName()}
                placeable={playable()}
                clickable={single() !== null && playable()}
                onPlay={() => {
                  const id = single();
                  if (id !== null && playable()) play(id);
                }}
              >
                <Board
                  graph={graph}
                  state={state()}
                  highlight={highlight()}
                  dimmed={offering()}
                  spawns={spawns}
                  revealed={revealed()}
                  onHover={(id) => {
                    if (dragging() === null) setHovered(id);
                  }}
                  setRef={(el) => (boardEl = el)}
                />
              </BoardDrop>
              <div class="pointer-events-none absolute bottom-2 left-2 z-10 flex flex-col gap-1">
                <CountBadge count={state().deck.length} label="in deck" />
                <CountBadge count={state().discardsLeft} label="discards left" />
              </div>
            </div>

            <div class="relative flex items-center justify-center gap-6 pt-4 pb-4 sm:pt-6 sm:pb-6 short:py-1">
              <Show when={offering()}>
                <OfferFan
                  offers={state().offers.map(card)}
                  picksLeft={state().picksLeft}
                  hovered={hovered()}
                  highlight={highlight()}
                  onHover={setHovered}
                  onPick={(id) => {
                    setHovered(null);
                    store.dispatch({ type: "pick", card: id });
                  }}
                />
              </Show>
              <div
                class={`flex h-40 min-w-0 flex-1 items-center justify-center rounded-2xl bg-red-950/70 sm:h-36 short:h-32`}
              >
                <Hand
                  cards={state().hand.map(card)}
                  selected={selected()}
                  highlight={highlight()}
                  dimmed={state().phase === "offer"}
                  dragging={dragging() !== null}
                  disabled={state().phase !== "play"}
                  onSelect={toggleSelect}
                  onHover={setHovered}
                />
              </div>
            </div>

            <DiscardZone
              dragging={dragging() !== null}
              count={selected().length}
              placeable={canDiscard()}
              rejection={
                state().discardsLeft === 0 ? errorText["no-discards"] : errorText["deck-empty"]
              }
              onClick={onDiscardZone}
            />
          </Show>
        </main>
      </div>
      <Info open={infoOpen()} onClose={closeInfo} />
      <Collection open={collectionOpen()} onClose={() => setCollectionOpen(false)} />
      <DragOverlay dropAnimation={null}>
        {(source) => {
          const dragged = card(String(source.id));
          const dropIds = () =>
            selected().includes(String(source.id)) ? selected() : [String(source.id)];
          const discarding = () => overTarget() === "deck" && canDiscard();
          const label = () => {
            if (discarding())
              return `Discard ${listFormat.format(dropIds().map((id) => card(id).name))}`;
            if (overTarget() === "board" && connections().length > 0)
              return `Connect to ${listFormat.format(connections().map((id) => card(id).name))}`;
            return null;
          };
          return (
            <div class="relative">
              <Show when={label()}>
                {(text) => (
                  <Tooltip class="absolute bottom-full left-1/2 mb-6 w-max -translate-x-1/2 font-bold">
                    {text()}
                  </Tooltip>
                )}
              </Show>
              <For each={dropIds().filter((id) => id !== String(source.id))}>
                {(id, i) => (
                  <div
                    class="absolute left-0 top-0"
                    style={{
                      transform: `translate(${(i() + 1) * 8}px, ${(i() + 1) * 8}px)`,
                    }}
                  >
                    <CardFace card={card(id)} tone={discarding() ? "discard" : "selected"} />
                  </div>
                )}
              </For>
              <div class="relative z-10">
                <CardFace card={dragged} tone={discarding() ? "discard" : "selected"} />
              </div>
            </div>
          );
        }}
      </DragOverlay>
    </DragDropProvider>
  );
}

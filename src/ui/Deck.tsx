import { pointerIntersection } from "@dnd-kit/collision";
import { useDroppable } from "@dnd-kit/solid";
import { For, type JSX, Show } from "solid-js";
import IconCharmBin from "~icons/charm/bin";
import IconCharmCross from "~icons/charm/cross";
import type { CardDef } from "../core/graph";
import { CardFace } from "./Card";
import { dropZoneClass } from "./dropZone";
import { Tooltip } from "./tooltip";

/**
 * Clicking the zone discards the selected hand cards. Dragging hand cards here discards them too,
 * so a selection of up to three cards can be dropped together
 */
export function DiscardZone(props: {
  dragging: boolean;
  count: number;
  placeable: boolean;
  rejection: string;
  onClick: () => void;
}) {
  // tests the dragged card's centre point, not its bounding box, so tilted cards don't count extra area
  const { ref, isDropTarget } = useDroppable({
    id: "deck",
    collisionDetector: pointerIntersection,
  });
  const active = () => props.dragging || props.count > 0;
  const zone = () =>
    dropZoneClass({ dragging: active(), placeable: props.placeable, over: isDropTarget() });
  const rejected = () => props.dragging && !props.placeable && isDropTarget();
  const label = () =>
    props.count === 0
      ? "Discard Permanently"
      : `Discard ${props.count} ${props.count === 1 ? "card" : "cards"}`;
  return (
    <div class="relative flex h-12 w-full sm:h-14 short:h-8">
      <button
        type="button"
        ref={ref}
        onClick={() => {
          if (props.placeable && props.count > 0) props.onClick();
        }}
        class={`flex h-full w-full select-none items-center justify-center gap-2 rounded-t-xl border-b-0 transition ${props.placeable && props.count > 0 && !props.dragging ? "cursor-pointer" : ""} ${active() ? `text-amber-500 ${zone()}` : ""}`}
      >
        <Show when={active()}>
          <Show
            when={props.placeable}
            fallback={
              <div class="flex items-center gap-x-2 text-rose-400">
                <IconCharmCross width={16} />
                <span class="whitespace-nowrap text-sm tracking-wide sm:text-lg">
                  Can't discard
                </span>
              </div>
            }
          >
            <IconCharmBin width={16} />
            <span class="whitespace-nowrap text-sm tracking-wide sm:text-lg">{label()}</span>
          </Show>
        </Show>
      </button>
      <Show when={rejected()}>
        <Tooltip class="absolute bottom-full left-1/2 mb-3 w-max -translate-x-1/2 font-bold">
          {props.rejection}
        </Tooltip>
      </Show>
    </div>
  );
}

export function CardNumber(props: { children: JSX.Element }) {
  return (
    <span class="flex h-10 w-8 items-center justify-center rounded-lg border-2 border-stone-600 bg-amber-50 font-display text-lg font-bold leading-none text-stone-900 shadow-lg shadow-black/40 sm:text-xl animate-dance">
      {props.children}
    </span>
  );
}

export function CountBadge(props: { count: number; label: string; before?: string }) {
  return (
    <div class="pointer-events-none flex items-center gap-2 text-sm text-amber-50 sm:text-base">
      <CardNumber>{props.count}</CardNumber>
      <span class="whitespace-nowrap">{props.label}</span>
    </div>
  );
}

export function OfferFan(props: {
  offers: CardDef[];
  picksLeft: number;
  hovered: string | null;
  highlight: ReadonlySet<string>;
  onHover: (id: string | null) => void;
  onPick: (id: string) => void;
}) {
  const n = () => props.offers.length;
  const hoveringOffer = () => props.offers.some((c) => c.id === props.hovered);
  const prompt = () =>
    props.picksLeft === 1
      ? "Pick a card to add to your hand"
      : `Pick ${props.picksLeft} cards to add to your hand`;
  return (
    <div class="pointer-events-none absolute inset-x-0 bottom-full z-20 flex flex-col items-center px-2">
      <Show when={!hoveringOffer()}>
        <Tooltip class="mb-3 font-bold">{prompt()}</Tooltip>
      </Show>
      <div class="flex items-end justify-center pb-2">
        <For each={props.offers}>
          {(card, i) => {
            const offset = () => i() - (n() - 1) / 2;
            return (
              <div
                class="group pointer-events-auto relative -mx-2 sm:-mx-1.5"
                style={{
                  transform: `translateY(${Math.abs(offset()) ** 2 * 3}px) rotate(${offset() * 4}deg)`,
                }}
                onPointerEnter={() => props.onHover(card.id)}
                onPointerLeave={() => props.onHover(null)}
              >
                {/* the lift is on an inner element so the hover target stays put and doesn't flicker */}
                <div class="relative transition-[translate,rotate] duration-200 group-hover:-translate-y-4 group-hover:rotate-0 group-focus-within:-translate-y-4">
                  <Show when={props.hovered === card.id}>
                    <Tooltip class="absolute bottom-full left-1/2 z-10 mb-3 w-max -translate-x-1/2 font-bold">
                      {`Add ${card.name} to your hand`}
                    </Tooltip>
                  </Show>
                  <button
                    type="button"
                    class="animate-flip-in block cursor-pointer focus-visible:outline-none"
                    style={{ "animation-delay": `${i() * 120}ms` }}
                    onClick={() => props.onPick(card.id)}
                  >
                    <CardFace
                      card={card}
                      tone={props.highlight.has(card.id) ? "highlight" : "normal"}
                    />
                  </button>
                </div>
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
}

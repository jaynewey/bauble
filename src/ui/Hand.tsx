import { useDraggable } from "@dnd-kit/solid";
import { For, Show } from "solid-js";
import type { CardDef } from "../core/graph";
import { CardFace } from "./Card";

function HandCard(props: {
  card: CardDef;
  rotate: number;
  lift: number;
  selected: boolean;
  highlighted: boolean;
  dimmed: boolean;
  dragging: boolean;
  disabled: boolean;
  onSelect: () => void;
  onHover: (id: string | null) => void;
}) {
  const { ref, isDragSource } = useDraggable({
    get id() {
      return props.card.id;
    },
    get disabled() {
      return props.disabled;
    },
  });
  // other selected cards travel in the drag overlay stack, so they are hidden here until it ends
  const opacity = () => {
    if (isDragSource()) return 0.25;
    return props.dragging && props.selected ? 0 : 1;
  };
  return (
    <div
      ref={ref}
      class="group -mx-2 cursor-grab touch-none sm:-mx-1.5"
      onPointerEnter={() => props.onHover(props.card.id)}
      onPointerLeave={() => props.onHover(null)}
      onClick={props.onSelect}
    >
      {/* the tilt lives on an inner element so the draggable's box matches the upright card the overlay shows */}
      <div
        class={`transition-[transform,translate,rotate,filter] duration-200 group-hover:-translate-y-4 group-hover:rotate-0 ${props.dimmed && !props.highlighted ? "brightness-50" : ""}`}
        style={{
          transform: props.selected
            ? undefined
            : `translateY(${props.lift}px) rotate(${props.rotate}deg)`,
          opacity: opacity(),
        }}
      >
        <CardFace
          card={props.card}
          tone={props.selected ? "selected" : props.highlighted ? "highlight" : "normal"}
        />
      </div>
    </div>
  );
}

export function Hand(props: {
  cards: CardDef[];
  selected: string[];
  highlight: ReadonlySet<string>;
  /** dims every card that is not highlighted, e.g. while picking offers */
  dimmed: boolean;
  dragging: boolean;
  disabled: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const n = () => props.cards.length;
  return (
    <div class="flex items-end justify-center px-2">
      <For each={props.cards}>
        {(card, i) => {
          const offset = () => i() - (n() - 1) / 2;
          return (
            <HandCard
              card={card}
              rotate={offset() * 4}
              lift={Math.abs(offset()) ** 2 * 3}
              selected={props.selected.includes(card.id)}
              highlighted={props.highlight.has(card.id)}
              dimmed={props.dimmed}
              dragging={props.dragging}
              disabled={props.disabled}
              onSelect={() => props.onSelect(card.id)}
              onHover={props.onHover}
            />
          );
        }}
      </For>
      <Show when={n() === 0}>
        <p class="py-12 text-amber-200">No cards in hand.</p>
      </Show>
    </div>
  );
}

import { Show } from "solid-js";
import type { CardDef } from "../core/graph";
import { emojiImage } from "./emojiImage";
import { createSignal } from "solid-js";

const MAX_TILT = 20;

type Tone =
  | "normal"
  | "start"
  | "target"
  | "highlight"
  | "anchorHighlight"
  | "selected"
  | "discard";

const tones: Record<Tone, string> = {
  normal: "border-stone-600 bg-amber-50 text-stone-900",
  start: "border-stone-900 bg-amber-50 text-stone-900 ring-2 ring-stone-900",
  target: "border-stone-900 bg-amber-50 text-stone-900 ring-2 ring-stone-900",
  highlight: "border-amber-400 bg-amber-50 text-stone-900 ring-4 ring-amber-400",
  anchorHighlight: "border-stone-900 bg-red-50 text-stone-900 ring-4 ring-amber-400",
  selected: "border-amber-400 bg-amber-200 text-stone-900 ring-2 ring-amber-400 -translate-y-3",
  discard: "border-red-500 bg-red-200 text-stone-900 ring-2 ring-red-500 -translate-y-3",
};

export function CardFace(props: {
  card: CardDef;
  tone?: Tone;
  small?: boolean;
  compact?: boolean;
}) {
  const [tilt, setTilt] = createSignal<{ x: number; y: number }>({ x: 0, y: 0 });

  function onPointerMove(event: MouseEvent): void {
    const { clientX, clientY } = event;
    // get card's bounding rectangle relative to the viewport
    const { left, top, width, height } = (
      event.currentTarget as HTMLElement
    ).getBoundingClientRect();

    // calculate center of card
    const centerX = left + width / 2;
    const centerY = top + height / 2;

    // calculate distance from mouse position to the center of the card
    const deltaX = (clientX - centerX) / (width / 2);
    const deltaY = (clientY - centerY) / (height / 2);

    // calculate tilt angles based on the mouse position relative to the center
    setTilt({ x: deltaY * MAX_TILT, y: -deltaX * MAX_TILT });
  }

  // reset tilt when mouse leaves
  function onPointerLeave(): void {
    setTilt({ x: 0, y: 0 });
  }

  return (
    <div
      class="relative inline-block origin-center transition-transform ease-out hover:scale-[1.1] active:scale-[1.1]"
      style={`transform: rotateX(${tilt().x}deg) rotateY(${tilt().y}deg)`}
    >
      <div
        class={`relative flex select-none flex-col items-center justify-center gap-1 border-2 shadow-lg shadow-black/40 transform-3d origin-center animate-dance ${tones[props.tone ?? "normal"]} ${
          props.small
            ? "h-10 w-8 rounded-lg text-[10px] sm:h-20 sm:w-16 sm:rounded-xl short:h-10 short:w-8 short:rounded-lg"
            : "h-24 w-16 rounded-xl text-[10px] sm:h-36 sm:w-28 sm:text-sm short:h-20 short:w-14 short:rounded-lg short:text-[10px]"
        }`}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        <Show
          when={emojiImage(props.card)}
          fallback={
            <span
              class={
                props.small
                  ? "text-lg sm:text-2xl short:text-lg"
                  : "text-3xl sm:text-5xl short:text-3xl"
              }
            >
              {props.card.emoji}
            </span>
          }
        >
          {(src) => (
            <img
              src={src()}
              alt={props.card.emoji}
              draggable={false}
              class={
                props.small
                  ? "size-6 sm:size-9 short:size-6 pointer-events-none"
                  : "size-9 sm:size-14 short:size-9"
              }
            />
          )}
        </Show>
        <span
          class={`px-1 text-center font-display font-bold leading-tight ${props.small ? "hidden sm:inline short:hidden" : ""}`}
        >
          {props.card.name}
        </span>
      </div>
    </div>
  );
}

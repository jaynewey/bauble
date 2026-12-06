import {
  forceCollide,
  forceLink,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import { createSignal, For, onCleanup } from "solid-js";

const letters = "BAUBLE".split("");
const solvedLetters = "SOLVED".split("");
const CARD_W = 32;
const CARD_H = 40;
const SOLVED_STEP_MS = 180;
// centre-to-centre distance between neighbours
const PITCH = CARD_W + 8;

interface Piece extends SimulationNodeDatum {
  letter: string;
}

export function Logo(props: { solved?: boolean }) {
  const pieces: Piece[] = letters.map((letter, i) => ({
    letter,
    x: (i - (letters.length - 1) / 2) * PITCH,
    y: 0,
  }));
  const [pos, setPos] = createSignal(pieces.map((p) => ({ x: p.x ?? 0, y: p.y ?? 0 })));
  const [active, setActive] = createSignal<Piece | null>(null);
  const grabs = new Map<Piece, { dx: number; dy: number }>();
  let el: HTMLSpanElement | undefined;

  const slot = new Map<Piece, number>(
    pieces.map((p, i) => [p, (i - (letters.length - 1) / 2) * PITCH]),
  );
  const sim = forceSimulation(pieces)
    .force(
      "link",
      forceLink<Piece, SimulationLinkDatum<Piece>>(
        pieces.slice(1).map((_, i) => ({ source: i, target: i + 1 })),
      )
        .distance(PITCH)
        .strength(1),
    )
    .force("collide", forceCollide(CARD_W / 2))
    .force("x", forceX<Piece>((p) => slot.get(p) ?? 0).strength(0.3))
    .force("y", forceY(0).strength(0.3))
    .on("tick", () => setPos(pieces.map((p) => ({ x: p.x ?? 0, y: p.y ?? 0 }))));
  onCleanup(() => sim.stop());

  const local = (ev: PointerEvent) => {
    const r = el?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return { x: ev.clientX - r.left - r.width / 2, y: ev.clientY - r.top - r.height / 2 };
  };
  const onDown = (p: Piece, ev: PointerEvent) => {
    const q = local(ev);
    grabs.set(p, { dx: q.x - (p.x ?? 0), dy: q.y - (p.y ?? 0) });
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    p.fx = p.x;
    p.fy = p.y;
    setActive(p);
    sim.alphaTarget(0.3).restart();
  };
  const onMove = (p: Piece, ev: PointerEvent) => {
    const grab = grabs.get(p);
    if (!grab) return;
    const q = local(ev);
    p.fx = q.x - grab.dx;
    p.fy = q.y - grab.dy;
  };
  const onUp = (p: Piece) => {
    if (!grabs.delete(p)) return;
    p.fx = null;
    p.fy = null;
    setActive(null);
    sim.alphaTarget(0);
  };

  return (
    <h1 class="relative block h-10 w-72">
      <span class="sr-only">{props.solved ? "Solved" : "Bauble"}</span>
      <span ref={(node) => (el = node)} class="absolute inset-0" aria-hidden="true">
        <svg class="pointer-events-none absolute left-1/2 top-1/2 z-10 h-px w-px overflow-visible">
          <For each={pieces.slice(1)}>
            {(_, i) => (
              <line
                x1={(pos()[i()]?.x ?? 0) + CARD_W / 2}
                y1={pos()[i()]?.y ?? 0}
                x2={(pos()[i() + 1]?.x ?? 0) - CARD_W / 2}
                y2={pos()[i() + 1]?.y ?? 0}
                class="stroke-amber-400"
                stroke-width="3"
                stroke-linecap="round"
                stroke-dasharray="2 7"
              />
            )}
          </For>
        </svg>
        <For each={pieces}>
          {(p, i) => (
            <span
              class={`perspective-near absolute left-1/2 top-1/2 cursor-grab touch-none select-none active:cursor-grabbing ${
                active() === p ? "z-10 shadow-xl" : ""
              }`}
              style={{
                width: `${CARD_W}px`,
                height: `${CARD_H}px`,
                transform: `translate(${(pos()[i()]?.x ?? 0) - CARD_W / 2}px, ${(pos()[i()]?.y ?? 0) - CARD_H / 2}px)`,
              }}
              onPointerDown={(ev) => onDown(p, ev)}
              onPointerMove={(ev) => onMove(p, ev)}
              onPointerUp={() => onUp(p)}
              onPointerCancel={() => onUp(p)}
            >
              <span
                class={`absolute inset-0 transform-3d ${props.solved ? "animate-solved-flip" : ""}`}
                style={{ "animation-delay": `${i() * SOLVED_STEP_MS}ms` }}
              >
                <span class="absolute inset-0 flex items-center justify-center rounded-lg border-2 border-stone-600 bg-amber-50 font-display text-lg font-bold text-stone-900 shadow-lg shadow-black/40 sm:text-xl backface-hidden">
                  {p.letter}
                </span>
                <span class="absolute inset-0 flex items-center justify-center rounded-lg border-2 border-stone-600 bg-amber-50 font-display text-lg font-bold text-stone-900 shadow-lg shadow-black/40 sm:text-xl backface-hidden rotate-y-180">
                  {solvedLetters[i()]}
                </span>
              </span>
            </span>
          )}
        </For>
      </span>
    </h1>
  );
}

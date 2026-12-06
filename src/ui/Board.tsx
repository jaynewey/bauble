import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import type { BoardEdge, GameState } from "../core/game";
import type { Graph } from "../core/graph";
import { CardFace } from "./Card";
import { Tooltip } from "./tooltip";

interface Node extends SimulationNodeDatum {
  id: string;
}

export interface BoardProps {
  graph: Graph;
  state: GameState;
  highlight: ReadonlySet<string>;
  /** dims every card that is not highlighted, as the hand is while picking from the deck */
  dimmed?: boolean;
  /** where each newly played card was dropped, in board-local coordinates */
  spawns: Map<string, { x: number; y: number }>;
  /** edges currently being explained after a play */
  revealed?: BoardEdge[];
  /** cards to darken and fade out with their edges, e.g. ones off the route on the result screen */
  muted?: ReadonlySet<string>;
  /** called with a card id when the pointer enters a board card, and null when it leaves */
  onHover?: (id: string | null) => void;
  setRef: (el: HTMLDivElement) => void;
  /** compact layout with tighter spacing, used on the result screen */
  small?: boolean;
}

export function Board(props: BoardProps) {
  let el!: HTMLDivElement;
  const nodes = new Map<string, Node>();
  const [frame, setFrame] = createSignal<{ id: string; x: number; y: number }[]>([]);
  const [size, setSize] = createSignal({ w: 600, h: 400 });
  const [hoveredEdge, setHoveredEdge] = createSignal<BoardEdge | null>(null);
  const [hoveredNode, setHoveredNode] = createSignal<Node | null>(null);
  let sim: Simulation<Node, SimulationLinkDatum<Node>>;
  let dragging: string | null = null;

  const publish = () =>
    setFrame([...nodes.values()].map((n) => ({ id: n.id, x: n.x ?? 0, y: n.y ?? 0 })));

  onMount(() => {
    props.setRef(el);
    const measure = () => setSize({ w: el.clientWidth || 600, h: el.clientHeight || 400 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    sim = forceSimulation<Node>()
      .force("charge", forceManyBody().strength(-420))
      .force("collide", forceCollide(props.small ? 40 : 58))
      .force("x", forceX().strength(0.06))
      .force("y", forceY().strength(0.06))
      .alphaDecay(0.02)
      .velocityDecay(0.55)
      .on("tick", publish);
    onCleanup(() => {
      ro.disconnect();
      sim.stop();
    });
  });

  createEffect(() => {
    const { w, h } = size();
    const board = props.state.board;
    const edges = props.state.edges;
    const { start, target } = props.state.puzzle;
    for (const id of board) {
      if (nodes.has(id)) continue;
      const spawn = props.spawns.get(id);
      const isStart = id === start;
      const isTarget = id === target;
      nodes.set(id, {
        id,
        x: spawn ? spawn.x - w / 2 : isStart ? -w * 0.3 : isTarget ? w * 0.3 : 0,
        y: spawn ? spawn.y - h / 2 : 0,
        // anchors sit at opposite ends so chains grow between them
        fx: isStart ? -w * 0.32 : isTarget ? w * 0.32 : null,
        fy: isStart || isTarget ? 0 : null,
      });
    }
    for (const id of [start, target]) {
      const n = nodes.get(id);
      if (n && n.fx !== undefined && n.fx !== null && !dragging)
        n.fx = id === start ? -w * 0.32 : w * 0.32;
    }
    sim.nodes([...nodes.values()]);
    sim.force(
      "link",
      forceLink<Node, SimulationLinkDatum<Node>>(edges.map((e) => ({ source: e.a, target: e.b })))
        .id((n) => n.id)
        .distance(props.small ? 80 : 120)
        .strength(0.7),
    );
    sim.alpha(0.8).restart();
  });

  const toLocal = (ev: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return {
      x: ev.clientX - r.left - r.width / 2,
      y: ev.clientY - r.top - r.height / 2,
    };
  };
  const onDown = (id: string, ev: PointerEvent) => {
    ev.stopPropagation();
    dragging = id;
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    sim.alphaTarget(0.3).restart();
  };
  const onMove = (id: string, ev: PointerEvent) => {
    if (dragging !== id) return;
    const n = nodes.get(id);
    if (!n) return;
    const p = toLocal(ev);
    n.fx = p.x;
    n.fy = p.y;
  };
  const onUp = (id: string) => {
    if (dragging !== id) return;
    dragging = null;
    const n = nodes.get(id);
    const { start, target } = props.state.puzzle;
    if (n && id !== start && id !== target) {
      n.fx = null;
      n.fy = null;
    }
    sim.alphaTarget(0);
  };

  const pos = (id: string) => frame().find((f) => f.id === id);
  const card = (id: string) => props.graph.cards.get(id)!;
  const edgeTip = (e: BoardEdge) => {
    const mid = () => {
      const a = pos(e.a);
      const b = pos(e.b);
      return {
        x: size().w / 2 + ((a?.x ?? 0) + (b?.x ?? 0)) / 2,
        y: size().h / 2 + ((a?.y ?? 0) + (b?.y ?? 0)) / 2,
      };
    };
    return (
      <div
        class="absolute left-0 top-0 z-10 font-bold"
        style={{
          transform: `translate(${mid().x}px, ${mid().y}px) translate(-50%, -120%)`,
        }}
      >
        <Tooltip bounds={() => el}>{e.reason}</Tooltip>
      </div>
    );
  };

  return (
    <div
      ref={(node) => (el = node)}
      class="relative h-full w-full touch-none overflow-hidden rounded-2xl bg-red-950/70"
    >
      <svg class="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        <For each={props.state.edges}>
          {(e) => {
            const a = () => pos(e.a);
            const b = () => pos(e.b);
            const faded = () => !!props.muted && (props.muted.has(e.a) || props.muted.has(e.b));
            return (
              <>
                <line
                  x1={size().w / 2 + (a()?.x ?? 0)}
                  y1={size().h / 2 + (a()?.y ?? 0)}
                  x2={size().w / 2 + (b()?.x ?? 0)}
                  y2={size().h / 2 + (b()?.y ?? 0)}
                  class={`stroke-amber-400 transition-opacity duration-300 ${faded() ? "opacity-30" : ""}`}
                  stroke-width="3"
                  stroke-linecap="round"
                  stroke-dasharray="2 7"
                />
                <line
                  x1={size().w / 2 + (a()?.x ?? 0)}
                  y1={size().h / 2 + (a()?.y ?? 0)}
                  x2={size().w / 2 + (b()?.x ?? 0)}
                  y2={size().h / 2 + (b()?.y ?? 0)}
                  stroke="transparent"
                  stroke-width="16"
                  class="pointer-events-auto cursor-help"
                  onPointerEnter={() => setHoveredEdge(e)}
                  onPointerLeave={() => setHoveredEdge(null)}
                />
              </>
            );
          }}
        </For>
      </svg>
      <For each={props.revealed ?? []}>{(e) => edgeTip(e)}</For>
      <Show when={hoveredEdge()}>{(e) => edgeTip(e())}</Show>
      <For each={props.state.board}>
        {(id, index) => {
          const p = () => pos(id);
          // cards that weren't dropped by the player flip onto the board one after another while the physics settles
          const flipped = !props.spawns.has(id);
          const tone = () => {
            const anchor =
              id === props.state.puzzle.start
                ? "start"
                : id === props.state.puzzle.target
                  ? "target"
                  : null;
            if (anchor) return props.highlight.has(id) ? "anchorHighlight" : anchor;
            return props.highlight.has(id) ? "highlight" : "normal";
          };
          const dim = () => (props.dimmed && !props.highlight.has(id)) || props.muted?.has(id);
          return (
            <div
              class={`absolute left-0 top-0 cursor-grab touch-none transition-[filter] duration-300 active:cursor-grabbing ${dim() ? "brightness-50" : ""}`}
              style={{
                transform: `translate(${size().w / 2 + (p()?.x ?? 0)}px, ${size().h / 2 + (p()?.y ?? 0)}px) translate(-50%, -50%)`,
                visibility: p() ? "visible" : "hidden",
              }}
              onPointerEnter={() => {
                setHoveredNode({ id });
                props.onHover?.(id);
              }}
              onPointerLeave={() => {
                setHoveredNode(null);
                props.onHover?.(null);
              }}
              onPointerDown={(ev) => onDown(id, ev)}
              onPointerMove={(ev) => onMove(id, ev)}
              onPointerUp={() => onUp(id)}
              onPointerCancel={() => onUp(id)}
            >
              <div
                class={flipped ? "animate-board-flip" : "animate-pop-in"}
                style={flipped ? { "animation-delay": `${index() * 120}ms` } : undefined}
              >
                <CardFace card={card(id)} small tone={tone()} />
                <Show when={hoveredNode()?.id === id}>
                  <Tooltip class="sm:hidden absolute bottom-full left-1/2 z-10 mb-3 w-max -translate-x-1/2 font-bold">
                    {card(id).name}
                  </Tooltip>
                </Show>
              </div>
            </div>
          );
        }}
      </For>
    </div>
  );
}

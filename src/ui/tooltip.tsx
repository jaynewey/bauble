import { type JSX, onCleanup, onMount } from "solid-js";

// styling shared by every tooltip-style label (edge reasons, rejection messages)
export const tooltipClass =
  "animate-pop-in pointer-events-none max-w-[min(20rem,calc(100vw-1rem))] rounded-xl border-2 border-stone-600 bg-amber-50 px-3 py-2 text-center text-sm text-stone-900 shadow-lg shadow-black/40";

const MARGIN = 8;

// offset needed to move a span of `size` centred on `centre` inside [min, max], favouring the start when it can't fit
function shift(centre: number, size: number, min: number, max: number) {
  const lo = centre - size / 2;
  if (lo < min || size > max - min) return min - lo;
  const hi = centre + size / 2;
  return hi > max ? max - hi : 0;
}

export function Tooltip(props: {
  class?: string;
  bounds?: () => HTMLElement | undefined;
  children: JSX.Element;
}) {
  let el!: HTMLDivElement;
  onMount(() => {
    let dx = 0;
    let dy = 0;
    let raf = 0;
    const fit = () => {
      raf = requestAnimationFrame(fit);
      const r = el.getBoundingClientRect();
      // use untransformed sizes so the pop-in scale doesn't make the label drift as it grows
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      let minX = MARGIN;
      let minY = MARGIN;
      let maxX = document.documentElement.clientWidth - MARGIN;
      let maxY = document.documentElement.clientHeight - MARGIN;
      const b = props.bounds?.()?.getBoundingClientRect();
      if (b) {
        minX = Math.max(minX, b.left + MARGIN);
        minY = Math.max(minY, b.top + MARGIN);
        maxX = Math.min(maxX, b.right - MARGIN);
        maxY = Math.min(maxY, b.bottom - MARGIN);
      }
      const nx = Math.round(shift(r.left + r.width / 2 - dx, w, minX, maxX));
      const ny = Math.round(shift(r.top + r.height / 2 - dy, h, minY, maxY));
      if (nx !== dx || ny !== dy) {
        dx = nx;
        dy = ny;
        el.style.left = `${dx}px`;
        el.style.top = `${dy}px`;
      }
    };
    fit();
    onCleanup(() => cancelAnimationFrame(raf));
  });
  return (
    <div class={props.class}>
      <div ref={(node) => (el = node)} class={`relative ${tooltipClass}`}>
        {props.children}
      </div>
    </div>
  );
}

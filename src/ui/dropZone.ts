/** drag feedback shared by the board and deck drop zones */
export function dropZoneClass(state: { dragging: boolean; placeable: boolean; over: boolean }) {
  if (!state.dragging) return "font-bold";
  if (!state.placeable) return "font-bold border-2 border-solid border-rose-500 bg-rose-500/30";
  if (state.over) return "font-bold border-2 border-solid border-amber-300 bg-amber-500/25";
  return "border-2 border-dashed border-amber-400/60 bg-amber-500/25 animate-pulse";
}

type Viewport = Pick<
  HTMLElement,
  "clientWidth" | "clientHeight" | "scrollLeft" | "scrollTop"
>;
type Grid = { width: number; height: number };
export type Cell = { x: number; y: number };

// CSS pixels, independent of the display's backing-store pixel ratio. A
// negative offset is the margin around a chart centered on that axis.
export function chartOffset(view: Viewport, grid: Grid, zoom: number) {
  return {
    left:
      view.scrollLeft - Math.max(0, (view.clientWidth - grid.width * zoom) / 2),
    top:
      view.scrollTop -
      Math.max(0, (view.clientHeight - grid.height * zoom) / 2),
  };
}

export function pickStitch(
  view: Viewport,
  grid: Grid,
  zoom: number,
  x: number,
  y: number
): Cell | null {
  const { left, top } = chartOffset(view, grid, zoom);
  const column = Math.floor((left + x) / zoom);
  const row = Math.floor((top + y) / zoom);
  return column >= 0 && column < grid.width && row >= 0 && row < grid.height
    ? { x: column, y: row }
    : null;
}

// Keep the entire cell visible when stepping across the edge by keyboard.
// Leave the other axis in place, including a centered, non-scrolling axis.
export function revealStitch(view: Viewport, cell: Cell, zoom: number) {
  function scroll(start: number, extent: number, index: number) {
    return Math.max(
      0,
      Math.min(index * zoom, Math.max(start, (index + 1) * zoom - extent))
    );
  }
  return {
    left: scroll(view.scrollLeft, view.clientWidth, cell.x),
    top: scroll(view.scrollTop, view.clientHeight, cell.y),
  };
}

// Hold the point under a wheel gesture steady while changing scale. A
// centered, non-scrolling axis can acquire a scrollbar on the next frame.
export function zoomTarget(
  view: Viewport,
  grid: Grid,
  from: number,
  to: number,
  pointer?: { x: number; y: number },
  selected?: Cell | null
) {
  const { left, top } = chartOffset(view, grid, from);
  function offset(start: number, size: number, point?: number, cell?: number) {
    if (cell !== undefined) return (cell + 0.5) * to - size / 2;
    const anchor = point ?? size / 2;
    return ((start + anchor) / from) * to - anchor;
  }
  // The scroll container clamps the target to its new bounds.
  return {
    left: offset(left, view.clientWidth, pointer?.x, selected?.x),
    top: offset(top, view.clientHeight, pointer?.y, selected?.y),
  };
}

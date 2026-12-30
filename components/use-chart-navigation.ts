"use client";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
} from "react";
import {
  pickStitch,
  revealStitch,
  zoomTarget,
  type Cell,
} from "@/lib/chart-inspection";
import { getFitScale } from "@/lib/pattern-rendering";

const scales = [0.1, 0.2, 0.5, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40];
const minSymbolScale = 12;

type Drag = {
  id: number;
  startX: number;
  startY: number;
  moved: boolean;
};

export function useChartNavigation(
  grid: { width: number; height: number },
  fitSymbols = false
) {
  const viewport = useRef<HTMLDivElement>(null);
  const target = useRef<ScrollToOptions | null>(null);
  const drag = useRef<Drag | null>(null);
  const [dimensions, setDimensions] = useState({ width: 1, height: 1 });
  const [manual, setManual] = useState<number | null>(null);
  const [symbols, setSymbols] = useState(fitSymbols);
  const [selected, setSelected] = useState<Cell | null>(null);
  const fit = getFitScale(
    grid.width,
    grid.height,
    dimensions.width - 16,
    dimensions.height - 16
  );
  const zoom = Math.max(
    fit,
    manual ?? 0,
    symbols && !fitSymbols ? minSymbolScale : 0
  );
  const previous = useRef({ dimensions, zoom });

  useLayoutEffect(() => {
    const el = viewport.current!;
    const observer = new ResizeObserver(() =>
      setDimensions({ width: el.clientWidth, height: el.clientHeight })
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function setScale(scale: number | null, pointer?: { x: number; y: number }) {
    const el = viewport.current!;
    target.current =
      scale === null
        ? null
        : zoomTarget(el, grid, zoom, scale, { pointer, selected });
    setManual(scale);
    if (!fitSymbols && (scale === null || scale < minSymbolScale))
      setSymbols(false);
  }

  function changeZoom(direction: number, pointer?: { x: number; y: number }) {
    if (direction > 0) {
      const next = scales.find((s) => s > zoom);
      if (next) setScale(next, pointer);
    } else {
      setScale(scales.findLast((s) => s < zoom && s > fit) ?? null, pointer);
    }
  }

  const wheel = useEffectEvent((event: WheelEvent) => {
    if ((!event.ctrlKey && !event.metaKey) || !event.deltaY) return;
    event.preventDefault();
    const rect = viewport.current!.getBoundingClientRect();
    changeZoom(-event.deltaY, {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  });
  useEffect(() => {
    const el = viewport.current!;
    const onWheel = (event: WheelEvent) => wheel(event);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Apply pending scroll positions after the new geometry is committed.
  // Never recenter ordinary scrolling or pointer selection.
  const reposition = useEffectEvent(() => {
    const el = viewport.current!;
    const before = previous.current;
    previous.current = { dimensions, zoom };
    if (before.dimensions !== dimensions && !target.current && zoom > fit) {
      // Changing orientation can shrink a centered chart into a scrollable
      // one. Keep the same center cell, not the old top-left corner.
      target.current = zoomTarget(
        {
          clientWidth: before.dimensions.width,
          clientHeight: before.dimensions.height,
          scrollLeft: el.scrollLeft,
          scrollTop: el.scrollTop,
        },
        grid,
        before.zoom,
        zoom,
        { nextSize: dimensions }
      );
    }
    if (target.current) el.scrollTo(target.current);
    target.current = null;
    if (selected) el.scrollTo(revealStitch(el, selected, zoom));
  });
  useLayoutEffect(() => {
    reposition();
  }, [dimensions, zoom]);

  const interactions: HTMLAttributes<HTMLDivElement> = {
    onPointerDown(event) {
      drag.current = null;
      const el = event.currentTarget;
      if (
        event.pointerType !== "mouse" ||
        event.button !== 0 ||
        !(event.target instanceof HTMLCanvasElement) ||
        (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)
      )
        return;
      event.target.setPointerCapture(event.pointerId);
      drag.current = {
        id: event.pointerId,
        startX: event.clientX + el.scrollLeft,
        startY: event.clientY + el.scrollTop,
        moved: false,
      };
    },
    onPointerMove(event) {
      const start = drag.current;
      if (!start || start.id !== event.pointerId || !(event.buttons & 1))
        return;
      const el = event.currentTarget;
      const left = start.startX - event.clientX;
      const top = start.startY - event.clientY;
      if (
        !start.moved &&
        Math.hypot(left - el.scrollLeft, top - el.scrollTop) < 4
      )
        return;
      start.moved = true;
      el.scrollTo(left, top);
    },
    onPointerCancel() {
      drag.current = null;
    },
    onClick(event) {
      if (drag.current?.moved || !(event.target instanceof HTMLCanvasElement))
        return;
      const el = event.currentTarget;
      const rect = el.getBoundingClientRect();
      el.focus({ preventScroll: true });
      setSelected(
        pickStitch(
          el,
          grid,
          zoom,
          event.clientX - rect.left,
          event.clientY - rect.top
        )
      );
    },
    onKeyDown(event) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key;
      if (key === "+" || key === "=" || key === "-" || key === "0") {
        event.preventDefault();
        if (key === "0") setScale(null);
        else changeZoom(key === "-" ? -1 : 1);
        return;
      }
      if (event.shiftKey) return;
      if (key === "Escape") {
        setSelected(null);
        return;
      }
      const dx = Number(key === "ArrowRight") - Number(key === "ArrowLeft");
      const dy = Number(key === "ArrowDown") - Number(key === "ArrowUp");
      if (!dx && !dy && key !== "Enter") return;
      event.preventDefault();
      const el = event.currentTarget;
      const cell =
        selected ??
        pickStitch(el, grid, zoom, el.clientWidth / 2, el.clientHeight / 2);
      if (!cell) return;
      const next = {
        x: Math.max(0, Math.min(grid.width - 1, cell.x + dx)),
        y: Math.max(0, Math.min(grid.height - 1, cell.y + dy)),
      };
      setSelected(next);
      el.scrollTo(revealStitch(el, next, zoom));
    },
  };

  return {
    viewport,
    dimensions,
    fit,
    zoom,
    selected,
    symbols,
    changeZoom,
    interactions,
    resetZoom: () => setScale(null),
    toggleSymbols() {
      if (!fitSymbols && !symbols && zoom < minSymbolScale) setScale(16);
      setSymbols(!symbols);
    },
    clearSelection() {
      setSelected(null);
      viewport.current?.focus({ preventScroll: true });
    },
  };
}

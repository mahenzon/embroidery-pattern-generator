"use client";

import {
  useCallback,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { initialHistory, paletteHistory } from "@/lib/palette-history";
import type { PaletteSettings } from "@/lib/pattern-job";

export function usePaletteHistory(initial: () => PaletteSettings) {
  const [history, dispatch] = useReducer(paletteHistory, initial, (read) =>
    initialHistory(read())
  );
  const [comparing, setComparing] = useState(false);
  const gesture = useRef<symbol | undefined>(undefined);
  function endGesture() {
    gesture.current = undefined;
  }
  const setSettings = useCallback((settings: PaletteSettings) => {
    setComparing(false);
    dispatch({ type: "edit", settings, group: gesture.current });
  }, []);
  function move(type: "undo" | "redo" | "retry") {
    setComparing(false);
    dispatch({ type });
  }

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;
  function shortcut(event: KeyboardEvent) {
    if (
      !(event.ctrlKey || event.metaKey) ||
      event.altKey ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing
    )
      return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.closest(
          'textarea, input:not([type="range"]):not([type="checkbox"]), [role="textbox"], [role="dialog"]'
        ))
    )
      return;
    // Respect QWERTZ and other Latin layouts. On Cyrillic layouts use
    // the equivalent physical shortcut instead of the printed letter.
    const key = /^[a-z]$/i.test(event.key)
      ? event.key.toLowerCase()
      : event.code.replace(/^Key/, "").toLowerCase();
    const redo =
      (key === "z" && event.shiftKey) ||
      (key === "y" && !event.metaKey && !event.shiftKey);
    if (redo ? !canRedo : key !== "z" || !canUndo) return;
    event.preventDefault();
    move(redo ? "redo" : "undo");
  }

  return {
    settings: history.present,
    setSettings,
    move,
    canUndo,
    canRedo,
    comparing,
    setComparing,
    interactions: {
      onKeyDown: shortcut,
      onKeyDownCapture: endGesture,
      onPointerDownCapture({ target, pointerId }: PointerEvent) {
        endGesture();
        if (target instanceof HTMLInputElement && target.type === "range") {
          target.setPointerCapture(pointerId);
          gesture.current = Symbol();
        }
      },
      onPointerUpCapture: endGesture,
      onPointerCancelCapture: endGesture,
      onLostPointerCapture: endGesture,
    },
  };
}

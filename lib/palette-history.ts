import type { PaletteSettings } from "./pattern-job";

const limit = 30;

interface Snapshot {
  past: PaletteSettings[];
  present: PaletteSettings;
  future: PaletteSettings[];
}

interface History extends Snapshot {
  gesture?: { id: symbol; start: Snapshot };
}

type Action =
  | { type: "edit"; settings: PaletteSettings; group?: symbol }
  | { type: "undo" | "redo" | "retry" };

export function initialHistory(present: PaletteSettings): History {
  return { past: [], present, future: [] };
}

function equal(a: PaletteSettings, b: PaletteSettings) {
  return (
    a.numColors === b.numColors &&
    a.detailThreshold === b.detailThreshold &&
    !!a.standardOnly === !!b.standardOnly &&
    Object.keys(a.colorFrequencies).length ===
      Object.keys(b.colorFrequencies).length &&
    Object.entries(a.colorFrequencies).every(
      ([key, value]) => b.colorFrequencies[key] === value
    )
  );
}

export function paletteHistory(state: History, action: Action): History {
  const { past, present, future, gesture } = state;
  switch (action.type) {
    case "undo":
      return past.length
        ? {
            past: past.slice(0, -1),
            present: past[past.length - 1],
            future: [present, ...future],
          }
        : state;
    case "redo":
      return future.length
        ? {
            past: [...past, present],
            present: future[0],
            future: future.slice(1),
          }
        : state;
    case "retry":
      return { past, present: { ...present }, future };
    case "edit": {
      const { group, settings } = action;
      if (equal(present, settings)) return state;
      // All events of a drag replace one edit. Store a plain snapshot to
      // avoid retaining a chain of earlier gestures beyond the undo limit.
      const start =
        gesture && gesture.id === group
          ? gesture.start
          : { past, present, future };
      if (equal(start.present, settings)) return start;
      return {
        past: [...start.past, start.present].slice(-limit),
        present: settings,
        future: [],
        gesture: group && { id: group, start },
      };
    }
  }
}

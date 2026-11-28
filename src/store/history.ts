// Deshacer/rehacer sobre instantáneas inmutables.
import type { Snapshot } from './diff';

export const HISTORY_LIMIT = 100;
export const MERGE_WINDOW_MS = 800;

export interface History {
  past: Snapshot[];
  future: Snapshot[];
  last: { key: string; at: number } | null;
}

export function emptyHistory(): History {
  return { past: [], future: [], last: null };
}

// `before` es el estado previo al cambio. Con la misma `mergeKey` dentro de la
// ventana de tiempo, el cambio se une al paso anterior.
export function record(history: History, before: Snapshot, mergeKey: string | null, now: number): History {
  const merge =
    mergeKey !== null && history.last?.key === mergeKey && now - history.last.at < MERGE_WINDOW_MS;
  return {
    past: merge ? history.past : [...history.past, before].slice(-HISTORY_LIMIT),
    future: [],
    last: mergeKey === null ? null : { key: mergeKey, at: now },
  };
}

export function stepBack(history: History, current: Snapshot): { history: History; snapshot: Snapshot } | null {
  const snapshot = history.past.at(-1);
  if (!snapshot) return null;
  return {
    snapshot,
    history: { past: history.past.slice(0, -1), future: [...history.future, current], last: null },
  };
}

export function stepForward(history: History, current: Snapshot): { history: History; snapshot: Snapshot } | null {
  const snapshot = history.future.at(-1);
  if (!snapshot) return null;
  return {
    snapshot,
    history: { past: [...history.past, current], future: history.future.slice(0, -1), last: null },
  };
}

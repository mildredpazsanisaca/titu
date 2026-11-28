// Módulo puro: instantáneas de las filas del tablero y diferencias entre ellas.
import type { ID, TableName, TableRows } from '../types';

export type Snapshot = { [K in TableName]: TableRows[K][] };

export interface TableDiff<T> {
  upsert: T[];
  remove: ID[];
}

export type SnapshotDiff = { [K in TableName]: TableDiff<TableRows[K]> };

// Filas cuyo estado en el servidor se desconoce (envío en curso o fallido):
// se vuelven a enviar si existen y se vuelven a borrar si no.
export type Uncertain = Record<TableName, Set<ID>>;

export function noUncertain(): Uncertain {
  return { lists: new Set(), cards: new Set(), connectors: new Set(), strokes: new Set() };
}

export function isEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every(key => Object.hasOwn(right, key) && isEqual(left[key], right[key]))
  );
}

function diffTable<T extends { id: ID }>(prev: T[], next: T[], uncertain?: Set<ID>): TableDiff<T> {
  const before = new Map(prev.map(row => [row.id, row]));
  const present = new Set<ID>();
  const upsert: T[] = [];
  for (const row of next) {
    present.add(row.id);
    const old = before.get(row.id);
    if (!old || uncertain?.has(row.id) || !isEqual(old, row)) upsert.push(row);
  }
  const remove = new Set<ID>();
  for (const id of before.keys()) if (!present.has(id)) remove.add(id);
  for (const id of uncertain ?? []) if (!present.has(id)) remove.add(id);
  return { upsert, remove: [...remove] };
}

export function diffSnapshots(prev: Snapshot, next: Snapshot, uncertain?: Uncertain): SnapshotDiff {
  return {
    lists: diffTable(prev.lists, next.lists, uncertain?.lists),
    cards: diffTable(prev.cards, next.cards, uncertain?.cards),
    connectors: diffTable(prev.connectors, next.connectors, uncertain?.connectors),
    strokes: diffTable(prev.strokes, next.strokes, uncertain?.strokes),
  };
}

export function isEmptyDiff(diff: SnapshotDiff): boolean {
  return Object.values(diff).every(t => t.upsert.length === 0 && t.remove.length === 0);
}

function reconcileTable<T extends { id: ID }>(prev: T[], next: T[]): T[] {
  if (prev === next) return prev;
  const before = new Map(prev.map(row => [row.id, row]));
  const rows = next.map(row => {
    const old = before.get(row.id);
    return old && isEqual(old, row) ? old : row;
  });
  const same = rows.length === prev.length && rows.every((row, i) => row === prev[i]);
  return same ? prev : rows;
}

// Conserva las referencias de lo que no ha cambiado. Si nada cambió, devuelve `prev`.
export function reconcile(prev: Snapshot, next: Snapshot): Snapshot {
  const result: Snapshot = {
    lists: reconcileTable(prev.lists, next.lists),
    cards: reconcileTable(prev.cards, next.cards),
    connectors: reconcileTable(prev.connectors, next.connectors),
    strokes: reconcileTable(prev.strokes, next.strokes),
  };
  const same =
    result.lists === prev.lists &&
    result.cards === prev.cards &&
    result.connectors === prev.connectors &&
    result.strokes === prev.strokes;
  return same ? prev : result;
}

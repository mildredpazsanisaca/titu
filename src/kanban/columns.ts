import type { Card, ID, List } from '../types';

export const NO_LIST = 'sin-columna';

export type Columns = Record<string, ID[]>;

// "Sin columna" solo existe si hay tarjetas sin lista (o con una lista que ya no existe).
export function buildColumns(lists: List[], cards: Card[]): Columns {
  const columns: Columns = {};
  for (const list of [...lists].sort((a, b) => a.position - b.position)) columns[list.id] = [];
  const loose: ID[] = [];
  for (const card of [...cards].sort((a, b) => a.position - b.position)) {
    const column = card.list_id ? columns[card.list_id] : undefined;
    if (column) column.push(card.id);
    else loose.push(card.id);
  }
  if (loose.length > 0) columns[NO_LIST] = loose;
  return columns;
}

export function columnOf(columns: Columns, id: string): string | null {
  if (id in columns) return id;
  return Object.keys(columns).find(key => columns[key].includes(id)) ?? null;
}

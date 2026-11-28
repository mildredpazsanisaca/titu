// Operaciones puras sobre las filas del tablero: orden y colocación.
import { CARD_SIZE, FRAME, listAt, stackInList } from '../lib/layout';
import type { Card, CardShape, ID, List } from '../types';
import type { Snapshot } from './diff';

export function cardsIn(cards: Card[], listId: ID | null): Card[] {
  return cards.filter(c => c.list_id === listId).sort((a, b) => a.position - b.position || a.y - b.y);
}

function replaceCards(snap: Snapshot, changed: Card[]): Snapshot {
  const byId = new Map(changed.map(c => [c.id, c]));
  return { ...snap, cards: snap.cards.map(c => byId.get(c.id) ?? c) };
}

// Asigna position 0,1,2... según el orden dado, sin mover nada en el lienzo.
function setOrder(snap: Snapshot, ordered: Card[]): Snapshot {
  return replaceCards(snap, ordered.map((card, position) => ({ ...card, position })));
}

export function renumber(snap: Snapshot, listId: ID | null): Snapshot {
  return setOrder(snap, cardsIn(snap.cards, listId));
}

// Apila las tarjetas dentro del marco y ajusta su altura.
export function restack(snap: Snapshot, listId: ID | null): Snapshot {
  const list = snap.lists.find(l => l.id === listId);
  if (!list) return renumber(snap, listId);
  const ordered = cardsIn(snap.cards, list.id).map((card, position) => ({ ...card, position }));
  const { cards, height } = stackInList(list, ordered);
  return {
    ...replaceCards(snap, cards),
    lists: snap.lists.map(l => (l.id === list.id ? { ...l, height } : l)),
  };
}

// Pone la tarjeta (ya presente en `snap`) en el índice dado de su lista; sin índice, al final.
export function reorder(snap: Snapshot, id: ID, index?: number): Snapshot {
  const card = snap.cards.find(c => c.id === id);
  if (!card) return snap;
  const others = cardsIn(snap.cards, card.list_id).filter(c => c.id !== id);
  const at = index === undefined ? others.length : Math.max(0, Math.min(Math.trunc(index), others.length));
  return setOrder(snap, [...others.slice(0, at), card, ...others.slice(at)]);
}

// Coloca la tarjeta (ya presente en `snap`) entre las de su lista según su altura en el lienzo.
export function orderByHeight(snap: Snapshot, id: ID): Snapshot {
  const card = snap.cards.find(c => c.id === id);
  if (!card) return snap;
  const others = cardsIn(snap.cards, card.list_id).filter(c => c.id !== id);
  const middle = (c: Card) => c.y + CARD_SIZE[c.shape].height / 2;
  const below = others.findIndex(c => middle(c) > middle(card));
  return reorder(snap, id, below === -1 ? others.length : below);
}

interface Rect { x: number; y: number; width: number; height: number }

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

// Primer hueco, por filas, que no pisa ninguna tarjeta ni marco.
export function freeSpot(snap: Snapshot, shape: CardShape, ignoreId?: ID): { x: number; y: number } {
  const others = snap.cards.filter(c => c.id !== ignoreId);
  const taken: Rect[] = [
    ...snap.lists,
    ...others.map(c => ({ x: c.x, y: c.y, ...CARD_SIZE[c.shape] })),
  ];
  const originX = taken.length ? Math.min(...taken.map(r => r.x)) : 0;
  const originY = taken.length ? Math.min(...taken.map(r => r.y)) : 0;
  const size = CARD_SIZE[shape];
  for (let row = 0; ; row++) {
    for (let column = 0; column < 6; column++) {
      const spot = {
        x: originX + column * (size.width + FRAME.padding),
        y: originY + row * (size.height + FRAME.padding),
      };
      if (!taken.some(r => overlaps({ ...spot, ...size }, r))) return spot;
    }
  }
}

// Mueve una tarjeta a una lista (o a "Sin columna") desde la vista Tablero o el modal.
export function moveToList(snap: Snapshot, id: ID, listId: ID | null, index?: number): Snapshot {
  const card = snap.cards.find(c => c.id === id);
  if (!card || (listId !== null && !snap.lists.some(l => l.id === listId))) return snap;
  const from = card.list_id;
  // Dejarla donde ya está (misma lista y mismo orden) no debe recolocar nada.
  if (from === listId) {
    if (index === undefined) return snap;
    const order = cardsIn(snap.cards, from).findIndex(c => c.id === id);
    const last = cardsIn(snap.cards, from).length - 1;
    if (Math.max(0, Math.min(Math.trunc(index), last)) === order) return snap;
  }
  let moved: Card = { ...card, list_id: listId };
  // Al salir de una columna, la tarjeta no debe quedarse dibujada dentro de un marco.
  if (listId === null && from !== null) moved = { ...moved, ...freeSpot(snap, card.shape, id) };
  const next = restack(reorder(replaceCards(snap, [moved]), id, index), listId);
  return from === listId ? next : restack(next, from);
}

// Soltar en el lienzo: respeta x,y; la lista la decide el marco bajo el centro.
export function moveOnCanvas(snap: Snapshot, id: ID, x: number, y: number): Snapshot {
  const card = snap.cards.find(c => c.id === id);
  if (!card || (card.x === x && card.y === y)) return snap;
  const list_id = listAt(snap.lists, { x, y, shape: card.shape })?.id ?? null;
  let next = replaceCards(snap, [{ ...card, x, y, list_id }]);
  // En el lienzo suelto el orden vertical solo cambia al entrar en un marco.
  if (list_id !== null) next = orderByHeight(next, id);
  else if (card.list_id !== null) next = reorder(next, id);
  return card.list_id === list_id ? next : renumber(next, card.list_id);
}

export function updateCardRow(snap: Snapshot, id: ID, patch: Partial<Card>): Snapshot {
  const card = snap.cards.find(c => c.id === id);
  if (!card) return snap;
  const { list_id, position, ...rest } = patch;
  const target =
    list_id === undefined || (list_id !== null && !snap.lists.some(l => l.id === list_id))
      ? card.list_id
      : list_id;
  const changesList = target !== card.list_id;
  const placed = rest.x !== undefined || rest.y !== undefined;
  const updated: Card = { ...card, ...rest, id: card.id, board_id: card.board_id };
  let next = replaceCards(snap, [updated]);

  if (placed) {
    if (changesList || position !== undefined) {
      next = replaceCards(next, [{ ...updated, list_id: target }]);
      next = position === undefined ? orderByHeight(next, id) : reorder(next, id, position);
      if (changesList) next = renumber(next, card.list_id);
    }
    return next;
  }
  if (changesList || (position !== undefined && position !== card.position)) {
    return moveToList(next, id, target, position);
  }
  // Otro tamaño: hay que volver a apilar la columna.
  if (updated.shape !== card.shape && updated.list_id !== null) return restack(next, updated.list_id);
  return next;
}

export function orderLists(lists: List[]): List[] {
  return [...lists].sort((a, b) => a.position - b.position);
}

// Inserta o mueve una lista al índice dado y renumera todas.
export function placeList(lists: List[], list: List, index: number): List[] {
  const others = orderLists(lists.filter(l => l.id !== list.id));
  const at = Math.max(0, Math.min(Math.trunc(index), others.length));
  const ordered = [...others.slice(0, at), list, ...others.slice(at)];
  const positions = new Map(ordered.map((l, position) => [l.id, position]));
  const all = lists.some(l => l.id === list.id) ? lists.map(l => (l.id === list.id ? list : l)) : [...lists, list];
  return all.map(l => ({ ...l, position: positions.get(l.id) ?? l.position }));
}

export function removeListRow(snap: Snapshot, id: ID): Snapshot {
  if (!snap.lists.some(l => l.id === id)) return snap;
  const loose = cardsIn(snap.cards, null);
  const freed = cardsIn(snap.cards, id).map(c => ({ ...c, list_id: null }));
  const lists = orderLists(snap.lists.filter(l => l.id !== id));
  const positions = new Map(lists.map((l, position) => [l.id, position]));
  return setOrder(
    {
      ...snap,
      lists: snap.lists
        .filter(l => l.id !== id)
        .map(l => ({ ...l, position: positions.get(l.id) ?? l.position })),
    },
    [...loose, ...freed],
  );
}

export function entersDone(before: Snapshot, after: Snapshot, id: ID): boolean {
  const isDone = (snap: Snapshot) => {
    const listId = snap.cards.find(c => c.id === id)?.list_id;
    return snap.lists.some(l => l.id === listId && l.is_done);
  };
  return before.cards.some(c => c.id === id) && !isDone(before) && isDone(after);
}

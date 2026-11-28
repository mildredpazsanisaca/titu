// Geometría compartida entre el lienzo, el store y los dibujos.
import type { Card, CardShape, List } from '../types';

export const CARD_SIZE: Record<CardShape, { width: number; height: number }> = {
  rect: { width: 240, height: 140 },
  square: { width: 180, height: 180 },
  sticky: { width: 200, height: 200 },
  circle: { width: 200, height: 200 },
};

export const FRAME = { width: 300, height: 640, gap: 40, padding: 24, header: 56 };

export function listAt(lists: List[], card: Pick<Card, 'x' | 'y' | 'shape'>): List | null {
  const size = CARD_SIZE[card.shape];
  const cx = card.x + size.width / 2;
  const cy = card.y + size.height / 2;
  return lists.find(l => cx >= l.x && cx <= l.x + l.width && cy >= l.y && cy <= l.y + l.height) ?? null;
}

// Apila las tarjetas de una lista dentro de su marco, en orden de position.
// Devuelve las tarjetas recolocadas y la altura que necesita el marco.
export function stackInList(list: List, cards: Card[]): { cards: Card[]; height: number } {
  let y = list.y + FRAME.header;
  const placed = [...cards]
    .sort((a, b) => a.position - b.position)
    .map((card, position) => {
      const size = CARD_SIZE[card.shape];
      const next = { ...card, position, x: list.x + (list.width - size.width) / 2, y };
      y += size.height + FRAME.padding;
      return next;
    });
  return { cards: placed, height: Math.max(FRAME.height, y - list.y) };
}

export function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

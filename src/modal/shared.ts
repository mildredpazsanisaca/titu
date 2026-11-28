import { useBoardStore } from '../store/boardStore';
import type { Card, CardColor, CardShape, ID, Priority } from '../types';

export const LIMITS = {
  title: 200,
  description: 10000,
  tagName: 30,
  tags: 20,
  assigneeName: 60,
  assignees: 20,
  checklistText: 300,
  checklist: 100,
  comment: 2000,
  comments: 200,
  attachments: 20,
};

export const COLORS: Record<CardColor, string> = {
  white: 'Blanco',
  yellow: 'Amarillo',
  pink: 'Rosa',
  purple: 'Morado',
  blue: 'Azul',
  green: 'Verde',
  orange: 'Naranja',
};

export const SHAPES: Record<CardShape, string> = {
  rect: 'Rectángulo',
  square: 'Cuadrado',
  sticky: 'Nota',
  circle: 'Círculo',
};

export const PRIORITIES: Record<Priority, string> = {
  none: 'Ninguna',
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
};

export const keysOf = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as K[];

export const colorVar = (color: CardColor) => `var(--c-${color})`;

// Modifica la tarjeta a partir de su estado ACTUAL en el store (nunca de un closure antiguo).
// Si la tarjeta ya no existe o `make` devuelve null, no hace nada.
export function patchCard(cardId: ID, make: (card: Card) => Partial<Omit<Card, 'id' | 'board_id'>> | null): void {
  const { data, updateCard } = useBoardStore.getState();
  const card = data?.cards.find(c => c.id === cardId);
  if (!card) return;
  const patch = make(card);
  if (patch) updateCard(cardId, patch);
}

// Quitar el foco confirma el texto pendiente del campo activo.
export function blurActive(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

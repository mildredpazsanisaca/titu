// Utilidades compartidas por los repositorios local y Supabase.
import { FRAME } from '../lib/layout';
import type { CardColor, ID, List } from '../types';

export function boardName(name: string): string {
  return name.trim() || 'Tablero sin título';
}

export function defaultLists(boardId: ID): List[] {
  const presets: { title: string; color: CardColor; is_done: boolean }[] = [
    { title: 'Pendiente', color: 'blue', is_done: false },
    { title: 'En ejecución', color: 'yellow', is_done: false },
    { title: 'En piso de venta', color: 'green', is_done: true },
  ];
  return presets.map((preset, position) => ({
    id: crypto.randomUUID(),
    board_id: boardId,
    ...preset,
    position,
    x: position * (FRAME.width + FRAME.gap),
    y: 0,
    width: FRAME.width,
    height: FRAME.height,
  }));
}

export function byPosition<T extends { position: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.position - b.position);
}

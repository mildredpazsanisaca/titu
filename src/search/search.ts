import type { Card } from '../types';

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

// Todas las palabras deben aparecer; las coincidencias en el título van primero.
export function searchCards(cards: Card[], query: string): Card[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return cards;
  const inTitle: Card[] = [];
  const elsewhere: Card[] = [];
  for (const card of cards) {
    const title = normalize(card.title);
    const rest = [card.description, ...card.tags.map(tag => tag.name), ...card.assignees].map(normalize);
    const all = [title, ...rest].join('\n');
    if (!terms.every(term => all.includes(term))) continue;
    (terms.every(term => title.includes(term)) ? inTitle : elsewhere).push(card);
  }
  return [...inTitle, ...elsewhere];
}

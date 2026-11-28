import { describe, expect, it } from 'vitest';
import { diffSnapshots, isEmptyDiff, noUncertain, reconcile, type Snapshot } from './diff';
import { makeCard, makeList } from './testUtils';

const base: Snapshot = {
  lists: [makeList('l1')],
  cards: [makeCard('c1'), makeCard('c2')],
  connectors: [],
  strokes: [],
};

describe('diffSnapshots', () => {
  it('no detecta cambios en filas iguales aunque sean otras referencias', () => {
    expect(isEmptyDiff(diffSnapshots(base, structuredClone(base)))).toBe(true);
  });

  it('separa filas cambiadas, nuevas y borradas', () => {
    const next: Snapshot = {
      ...base,
      lists: [],
      cards: [{ ...base.cards[0], title: 'otro' }, makeCard('c3')],
    };
    const diff = diffSnapshots(base, next);
    expect(diff.cards.upsert.map(c => c.id)).toEqual(['c1', 'c3']);
    expect(diff.cards.remove).toEqual(['c2']);
    expect(diff.lists.remove).toEqual(['l1']);
  });

  it('reenvía o borra las filas de estado desconocido', () => {
    const uncertain = noUncertain();
    uncertain.cards.add('c1').add('fantasma');
    const diff = diffSnapshots(base, base, uncertain);
    expect(diff.cards.upsert.map(c => c.id)).toEqual(['c1']);
    expect(diff.cards.remove).toEqual(['fantasma']);
  });
});

describe('reconcile', () => {
  it('devuelve la instantánea anterior si nada cambia', () => {
    expect(reconcile(base, structuredClone(base))).toBe(base);
  });

  it('conserva las referencias de las filas intactas', () => {
    const next = reconcile(base, { ...base, cards: [{ ...base.cards[0], x: 5 }, { ...base.cards[1] }] });
    expect(next.cards[1]).toBe(base.cards[1]);
    expect(next.lists).toBe(base.lists);
  });
});

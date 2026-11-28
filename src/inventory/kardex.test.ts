import { describe, expect, it } from 'vitest';
import { buildKardex, checkMovement, toCsv } from './kardex';
import type { Movement, MovementType } from './types';

const move = (seq: number, type: MovementType, quantity: number, unit_cost: number | null = null): Movement => ({
  id: String(seq), seq, product_id: 'p', moved_on: '2026-11-01', type, quantity, unit_cost, reference: '',
});

describe('kardex', () => {
  it('promedia el costo en las entradas y lo aplica a las salidas', () => {
    const rows = buildKardex([move(3, 'salida', 15), move(1, 'entrada', 10, 10), move(2, 'entrada', 10, 20)]);
    expect(rows.map(r => r.balanceQty)).toEqual([10, 20, 5]);
    expect(rows[1]?.averageCost).toBe(15);
    expect(rows[2]?.exitValue).toBe(225);
    expect(rows[2]?.balanceValue).toBe(75);
  });

  it('deja el valor en cero al agotar existencia, sin residuos', () => {
    const rows = buildKardex([move(1, 'entrada', 0.3, 1 / 3), move(2, 'salida', 0.1), move(3, 'merma', 0.2)]);
    expect(rows.at(-1)).toMatchObject({ balanceQty: 0, balanceValue: 0 });
  });

  it('un ajuste de entrada usa el costo promedio', () => {
    const rows = buildKardex([move(1, 'entrada', 4, 5), move(2, 'ajuste_entrada', 1)]);
    expect(rows[1]).toMatchObject({ balanceQty: 5, balanceValue: 25, averageCost: 5 });
  });

  it('rechaza sobregiro, fechas anteriores o futuras y entradas sin costo', () => {
    const history = [move(1, 'entrada', 5, 2)];
    const base = { type: 'salida' as const, quantity: 5, unit_cost: null, moved_on: '2026-11-02' };
    expect(checkMovement(history, base, '2026-11-27')).toBeNull();
    expect(checkMovement(history, { ...base, quantity: 6 }, '2026-11-27')).toMatch(/insuficiente/);
    expect(checkMovement(history, { ...base, moved_on: '2026-10-31' }, '2026-11-27')).toMatch(/anterior/);
    expect(checkMovement(history, { ...base, moved_on: '2026-12-01' }, '2026-11-27')).toMatch(/futura/);
    expect(checkMovement(history, { ...base, type: 'entrada' }, '2026-11-27')).toMatch(/costo/);
  });

  it('neutraliza fórmulas en el CSV', () => {
    expect(toCsv([['=1+1', 'a"b', 5]])).toBe('"\'=1+1","a""b","5"');
  });
});

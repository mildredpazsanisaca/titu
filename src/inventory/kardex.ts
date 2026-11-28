// Cálculo del kardex por costo promedio ponderado. Funciones puras.
import type { Movement, MovementType, Product } from './types';

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  entrada: 'Entrada (compra / recibo)',
  salida: 'Salida (venta / consumo)',
  merma: 'Merma',
  ajuste_entrada: 'Ajuste de entrada',
  ajuste_salida: 'Ajuste de salida',
};

export const isEntry = (type: MovementType) => type === 'entrada' || type === 'ajuste_entrada';

export interface KardexRow {
  movement: Movement;
  entryQty: number;
  entryValue: number;
  exitQty: number;
  exitValue: number;
  unitCost: number; // costo aplicado a este movimiento
  balanceQty: number;
  averageCost: number;
  balanceValue: number;
}

// Evita residuos de coma flotante (cantidades con 3 decimales, dinero con 4).
const round = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals;

// Los movimientos de un producto en orden de registro (seq).
export function buildKardex(movements: Movement[]): KardexRow[] {
  let qty = 0;
  let value = 0;
  let average = 0;
  return [...movements]
    .sort((a, b) => a.seq - b.seq)
    .map(movement => {
      const entry = isEntry(movement.type);
      // Las entradas usan su costo; las salidas, el promedio vigente.
      const unitCost = entry ? movement.unit_cost ?? average : average;
      const amount = round(movement.quantity * unitCost, 4);
      qty = round(qty + (entry ? movement.quantity : -movement.quantity), 3);
      value = qty === 0 ? 0 : round(value + (entry ? amount : -amount), 4);
      if (qty > 0) average = value / qty;
      return {
        movement,
        entryQty: entry ? movement.quantity : 0,
        entryValue: entry ? amount : 0,
        exitQty: entry ? 0 : movement.quantity,
        exitValue: entry ? 0 : amount,
        unitCost,
        balanceQty: qty,
        averageCost: average,
        balanceValue: value,
      };
    });
}

export interface StockLine {
  product: Product;
  quantity: number;
  averageCost: number;
  value: number;
  low: boolean; // existencia en o por debajo del mínimo
}

export function stockOf(products: Product[], movements: Movement[]): StockLine[] {
  const byProduct = new Map<string, Movement[]>();
  for (const movement of movements) {
    const rows = byProduct.get(movement.product_id);
    if (rows) rows.push(movement);
    else byProduct.set(movement.product_id, [movement]);
  }
  return products.map(product => {
    const last = buildKardex(byProduct.get(product.id) ?? []).at(-1);
    const quantity = last?.balanceQty ?? 0;
    return {
      product,
      quantity,
      averageCost: last?.averageCost ?? 0,
      value: last?.balanceValue ?? 0,
      low: quantity <= product.min_stock,
    };
  });
}

// Mismas reglas que impone la base de datos. Devuelve el error o null.
export function checkMovement(
  existing: Movement[],
  next: Pick<Movement, 'type' | 'quantity' | 'unit_cost' | 'moved_on'>,
  todayDate: string,
): string | null {
  if (!Number.isFinite(next.quantity) || next.quantity <= 0) return 'La cantidad debe ser mayor que cero.';
  if (next.type === 'entrada' && (next.unit_cost === null || !(next.unit_cost >= 0))) {
    return 'Indica el costo unitario de la entrada.';
  }
  if (!next.moved_on) return 'Indica la fecha.';
  if (next.moved_on > todayDate) return 'La fecha no puede ser futura.';
  const rows = buildKardex(existing);
  const last = rows.at(-1);
  if (last && next.moved_on < last.movement.moved_on) {
    return `La fecha no puede ser anterior al último movimiento (${last.movement.moved_on}).`;
  }
  const available = last?.balanceQty ?? 0;
  if (!isEntry(next.type) && next.quantity > available) {
    return `Existencia insuficiente: hay ${available}.`;
  }
  return null;
}

// CSV con protección contra fórmulas en hojas de cálculo.
export function toCsv(rows: (string | number)[][]): string {
  const cell = (value: string | number) => {
    let text = String(value);
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return rows.map(row => row.map(cell).join(',')).join('\r\n');
}

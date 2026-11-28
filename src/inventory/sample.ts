// Datos de ejemplo para practicar.
import { today } from '../lib/layout';
import type { InventoryRepo, Movement, Product } from './types';

const PRODUCTS: (Omit<Product, 'id'> & { cost: number; bought: number; sold: number })[] = [
  { sku: 'CER-001', name: 'Cereal de maíz 500 g', category: 'Cereales', unit: 'pza', min_stock: 24, cost: 28.5, bought: 96, sold: 40 },
  { sku: 'VIN-001', name: 'Vino tinto 750 ml', category: 'Vinos y licores', unit: 'pza', min_stock: 12, cost: 74, bought: 36, sold: 27 },
  { sku: 'LAC-001', name: 'Leche entera 1 L', category: 'Lácteos', unit: 'pza', min_stock: 60, cost: 19.9, bought: 240, sold: 188 },
  { sku: 'ABA-001', name: 'Aceite vegetal 850 ml', category: 'Abarrotes', unit: 'pza', min_stock: 30, cost: 31, bought: 120, sold: 52 },
];

export async function loadSampleInventory(repo: InventoryRepo): Promise<void> {
  for (const { cost: _cost, bought: _bought, sold: _sold, ...product } of PRODUCTS) {
    await repo.addProduct(product);
  }
  const { products } = await repo.load();
  for (const sample of PRODUCTS) {
    const product = products.find(p => p.sku === sample.sku);
    if (!product) continue;
    const base = { product_id: product.id, moved_on: today() };
    const rows: Omit<Movement, 'id' | 'seq'>[] = [
      { ...base, type: 'entrada', quantity: sample.bought, unit_cost: sample.cost, reference: 'Remisión CEDIS' },
      { ...base, type: 'salida', quantity: sample.sold, unit_cost: null, reference: 'Ventas del día' },
    ];
    for (const row of rows) await repo.addMovement(row);
  }
}

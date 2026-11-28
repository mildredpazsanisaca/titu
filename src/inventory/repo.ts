import { createClient } from '@supabase/supabase-js';
import { isDemoMode, supabaseKey, supabaseUrl } from '../config';
import { today } from '../lib/layout';
import { checkMovement } from './kardex';
import type { InventoryRepo, Movement, Product } from './types';

const PAGE = 1000;
const DUPLICATE_SKU = 'Ya existe un producto con ese código.';

function createLocal(userId: string): InventoryRepo {
  const key = `titu-demo:${userId}:inventory`;
  const read = (): { products: Product[]; movements: Movement[] } => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : { products: [], movements: [] };
  };
  const write = (data: ReturnType<typeof read>) => localStorage.setItem(key, JSON.stringify(data));

  return {
    async load() {
      return read();
    },
    async addProduct(product) {
      const data = read();
      if (data.products.some(p => p.sku.toLowerCase() === product.sku.toLowerCase())) throw new Error(DUPLICATE_SKU);
      data.products.push({ ...product, id: crypto.randomUUID() });
      write(data);
    },
    async addMovement(movement) {
      const data = read();
      const own = data.movements.filter(m => m.product_id === movement.product_id);
      const problem = checkMovement(own, movement, today());
      if (problem) throw new Error(problem);
      data.movements.push({ ...movement, id: crypto.randomUUID(), seq: data.movements.length + 1 });
      write(data);
    },
  };
}

function createRemote(getToken: () => Promise<string | null>): InventoryRepo {
  const client = createClient(supabaseUrl, supabaseKey, { accessToken: () => getToken() });

  async function all<T>(table: 'products' | 'movements', columns: string, order: string): Promise<T[]> {
    const rows: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await client.from(table).select(columns).order(order).range(from, from + PAGE - 1);
      if (error) throw new Error(`No se pudo cargar el inventario. Detalle: ${error.message}`);
      const page = data as unknown as T[];
      rows.push(...page);
      if (page.length < PAGE) return rows;
    }
  }

  return {
    async load() {
      const [products, movements] = await Promise.all([
        all<Product>('products', 'id,sku,name,category,unit,min_stock', 'name'),
        all<Movement>('movements', 'id,seq,product_id,moved_on,type,quantity,unit_cost,reference', 'seq'),
      ]);
      return { products, movements };
    },
    async addProduct(product) {
      const { error } = await client.from('products').insert(product);
      if (error) throw new Error(error.code === '23505' ? DUPLICATE_SKU : `No se pudo guardar. Detalle: ${error.message}`);
    },
    async addMovement(movement) {
      const { error } = await client.from('movements').insert(movement);
      if (error) throw new Error(`No se pudo registrar. Detalle: ${error.message}`);
    },
  };
}

export function createInventoryRepo(userId: string, getToken: () => Promise<string | null>): InventoryRepo {
  return isDemoMode ? createLocal(userId) : createRemote(getToken);
}

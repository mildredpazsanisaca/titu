// Nombres en snake_case = columnas de supabase/inventory.sql.

export type MovementType = 'entrada' | 'salida' | 'merma' | 'ajuste_entrada' | 'ajuste_salida';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  min_stock: number;
}

export interface Movement {
  id: string;
  seq: number; // lo asigna la base de datos: orden del kardex
  product_id: string;
  moved_on: string; // YYYY-MM-DD
  type: MovementType;
  quantity: number; // siempre positiva
  unit_cost: number | null; // solo entradas
  reference: string; // factura, remisión, folio de conteo...
}

// Los movimientos no se editan ni se borran: se corrigen con un ajuste.
export interface InventoryRepo {
  load(): Promise<{ products: Product[]; movements: Movement[] }>;
  addProduct(product: Omit<Product, 'id'>): Promise<void>;
  addMovement(movement: Omit<Movement, 'id' | 'seq'>): Promise<void>;
}

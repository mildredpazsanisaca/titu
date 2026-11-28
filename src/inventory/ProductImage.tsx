import type { Product } from './types';

// Ilustraciones de ejemplo incluidas en public/products, asociadas por código.
const EXAMPLES = new Set(['CER-001', 'VIN-001', 'LAC-001', 'ABA-001']);

export function ProductImage({ product, large }: { product: Product; large?: boolean }) {
  const className = large ? 'inv-photo inv-photo-large' : 'inv-photo';
  if (!EXAMPLES.has(product.sku)) {
    return <span className={className} role="img" aria-label="Sin foto">📦</span>;
  }
  return <img className={className} src={`/products/${product.sku}.svg`} alt={product.name} />;
}

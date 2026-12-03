import type { ProductDefinition } from '../../core/types';
import { CANOPY_TENT_PRODUCT } from './canopyTent';

const PRODUCT_REGISTRY: Record<string, ProductDefinition> = {
  [CANOPY_TENT_PRODUCT.id]: CANOPY_TENT_PRODUCT,
};

export function registerProduct(product: ProductDefinition): void {
  PRODUCT_REGISTRY[product.id] = product;
}

export function getProductDefinition(productId: string): ProductDefinition {
  return PRODUCT_REGISTRY[productId] ?? CANOPY_TENT_PRODUCT;
}

export function listRegisteredProducts(): ProductDefinition[] {
  return Object.values(PRODUCT_REGISTRY);
}

import type { Product } from '@/data/products'

export const BASE_LENGTH = 10
export const closureFees: Record<string, number> = {
  '2x6': 40000,
  '5x5': 70000,
  '6x6': 100000,
  'Full Frontal': 150000,
}

export function unitPrice(product: Product, length = BASE_LENGTH, closure = '2x6') {
  if (product.fixedPrice) return product.basePrice
  const closureFee = Object.prototype.hasOwnProperty.call(closureFees, closure) ? closureFees[closure] : 0
  return Math.round((product.basePrice * length) / BASE_LENGTH + closureFee)
}

export function formatNaira(value: number) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value)
}

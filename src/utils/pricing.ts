import type { Product } from '@/data/products'

export const BASE_LENGTH = 10
export const closureFees: Record<string, number> = {
  '2x6': 40000,
  '5x5': 70000,
  '6x6': 100000,
  'Full Frontal': 150000,
}

export type ProductColorPrice = { name: string; enabled: boolean; extraPricePer10Inch: number }
export type ProductPricingRecord = {
  productId: string
  title: string
  category: string
  isHair: boolean
  fixedPrice: boolean
  basePrice10Inch: number | null
  unitPrice: number | null
  colors: ProductColorPrice[]
  updatedAt?: string | null
}

export function isHairProduct(product: Product) {
  return product.isHair ?? product.category !== 'Accessories'
}

export function unitPrice(product: Product, length = BASE_LENGTH, closure = '2x6', color = '', override?: ProductPricingRecord) {
  const fixedPrice = product.fixedPrice || !isHairProduct(product)
  const base = product.fixedPrice
    ? (override?.unitPrice ?? product.basePrice)
    : !isHairProduct(product)
      ? (override?.unitPrice ?? product.basePrice)
    : (override?.basePrice10Inch ?? product.basePrice)
  const hairPrice = fixedPrice ? base : Math.round((length / BASE_LENGTH) * base)
  const closureFee = fixedPrice ? 0 : (Object.prototype.hasOwnProperty.call(closureFees, closure) ? closureFees[closure] : 0)
  const colorExtra = override?.isHair
    ? override.colors.find((option) => option.name === color && option.enabled)?.extraPricePer10Inch ?? 0
    : 0
  const scaledColorExtra = Math.round((fixedPrice ? 1 : length / BASE_LENGTH) * colorExtra)
  return hairPrice + scaledColorExtra + closureFee
}

export function formatNaira(value: number) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value)
}

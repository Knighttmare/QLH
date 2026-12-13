import type { Product } from '@/data/products'
import { isHairProduct, unitPrice, type ProductPricingRecord } from './pricing'
import { photoForColor } from '@/data/color-photos'

export type CartLine = { key: string; productId: string; title: string; image: string; length?: number; closure?: string; color?: string; quantity: number; unitPrice: number }
const CART_KEY = 'qlh-cart-v1'

export function readCart(): CartLine[] {
  if (typeof window === 'undefined') return []
  try { return JSON.parse(localStorage.getItem(CART_KEY) ?? '[]') as CartLine[] } catch { return [] }
}

export function writeCart(lines: CartLine[]) {
  if (typeof window !== 'undefined') localStorage.setItem(CART_KEY, JSON.stringify(lines))
}

export function cartLine(product: Product, length: number, closure: string, color: string, override?: ProductPricingRecord): CartLine {
  const key = [product.id, length, closure, color].join(':')
  const configurableHair = isHairProduct(product) && !product.fixedPrice
  return { key, productId: product.id, title: product.title, image: photoForColor(product.image, color, product.colorPhotos), length: configurableHair ? length : undefined, closure: configurableHair ? closure : undefined, color, quantity: 1, unitPrice: unitPrice(product, length, closure, color, override) }
}

export const cartSubtotal = (lines: CartLine[]) => lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)

export function whatsappOrderUrl(ref: string, details: { name: string; phone: string; email: string; location: string }, lines: CartLine[], total: number) {
  const items = lines.map((line) => `• ${line.title}${line.length ? `, ${line.length} in, ${line.closure}` : ''}, ${line.color}, qty ${line.quantity} — ₦${(line.unitPrice * line.quantity).toLocaleString('en-NG')}`).join('\n')
  const text = `Hello QLH, I have placed an order.\n\nReference: ${ref}\nItems:\n${items}\n\nCustomer: ${details.name}\nPhone: ${details.phone}\nEmail: ${details.email}\nDelivery location: ${details.location}\nItems total: ₦${total.toLocaleString('en-NG')}\nDelivery: quoted separately by courier\nTrack: ${window.location.origin}/track?ref=${encodeURIComponent(ref)}`
  return `https://wa.me/2349093784721?text=${encodeURIComponent(text)}`
}

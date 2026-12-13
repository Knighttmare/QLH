import { createServerFn } from '@tanstack/react-start'
import {
  getTrackedOrder,
  initializePaystackOrder,
  completePaystackOrder,
  listOrders,
  saveManualOrder,
  createReceiptUploadUrl,
  updateOrder,
  type OrderInput,
  type OrderStatus,
} from './orders.server'
import { verifyAdminPin } from './admin-auth.server'
import { sanitizeCustomerDetails } from './checkout-input'

function validateOrder(value: OrderInput) {
  if (!value || typeof value !== 'object') throw new Error('Order details are missing.')
  const customer = sanitizeCustomerDetails(value.customer)
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 40) throw new Error('Your bag is empty or contains too many items.')
  if (!Number.isInteger(value.total) || value.total < 1) throw new Error('Invalid order total.')
  for (const line of value.items) {
    if (!line || typeof line.productId !== 'string' || !/^[a-z0-9-]{1,100}$/.test(line.productId) || typeof line.title !== 'string' || line.title.length > 160 || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20 || !Number.isSafeInteger(line.unitPrice) || line.unitPrice < 1 || line.unitPrice > 1_000_000_000) throw new Error('One or more bag items are invalid.')
  }
  return { ...value, customer }
}

export const createOrder = createServerFn({ method: 'POST' }).validator(validateOrder).handler(({ data }) => saveManualOrder(data))

export const initializePaystackCheckout = createServerFn({ method: 'POST' })
  .validator((data: OrderInput) => validateOrder(data))
  .handler(({ data }) => initializePaystackOrder(data))

export const verifyPaystackOrder = createServerFn({ method: 'POST' })
  .validator((data: { reference: string }) => data)
  .handler(({ data }) => completePaystackOrder(data.reference))

export const trackOrder = createServerFn({ method: 'GET' })
  .validator((data: { reference: string }) => ({ reference: data.reference.trim().toUpperCase().slice(0, 32) }))
  .handler(({ data }) => getTrackedOrder(data.reference))

export const adminCheckPin = createServerFn({ method: 'POST' })
  .validator((data: { pin: string }) => data)
  .handler(async ({ data }) => {
    await verifyAdminPin(data.pin)
    return { valid: true }
  })

export const adminListOrders = createServerFn({ method: 'POST' })
  .validator((data: { pin: string }) => data)
  .handler(({ data }) => listOrders(data.pin))

export const adminUpdateOrder = createServerFn({ method: 'POST' })
  .validator((data: { pin: string; reference: string; status: OrderStatus; waybillNote: string }) => data)
  .handler(({ data }) => updateOrder(data.pin, data.reference, data.status, data.waybillNote))

export const createPaymentReceiptUpload = createServerFn({ method: 'POST' })
  .validator((data: { contentType?: unknown; size?: unknown }) => {
    if (!data || typeof data !== 'object') throw new Error('Receipt upload details are missing.')
    const contentType = typeof data.contentType === 'string' ? data.contentType.trim().toLowerCase() : ''
    const size = data.size
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(contentType) || typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1 || size > 10 * 1024 * 1024) throw new Error('Receipt must be a non-empty JPG, PNG, WebP, or PDF file no larger than 10 MB. Choose the receipt file again.')
    return { contentType, size }
  })
  .handler(({ data }) => createReceiptUploadUrl(data))

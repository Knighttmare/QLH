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

function validateOrder(value: OrderInput) {
  if (!value || !value.customer?.name?.trim() || !value.customer.phone?.trim() || !value.customer.email?.includes('@') || !value.customer.location?.trim()) throw new Error('Complete all customer details before continuing.')
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 40) throw new Error('Your bag is empty or contains too many items.')
  if (!Number.isInteger(value.total) || value.total < 1) throw new Error('Invalid order total.')
  for (const line of value.items) {
    if (!line.productId || !line.title || !Number.isInteger(line.quantity) || line.quantity < 1 || !Number.isInteger(line.unitPrice) || line.unitPrice < 1) throw new Error('One or more bag items are invalid.')
  }
  return value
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
    verifyAdminPin(data.pin)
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
    const contentType = typeof data.contentType === 'string' ? data.contentType : ''
    const size = data.size
    if (!contentType || typeof size !== 'number' || !Number.isSafeInteger(size)) throw new Error('Receipt upload details are invalid. Choose the receipt file again.')
    return { contentType, size }
  })
  .handler(({ data }) => createReceiptUploadUrl(data))

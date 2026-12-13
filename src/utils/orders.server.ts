import { randomBytes } from 'node:crypto'
import { getProduct } from '@/data/products'
import { closureFees, unitPrice } from './pricing'
import { verifyAdminPin } from './admin-auth.server'
import { getPublicProductPricing } from './product-pricing.server'

export type OrderStatus = 'Awaiting Payment Verification' | 'Payment Confirmed' | 'Dispatched' | 'Delivered'
export type CustomerDetails = { name: string; phone: string; email: string; location: string }
export type OrderInput = {
  customer: CustomerDetails
  items: Array<{ productId: string; title: string; quantity: number; unitPrice: number; length?: number; closure?: string; color?: string }>
  total: number
  paymentMethod: 'Paystack' | 'OPay bank transfer'
  receiptPath?: string
}

const orderStatuses: OrderStatus[] = ['Awaiting Payment Verification', 'Payment Confirmed', 'Dispatched', 'Delivered']

function getConfig() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Order storage is not configured yet. Add Supabase server settings before accepting orders.')
  return { url: url.replace(/\/$/, ''), key }
}

function headers(extra: Record<string, string> = {}) {
  const { key } = getConfig()
  return { apikey: key, Authorization: `Bearer ${key}`, ...extra }
}

function makeReference() {
  return `QLH-${Date.now().toString(36).slice(-4).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`
}

async function insertOrder(input: OrderInput, paymentStatus: 'pending' | 'paid', ref = makeReference()) {
  const { url } = getConfig()
  const response = await fetch(`${url}/rest/v1/orders`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify({
      ref,
      customer: input.customer,
      items: input.items,
      total: input.total,
      payment_method: input.paymentMethod,
      payment_status: paymentStatus,
      status: paymentStatus === 'paid' ? 'Payment Confirmed' : 'Awaiting Payment Verification',
      receipt_path: input.receiptPath ?? null,
    }),
  })
  if (!response.ok) throw new Error(`Could not save order (${response.status}). Check the Supabase orders table and server key.`)
  return ref
}

async function normalizeOrder(input: OrderInput): Promise<OrderInput> {
  const pricing = await getPublicProductPricing()
  const pricingById = new Map(pricing.map((row) => [row.productId, row]))
  const items = input.items.map((line) => {
    const product = getProduct(line.productId)
    if (!product) throw new Error('A product in this order is no longer available.')
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) throw new Error('Invalid item quantity.')
    const length = product.fixedPrice ? 10 : Number(line.length)
    const closure = product.fixedPrice ? '2x6' : String(line.closure ?? '')
    const color = String(line.color ?? '')
    const override = pricingById.get(product.id)
    if (!product.fixedPrice && (!product.lengths?.includes(length) || !Object.prototype.hasOwnProperty.call(closureFees, closure))) throw new Error('Choose a valid length and closure for each wig.')
    const availableColors = override?.isHair ? override.colors.filter((option) => option.enabled).map((option) => option.name) : product.colors
    if (availableColors && !availableColors.includes(color)) throw new Error('Choose a currently available color for each item.')
    return {
      productId: product.id,
      title: product.title,
      quantity: line.quantity,
      unitPrice: unitPrice(product, length, closure, color, override),
      ...(product.fixedPrice ? {} : { length, closure }),
      color,
    }
  })
  const total = items.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
  if (total !== input.total) throw new Error('The bag price changed. Refresh the bag and review your total.')
  return { ...input, items, total }
}

export async function saveManualOrder(input: OrderInput) {
  const safeInput = await normalizeOrder(input)
  // TODO: add Resend admin notifications after the custom domain is verified.
  return { ref: await insertOrder(safeInput, 'pending'), status: 'Awaiting Payment Verification' as const }
}

export async function initializePaystackOrder(input: OrderInput) {
  const safeInput = await normalizeOrder(input)
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) throw new Error('Paystack server initialization is not configured yet.')
  const ref = makeReference()
  await insertOrder({ ...safeInput, paymentMethod: 'Paystack' }, 'pending', ref)
  const response = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: safeInput.customer.email, amount: safeInput.total * 100, currency: 'NGN', reference: ref, channels: ['card', 'bank_transfer', 'ussd', 'bank'], metadata: { qlh_reference: ref, customer_name: safeInput.customer.name } }),
  })
  if (!response.ok) throw new Error('Paystack could not start checkout. Your QLH order is saved as awaiting payment.')
  const result = await response.json() as { status?: boolean; data?: { access_code?: string; reference?: string } }
  if (!result.status || !result.data?.access_code || result.data.reference !== ref) throw new Error('Paystack returned an invalid checkout response.')
  return { accessCode: result.data.access_code, ref }
}

export async function completePaystackOrder(reference: string) {
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) throw new Error('Paystack server verification is not configured yet.')
  const { url } = getConfig()
  const orderResponse = await fetch(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}&select=ref,total,payment_method,payment_status&limit=1`, { headers: headers() })
  if (!orderResponse.ok) throw new Error('Could not check this QLH order.')
  const orders = await orderResponse.json() as Array<{ ref: string; total: number; payment_method: string; payment_status: string }>
  const order = orders[0]
  if (!order || order.payment_method !== 'Paystack') throw new Error('The QLH payment reference was not found.')
  if (order.payment_status === 'paid') return { ref: order.ref, paid: true, status: 'Payment Confirmed' as const }
  const verify = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${secret}` } })
  if (!verify.ok) throw new Error('Paystack could not verify this payment yet.')
  const result = await verify.json() as { status?: boolean; data?: { status?: string; amount?: number; currency?: string } }
  if (!result.status || !result.data) throw new Error('Paystack could not verify this payment yet.')
  if (result.data.status !== 'success') return { ref: order.ref, paid: false, status: 'Awaiting Payment Verification' as const }
  if (result.data.currency !== 'NGN' || result.data.amount !== order.total * 100) throw new Error('The confirmed payment amount does not match this QLH order.')
  const updateResponse = await fetch(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}`, {
    method: 'PATCH', headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify({ payment_status: 'paid', status: 'Payment Confirmed', updated_at: new Date().toISOString() }),
  })
  if (!updateResponse.ok) throw new Error('Payment was verified, but QLH order status could not be updated. Contact customer care.')
  return { ref: order.ref, paid: true, status: 'Payment Confirmed' as const }
}

export async function markPaystackOrderPaid(reference: string, amount: number, currency: string) {
  const { url } = getConfig()
  const orderResponse = await fetch(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}&select=ref,total,payment_method,payment_status&limit=1`, { headers: headers() })
  if (!orderResponse.ok) throw new Error('Could not locate the QLH Paystack order.')
  const orders = await orderResponse.json() as Array<{ ref: string; total: number; payment_method: string; payment_status: string }>
  const order = orders[0]
  if (!order || order.payment_method !== 'Paystack') return false
  if (currency !== 'NGN' || amount !== order.total * 100) throw new Error('Webhook amount does not match the order.')
  if (order.payment_status === 'paid') return true
  const response = await fetch(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}`, {
    method: 'PATCH', headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify({ payment_status: 'paid', status: 'Payment Confirmed', updated_at: new Date().toISOString() }),
  })
  if (!response.ok) throw new Error('Could not update the QLH order from the payment webhook.')
  return true
}

export async function getTrackedOrder(reference: string) {
  const { url } = getConfig()
  const response = await fetch(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}&select=ref,status,created_at,waybill_note&limit=1`, { headers: headers() })
  if (!response.ok) throw new Error('Order tracking is temporarily unavailable.')
  const rows = await response.json() as Array<{ ref: string; status: OrderStatus; created_at: string; waybill_note?: string }>
  return rows[0] ?? null
}

export async function listOrders(pin: string) {
  verifyAdminPin(pin)
  const { url } = getConfig()
  const response = await fetch(`${url}/rest/v1/orders?select=*&order=created_at.desc&limit=250`, { headers: headers() })
  if (!response.ok) throw new Error('Could not load orders.')
  const rows = await response.json() as Array<Record<string, unknown> & { receipt_path?: string | null }>
  return Promise.all(rows.map(async (row) => {
    if (!row.receipt_path) return row
    const signed = await fetch(`${url}/storage/v1/object/sign/payment-receipts/${String(row.receipt_path).split('/').map(encodeURIComponent).join('/')}`, {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: 3600 }),
    })
    if (!signed.ok) return row
    const result = await signed.json() as { signedURL?: string }
    return { ...row, receipt_url: result.signedURL ? `${url}/storage/v1${result.signedURL}` : null }
  }))
}

export async function updateOrder(pin: string, reference: string, status: OrderStatus, waybillNote: string) {
  verifyAdminPin(pin)
  if (!orderStatuses.includes(status)) throw new Error('Invalid order status.')
  const { url } = getConfig()
  const response = await fetch(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}`, {
    method: 'PATCH',
    headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify({ status, ...(status === 'Payment Confirmed' ? { payment_status: 'paid' } : {}), waybill_note: waybillNote.slice(0, 400), updated_at: new Date().toISOString() }),
  })
  if (!response.ok) throw new Error('Could not update this order.')
  return { success: true }
}

export async function storeReceipt(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) throw new Error('Upload a JPG, PNG, WebP, or PDF receipt.')
  if (file.size > 10 * 1024 * 1024) throw new Error('Receipt must be 10 MB or smaller.')
  const { url } = getConfig()
  const extension = file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[1].replace('jpeg', 'jpg')
  const path = `receipts/${Date.now()}-${randomBytes(8).toString('hex')}.${extension}`
  const response = await fetch(`${url}/storage/v1/object/payment-receipts/${path}`, {
    method: 'POST',
    headers: headers({ 'Content-Type': file.type, 'x-upsert': 'false' }),
    body: file,
  })
  if (!response.ok) throw new Error('Could not upload the receipt. Check the private Supabase bucket setup.')
  return path
}

export function validStatuses() { return orderStatuses }

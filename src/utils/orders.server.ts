import { randomBytes } from 'node:crypto'
import { closureFees, unitPrice } from './pricing'
import { verifyAdminPin } from './admin-auth.server'
import { sanitizeCustomerDetails } from './checkout-input'
import { getPublicCatalogProducts, getPublicProductPricing } from './product-pricing.server'
import { fetchSupabase, getSupabaseServerConfig, supabaseAuthHeaders, supabaseResponseError } from './supabase.server'

export type OrderStatus = 'Awaiting Payment Verification' | 'Payment Confirmed' | 'Dispatched' | 'Delivered'
export type CustomerDetails = { name: string; phone: string; email: string; location: string }
export type OrderInput = {
  customer: CustomerDetails
  items: Array<{ productId: string; title: string; quantity: number; unitPrice: number; length?: number; closure?: string; color?: string }>
  total: number
  paymentMethod: 'Paystack' | 'OPay bank transfer'
  receiptPath?: string
}

type AdminOrderRow = {
  id: string
  ref: string
  customer: CustomerDetails
  items: OrderInput['items']
  total: number
  payment_method: string
  payment_status: 'pending' | 'paid'
  status: OrderStatus
  receipt_path?: string | null
  waybill_note: string
  created_at: string
  updated_at: string
  receipt_url?: string
  receipt_error?: string
}

const orderStatuses: OrderStatus[] = ['Awaiting Payment Verification', 'Payment Confirmed', 'Dispatched', 'Delivered']

function getConfig() {
  return getSupabaseServerConfig()
}

function headers(extra: Record<string, string> = {}) {
  const { serviceRoleKey } = getConfig()
  return supabaseAuthHeaders(serviceRoleKey, extra)
}

function makeReference() {
  return `QLH-${Date.now().toString(36).slice(-4).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`
}

async function insertOrder(input: OrderInput, paymentStatus: 'pending' | 'paid', ref = makeReference()) {
  const { url } = getConfig()
  const response = await fetchSupabase(`${url}/rest/v1/orders`, {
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
  }, 'saving the order')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not save the order')
  return ref
}

async function normalizeOrder(input: OrderInput): Promise<OrderInput> {
  const customer = sanitizeCustomerDetails(input.customer)
  if (!Number.isSafeInteger(input.total) || input.total < 1 || !Array.isArray(input.items) || input.items.length < 1 || input.items.length > 40) throw new Error('The order details or total are invalid.')
  if (input.paymentMethod !== 'Paystack' && input.paymentMethod !== 'OPay bank transfer') throw new Error('Choose a supported payment method.')
  if (input.receiptPath !== undefined && !/^receipts\/\d+-[a-f0-9]{16}\.(?:jpg|png|webp|pdf)$/.test(input.receiptPath)) throw new Error('The receipt upload reference is invalid. Upload your receipt again.')
  const pricing = await getPublicProductPricing()
  const catalog = await getPublicCatalogProducts()
  const catalogById = new Map(catalog.map((product) => [product.id, product]))
  const pricingById = new Map(pricing.map((row) => [row.productId, row]))
  const items = input.items.map((line) => {
    const product = catalogById.get(line.productId)
    if (!product) throw new Error('A product in this order is no longer available.')
    if (product.inStock === false) throw new Error(`${product.title} is currently sold out.`)
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) throw new Error('Invalid item quantity.')
    const configurableHair = (product.isHair ?? product.category !== 'Accessories') && !product.fixedPrice
    const length = configurableHair ? Number(line.length) : 10
    const closure = configurableHair ? String(line.closure ?? '') : '2x6'
    const color = String(line.color ?? '')
    const override = pricingById.get(product.id)
    if (configurableHair && (!product.lengths?.includes(length) || !product.closures?.includes(closure) || !Object.prototype.hasOwnProperty.call(closureFees, closure))) throw new Error('Choose a valid length and closure for each wig.')
    const availableColors = override?.isHair ? override.colors.filter((option) => option.enabled).map((option) => option.name) : product.colors
    if (availableColors && !availableColors.includes(color)) throw new Error('Choose a currently available color for each item.')
    return {
      productId: product.id,
      title: product.title,
      quantity: line.quantity,
      unitPrice: unitPrice(product, length, closure, color, override),
      ...(configurableHair ? { length, closure } : {}),
      color,
    }
  })
  const total = items.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
  if (total !== input.total) throw new Error('The bag price changed. Refresh the bag and review your total.')
  return { ...input, customer, items, total }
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
  if (typeof reference !== 'string' || !/^QLH-[A-Z0-9]{8}$/.test(reference)) throw new Error('The QLH payment reference is invalid.')
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) throw new Error('Paystack server verification is not configured yet.')
  const { url } = getConfig()
  const orderResponse = await fetchSupabase(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}&select=ref,total,payment_method,payment_status&limit=1`, { headers: headers() }, 'checking the QLH order')
  if (!orderResponse.ok) throw await supabaseResponseError(orderResponse, 'Could not check the QLH order')
  const orders = await orderResponse.json() as Array<{ ref: string; total: number; payment_method: string; payment_status: string }>
  const order = orders[0]
  if (!order || order.payment_method !== 'Paystack') throw new Error('The QLH payment reference was not found.')
  if (order.payment_status === 'paid') return { ref: order.ref, paid: true, status: 'Payment Confirmed' as const }
  const verify = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${secret}` } })
  if (!verify.ok) throw new Error('Paystack could not verify this payment yet.')
  const result = await verify.json() as { status?: boolean; data?: { status?: string; amount?: number; currency?: string; reference?: string } }
  if (!result.status || !result.data) throw new Error('Paystack could not verify this payment yet.')
  if (result.data.reference !== order.ref) throw new Error('Paystack returned a different payment reference for this QLH order.')
  if (result.data.status !== 'success') return { ref: order.ref, paid: false, status: 'Awaiting Payment Verification' as const }
  if (result.data.currency !== 'NGN' || result.data.amount !== order.total * 100) throw new Error('The confirmed payment amount does not match this QLH order.')
  const updateResponse = await fetchSupabase(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}`, {
    method: 'PATCH', headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify({ payment_status: 'paid', status: 'Payment Confirmed', updated_at: new Date().toISOString() }),
  }, 'updating the payment status')
  if (!updateResponse.ok) throw await supabaseResponseError(updateResponse, 'Payment was verified, but the QLH order status could not be updated. Contact customer care')
  return { ref: order.ref, paid: true, status: 'Payment Confirmed' as const }
}

export async function markPaystackOrderPaid(reference: string, amount: number, currency: string) {
  if (typeof reference !== 'string' || !/^QLH-[A-Z0-9]{8}$/.test(reference) || !Number.isSafeInteger(amount) || typeof currency !== 'string') throw new Error('The Paystack payment event details are invalid.')
  const { url } = getConfig()
  const orderResponse = await fetchSupabase(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}&select=ref,total,payment_method,payment_status&limit=1`, { headers: headers() }, 'locating the QLH Paystack order')
  if (!orderResponse.ok) throw await supabaseResponseError(orderResponse, 'Could not locate the QLH Paystack order')
  const orders = await orderResponse.json() as Array<{ ref: string; total: number; payment_method: string; payment_status: string }>
  const order = orders[0]
  if (!order || order.payment_method !== 'Paystack') return false
  if (currency !== 'NGN' || amount !== order.total * 100) throw new Error('Webhook amount does not match the order.')
  if (order.payment_status === 'paid') return true
  const response = await fetchSupabase(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}`, {
    method: 'PATCH', headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify({ payment_status: 'paid', status: 'Payment Confirmed', updated_at: new Date().toISOString() }),
  }, 'updating the QLH order from the payment webhook')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not update the QLH order from the payment webhook')
  return true
}

export async function getTrackedOrder(reference: string) {
  const { url } = getConfig()
  const response = await fetchSupabase(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}&select=ref,status,created_at,waybill_note&limit=1`, { headers: headers() }, 'looking up order tracking')
  if (!response.ok) throw await supabaseResponseError(response, 'Order tracking is temporarily unavailable')
  const rows = await response.json() as Array<{ ref: string; status: OrderStatus; created_at: string; waybill_note?: string }>
  return rows[0] ?? null
}

export async function listOrders(pin: string) {
  await verifyAdminPin(pin)
  const { url } = getConfig()
  const response = await fetchSupabase(`${url}/rest/v1/orders?select=*&order=created_at.desc&limit=250`, { headers: headers() }, 'loading admin orders')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not load orders')
  const rows = await response.json() as AdminOrderRow[]
  return Promise.all(rows.map(async (row) => {
    if (!row.receipt_path) return row
    const signed = await fetchSupabase(`${url}/storage/v1/object/sign/payment-receipts/${String(row.receipt_path).split('/').map(encodeURIComponent).join('/')}`, {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: 3600 }),
    }, 'creating a private receipt link')
    if (!signed.ok) return { ...row, receipt_error: (await supabaseResponseError(signed, 'Could not create a private receipt link')).message }
    const result = await signed.json() as { signedURL?: string }
    return result.signedURL
      ? { ...row, receipt_url: `${url}/storage/v1${result.signedURL}` }
      : { ...row, receipt_error: 'Supabase Storage did not return a signed download URL.' }
  }))
}

export async function updateOrder(pin: string, reference: string, status: OrderStatus, waybillNote: string) {
  await verifyAdminPin(pin)
  if (typeof reference !== 'string' || !/^QLH-[A-Z0-9]{8}$/.test(reference)) throw new Error('The QLH order reference is invalid.')
  if (!orderStatuses.includes(status)) throw new Error('Invalid order status.')
  if (typeof waybillNote !== 'string') throw new Error('Enter a valid waybill or delivery note.')
  const safeWaybillNote = waybillNote.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400)
  const { url } = getConfig()
  const response = await fetchSupabase(`${url}/rest/v1/orders?ref=eq.${encodeURIComponent(reference)}`, {
    method: 'PATCH',
    headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify({ status, ...(status === 'Payment Confirmed' ? { payment_status: 'paid' } : {}), waybill_note: safeWaybillNote, updated_at: new Date().toISOString() }),
  }, 'updating an admin order')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not update this order')
  return { success: true }
}

const receiptMimeTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
} as const

export async function createReceiptUploadUrl(file: { contentType: string; size: number }) {
  if (!file || typeof file.contentType !== 'string' || !Object.prototype.hasOwnProperty.call(receiptMimeTypes, file.contentType)) throw new Error('Upload a JPG, PNG, WebP, or PDF receipt.')
  if (!Number.isSafeInteger(file.size) || file.size < 1) throw new Error('The selected receipt file is empty or invalid.')
  if (file.size > 10 * 1024 * 1024) throw new Error('Receipt must be 10 MB or smaller.')

  const { url, serviceRoleKey } = getConfig()
  const extension = receiptMimeTypes[file.contentType as keyof typeof receiptMimeTypes]
  const path = `receipts/${Date.now()}-${randomBytes(8).toString('hex')}.${extension}`
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  const response = await fetchSupabase(`${url}/storage/v1/object/upload/sign/payment-receipts/${encodedPath}`, {
    method: 'POST',
    headers: supabaseAuthHeaders(serviceRoleKey, { 'x-upsert': 'false' }),
  }, 'preparing a receipt upload')

  if (!response.ok) throw await supabaseResponseError(response, 'Could not prepare the receipt upload')
  const result = await response.json() as { token?: unknown }
  if (typeof result.token !== 'string' || !result.token) throw new Error('Supabase Storage did not return a valid receipt upload token. Check the payment-receipts bucket setup.')

  const uploadUrl = new URL(`/storage/v1/object/upload/sign/payment-receipts/${encodedPath}`, url)
  uploadUrl.searchParams.set('token', result.token)
  return { path, uploadUrl: uploadUrl.toString() }
}

export function validStatuses() { return orderStatuses }

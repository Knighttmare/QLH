import type { CustomerDetails } from './orders.server'

function cleanText(value: unknown, label: string, maxLength: number) {
  if (typeof value !== 'string') throw new Error(`Enter a valid ${label}.`)
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!clean || clean.length > maxLength) throw new Error(`Enter a ${label} no longer than ${maxLength} characters.`)
  return clean
}

export function sanitizeCustomerDetails(value: unknown): CustomerDetails {
  if (!value || typeof value !== 'object') throw new Error('Complete all customer details before continuing.')
  const customer = value as Record<string, unknown>
  const name = cleanText(customer.name, 'name', 80)
  const phone = cleanText(customer.phone, 'phone number', 32)
  const phoneDigits = phone.replace(/\D/g, '')
  if (!/^\+?[0-9().\s-]+$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15 || (phone.includes('+') && !phone.startsWith('+'))) {
    throw new Error('Enter a valid phone number with 7 to 15 digits.')
  }
  const email = cleanText(customer.email, 'email address', 254).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.')
  const location = cleanText(customer.location, 'delivery location', 200)
  return { name, phone, email, location }
}

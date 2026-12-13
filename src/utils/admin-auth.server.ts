import { createHmac, timingSafeEqual } from 'node:crypto'
import { getRequestHeader } from '@tanstack/react-start/server'
import { fetchSupabase, getSupabaseServerConfig, supabaseAuthHeaders, supabaseResponseError } from './supabase.server'

const LOCKOUT_RPC = 'record_admin_pin_attempt'

export async function verifyAdminPin(pin: string) {
  const expected = process.env.ADMIN_PIN?.trim()
  if (!expected) throw new Error('Admin access is not configured. Set ADMIN_PIN on the server.')
  const { url, serviceRoleKey } = getSupabaseServerConfig()

  // Vercel replaces x-forwarded-for at its edge. Never trust a browser-supplied
  // IP header on other hosts; local development uses a single local bucket.
  const forwardedFor = getRequestHeader('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = process.env.VERCEL === '1' ? forwardedFor : (forwardedFor || 'local-development')
  if (!ip) throw new Error('Admin PIN protection could not identify this request. Check the hosting proxy configuration.')
  const clientHash = createHmac('sha256', expected).update(`qlh-admin-pin:${ip}`).digest('hex')

  const suppliedPin = typeof pin === 'string' ? pin.trim() : ''
  // Compare fixed-length digests so the comparison does not disclose PIN length.
  const expectedDigest = createHmac('sha256', expected).update(expected).digest()
  const suppliedDigest = createHmac('sha256', expected).update(suppliedPin).digest()
  const pinValid = suppliedPin.length > 0 && timingSafeEqual(expectedDigest, suppliedDigest)

  const response = await fetchSupabase(`${url}/rest/v1/rpc/${LOCKOUT_RPC}`, {
    method: 'POST',
    headers: supabaseAuthHeaders(serviceRoleKey, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ p_client_hash: clientHash, p_pin_valid: pinValid }),
  }, 'checking admin PIN protection')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not check admin PIN protection. Run the admin PIN lockout SQL in supabase/schema.sql')
  const result = await response.json() as { locked?: boolean; retry_after_seconds?: number }
  if (result.locked) {
    const days = Math.ceil((result.retry_after_seconds ?? 60) / 86400)
    const hours = Math.ceil((result.retry_after_seconds ?? 60) / 3600)
    const wait = days >= 1 ? `${days} day${days === 1 ? '' : 's'}` : `${hours} hour${hours === 1 ? '' : 's'}`
    throw new Error(`Too many incorrect admin PIN attempts. Try again in about ${wait}.`)
  }
  if (!pinValid) throw new Error('Incorrect admin PIN.')
}

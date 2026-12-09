import { createHmac, timingSafeEqual } from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { markPaystackOrderPaid } from '@/utils/orders.server'

function matches(received: string, expected: Buffer) {
  if (!/^[0-9a-f]{128}$/i.test(received)) return false
  const supplied = Buffer.from(received, 'hex')
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

function validSignature(rawBody: Buffer, request: Request) {
  const modern = request.headers.get('paystack-signature')
  const webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET
  if (modern && webhookSecret) {
    const parts = modern.split(',').map((part) => part.trim())
    const timestamp = parts.find((part) => part.startsWith('t='))?.slice(2)
    const time = Number(timestamp)
    if (!timestamp || !Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > 300) return false
    const payload = Buffer.concat([Buffer.from(`${timestamp}.`), rawBody])
    const expected = createHmac('sha512', webhookSecret).update(payload).digest()
    return parts.filter((part) => part.startsWith('v1=')).some((part) => {
      const signature = part.slice(3).split(':').slice(1).join(':')
      return matches(signature, expected)
    })
  }

  const legacy = request.headers.get('x-paystack-signature')
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!legacy || !secret) return false
  return matches(legacy, createHmac('sha512', secret).update(rawBody).digest())
}

export const Route = createFileRoute('/api/paystack-webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = Buffer.from(await request.arrayBuffer())
        if (!validSignature(rawBody, request)) return new Response('Invalid Paystack signature', { status: 401 })
        try {
          const event = JSON.parse(rawBody.toString('utf8')) as { event?: string; data?: { reference?: string; amount?: number; currency?: string } }
          if (event.event === 'charge.success' && event.data?.reference && Number.isInteger(event.data.amount) && event.data.currency) {
            await markPaystackOrderPaid(event.data.reference, event.data.amount!, event.data.currency)
          }
          return Response.json({ received: true })
        } catch {
          return new Response('Could not process the payment event', { status: 500 })
        }
      },
    },
  },
})

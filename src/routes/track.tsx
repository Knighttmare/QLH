import { useEffect, useState, type FormEvent } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowUpRight, Check, Circle, LoaderCircle, PackageCheck } from 'lucide-react'
import { trackOrder } from '@/utils/orders.functions'
import type { OrderStatus } from '@/utils/orders.server'
import { seoHead } from '@/utils/seo'

type Search = { ref?: string }
export const Route = createFileRoute('/track')({
  head: () => seoHead('Track Your QLH Order | Qween’s Luxe House', 'Look up your Qween’s Luxe House order status using the reference shared after checkout.', '/track'),
  validateSearch: (search: Record<string, unknown>): Search => ({ ref: typeof search.ref === 'string' ? search.ref : undefined }),
  component: TrackPage,
})

const steps: OrderStatus[] = ['Awaiting Payment Verification', 'Payment Confirmed', 'Dispatched', 'Delivered']

function TrackPage() {
  const { ref = '' } = Route.useSearch()
  const navigate = useNavigate({ from: '/track' })
  const [value, setValue] = useState(ref)
  const [order, setOrder] = useState<Awaited<ReturnType<typeof trackOrder>> | null>(null)
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { setValue(ref); if (ref) void lookup(ref) }, [ref])
  async function lookup(reference: string) {
    setLoading(true); setError(''); setSearched(true)
    try { const result = await trackOrder({ data: { reference } }); setOrder(result) }
    catch (reason) { setOrder(null); setError(reason instanceof Error ? reason.message : 'Tracking is unavailable right now.') }
    finally { setLoading(false) }
  }
  function submit(event: FormEvent) { event.preventDefault(); const clean = value.trim().toUpperCase(); if (clean) void navigate({ search: { ref: clean } }) }
  const currentIndex = order ? Math.max(0, steps.indexOf(order.status)) : -1

  return <section className="track-page"><div className="track-card"><div className="track-card-head"><div className="track-icon"><PackageCheck size={25} /></div><span className="eyebrow">Here for the journey</span><h1>Track your order<span className="gold-period">.</span></h1><p>Enter your QLH reference to see where your order is.</p></div>
    <form className="track-page-form" onSubmit={submit}><input value={value} onChange={(event) => setValue(event.target.value)} placeholder="Example: QLH-ABC123" aria-label="QLH order reference" /><button className="button button-dark" type="submit">Find my order <ArrowUpRight size={16} /></button></form>
    {loading && <div className="track-message"><LoaderCircle className="spin" /> Looking up your order…</div>}
    {error && <div className="track-message track-error">{error}</div>}
    {!loading && searched && !error && !order && <div className="track-message">We couldn’t find that QLH reference. Check the code and try again.</div>}
    {order && <div className="tracking-result"><div className="tracking-result-head"><div><small>ORDER REFERENCE</small><b>{order.ref}</b></div><span className="status-pill">{order.status}</span></div><div className="timeline">{steps.map((step, index) => <div className={`timeline-step ${index <= currentIndex ? 'complete' : ''} ${index === currentIndex ? 'current' : ''}`} key={step}><div className="timeline-icon">{index < currentIndex ? <Check size={14} /> : index === currentIndex ? <span /> : <Circle size={12} />}</div><div><b>{step}</b>{index === currentIndex && <small>Current update</small>}</div></div>)}</div>{order.waybill_note && <p className="waybill-note"><b>Delivery note:</b> {order.waybill_note}</p>}<p className="tracking-help">Need help? <a href="https://wa.me/2349093784721">Message QLH on WhatsApp ↗</a></p></div>}
    <div className="track-card-footer">Orders remain at <b>Awaiting Payment Verification</b> until QLH confirms a manual transfer.</div>
  </div></section>
}

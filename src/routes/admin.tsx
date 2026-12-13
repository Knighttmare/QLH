import { useMemo, useState, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ArrowDownToLine, Check, ClipboardList, LoaderCircle, LockKeyhole, LogOut, Search, ShieldCheck, Tags } from 'lucide-react'
import { toast } from 'sonner'
import { adminCheckPin, adminListOrders, adminUpdateOrder } from '@/utils/orders.functions'
import type { OrderStatus } from '@/utils/orders.server'
import { formatNaira } from '@/utils/pricing'
import { AdminPricingManager } from '@/components/AdminPricingManager'
import { seoHead } from '@/utils/seo'

export const Route = createFileRoute('/admin')({ head: () => seoHead('Store Admin | Qween’s Luxe House', 'Protected Qween’s Luxe House order and product pricing dashboard.', '/admin', true), component: AdminPage })

type OrderRow = {
  ref: string
  status: OrderStatus
  payment_status: 'pending' | 'paid'
  payment_method: string
  total: number
  customer: { name: string; phone: string; email: string; location: string }
  items: Array<{ title: string; quantity: number; length?: number; closure?: string; color?: string }>
  created_at: string
  waybill_note: string
  receipt_url?: string | null
  receipt_error?: string
}
const statuses: OrderStatus[] = ['Awaiting Payment Verification', 'Payment Confirmed', 'Dispatched', 'Delivered']

function AdminPage() {
  const [pin, setPin] = useState('')
  const [authed, setAuthed] = useState(false)
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [section, setSection] = useState<'orders' | 'pricing'>('orders')

  async function load() { setBusy(true); try { setOrders(await adminListOrders({ data: { pin } }) as OrderRow[]) } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not load orders') } finally { setBusy(false) } }
  async function login(event: FormEvent) {
    event.preventDefault(); setBusy(true)
    try { await adminCheckPin({ data: { pin } }); setAuthed(true); setOrders(await adminListOrders({ data: { pin } }) as OrderRow[]) }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not sign in') }
    finally { setBusy(false) }
  }
  async function update(row: OrderRow, next: OrderStatus) {
    setBusy(true)
    try { await adminUpdateOrder({ data: { pin, reference: row.ref, status: next, waybillNote: notes[row.ref] ?? row.waybill_note ?? '' } }); toast.success(`${row.ref} updated`); await load() }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not update order') }
    finally { setBusy(false) }
  }

  const visible = useMemo(() => orders.filter((row) => {
    const haystack = [row.ref, row.customer?.name, row.customer?.phone, row.customer?.email, row.customer?.location, row.waybill_note, ...row.items.map((item) => item.title)].join(' ').toLowerCase()
    return (filter === 'All' || row.status === filter) && (!query || haystack.includes(query.toLowerCase()))
  }), [orders, filter, query])
  const pending = orders.filter((row) => row.status === 'Awaiting Payment Verification').length
  const paid = orders.filter((row) => row.payment_status === 'paid').length
  const today = orders.filter((row) => new Date(row.created_at).toDateString() === new Date().toDateString()).length

  if (!authed) return <section className="admin-login-page"><form className="admin-login" onSubmit={login}><div className="admin-lock"><LockKeyhole size={24} /></div><span className="eyebrow">Qween’s Luxe House</span><h1>Admin sign in</h1><p>Enter your store PIN to view and manage orders.</p><label>Admin PIN<input type="password" inputMode="numeric" autoComplete="current-password" value={pin} onChange={(event) => setPin(event.target.value)} /></label><button className="button button-dark" type="submit" disabled={busy || !pin}>{busy ? <LoaderCircle className="spin" /> : <ShieldCheck size={16} />} Unlock dashboard</button><small>Access is checked on the server for every order action.</small></form></section>

  return <section className="admin-page"><div className="admin-heading"><div><span className="eyebrow">Qlh operations</span><h1>Store dashboard<span className="gold-period">.</span></h1><p>Manage customer orders and product prices.</p></div><button className="admin-logout" onClick={() => { setAuthed(false); setPin(''); setOrders([]); setSection('orders') }}><LogOut size={15} /> Sign out</button></div>
    <nav className="admin-tabs" aria-label="Admin sections"><button type="button" className={section === 'orders' ? 'active' : ''} onClick={() => setSection('orders')}><ClipboardList size={16} /> Orders</button><button type="button" className={section === 'pricing' ? 'active' : ''} onClick={() => setSection('pricing')}><Tags size={16} /> Products & Pricing</button></nav>
    {section === 'pricing' ? <AdminPricingManager pin={pin} /> : <>
    <div className="admin-metrics"><div><small>ORDERS TODAY</small><b>{today}</b><span>Created today</span></div><div><small>AWAITING PAYMENT</small><b>{pending}</b><span>Need verification</span></div><div><small>PAYMENT CONFIRMED</small><b>{paid}</b><span>Ready to move</span></div><div><small>ALL ORDERS</small><b>{orders.length}</b><span>Latest 250 records</span></div></div>
    <div className="admin-table-head"><div><h2><ClipboardList size={19} /> Orders</h2><span>{visible.length} shown</span></div><button className="admin-refresh" disabled={busy} onClick={load}><ArrowDownToLine size={15} /> Refresh</button></div>
    <div className="admin-filters"><div className="admin-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search reference, item, customer, note…" /></div><select value={filter} onChange={(event) => setFilter(event.target.value)}><option>All</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select></div>
    <div className="admin-orders">{visible.map((row) => <article className="admin-order" key={row.ref}><div className="admin-order-top"><div><small>REFERENCE · {new Date(row.created_at).toLocaleString()}</small><h3>{row.ref}</h3></div><span className={`status-pill status-${statuses.indexOf(row.status)}`}>{row.status}</span></div>
      <div className="admin-order-grid"><div><small>CUSTOMER</small><b>{row.customer?.name}</b><a href={`tel:${row.customer?.phone}`}>{row.customer?.phone}</a><a href={`mailto:${row.customer?.email}`}>{row.customer?.email}</a><span>{row.customer?.location}</span></div><div><small>ITEMS</small>{row.items.map((item, index) => <span key={index}>{item.quantity}× {item.title}{item.length ? ` · ${item.length} in / ${item.closure}` : ''}{item.color ? ` · ${item.color}` : ''}</span>)}</div><div><small>PAYMENT</small><b>{formatNaira(row.total)}</b><span>{row.payment_method}</span><span>{row.payment_status === 'paid' ? 'Paid' : 'Awaiting verification'}</span>{row.receipt_url && <a href={row.receipt_url} target="_blank" rel="noreferrer">View receipt ↗</a>}{row.receipt_error && <span className="admin-receipt-error">Receipt link unavailable: {row.receipt_error}</span>}</div></div>
      <div className="admin-order-actions"><label>Waybill or delivery note<input value={notes[row.ref] ?? row.waybill_note ?? ''} onChange={(event) => setNotes({ ...notes, [row.ref]: event.target.value })} placeholder="Add courier, waybill or delivery details" /></label><div><select aria-label="Set order status" value={row.status} onChange={(event) => void update(row, event.target.value as OrderStatus)}>{statuses.map((status) => <option key={status}>{status}</option>)}</select><button disabled={busy} className="button button-primary" onClick={() => void update(row, row.status)}><Check size={15} /> Save update</button></div></div>
    </article>)}{!visible.length && <div className="admin-empty">No orders match those filters.</div>}</div>
    </>}
    {busy && <div className="admin-busy"><LoaderCircle className="spin" /> Updating orders…</div>}
  </section>
}

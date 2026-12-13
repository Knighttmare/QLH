import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowUpRight, Check, Copy, LoaderCircle, Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { toast } from 'sonner'
import { useStore } from './StoreProvider'
import { cartSubtotal, whatsappOrderUrl, type CartLine } from '@/utils/cart'
import { formatNaira } from '@/utils/pricing'
import { createOrder, createPaymentReceiptUpload, initializePaystackCheckout, verifyPaystackOrder } from '@/utils/orders.functions'
import { updateDocumentMetadata } from '@/utils/seo'

type Customer = { name: string; phone: string; email: string; location: string }
const emptyCustomer: Customer = { name: '', phone: '', email: '', location: '' }

export function CartDrawer() {
  const { lines, cartOpen, setCartOpen, removeLine, setQuantity, clearCart } = useStore()
  const [method, setMethod] = useState<'paystack' | 'opay'>('paystack')
  const [customer, setCustomer] = useState(emptyCustomer)
  const [receipt, setReceipt] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const subtotal = cartSubtotal(lines)
  const paystackKey = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY as string | undefined

  useEffect(() => {
    if (!cartOpen) return
    const previousTitle = document.title
    const descriptionTag = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    const previousDescription = descriptionTag?.content ?? ''
    const openGraphTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')
    const previousOpenGraphTitle = openGraphTitle?.content ?? ''
    const openGraphDescription = document.querySelector<HTMLMetaElement>('meta[property="og:description"]')
    const previousOpenGraphDescription = openGraphDescription?.content ?? ''
    updateDocumentMetadata('Your QLH Bag & Checkout | Qween’s Luxe House', 'Review the items in your Qween’s Luxe House bag, add your delivery details, and choose a payment method.')
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setCartOpen(false) }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; updateDocumentMetadata(previousTitle, previousDescription); if (openGraphTitle) openGraphTitle.content = previousOpenGraphTitle; if (openGraphDescription) openGraphDescription.content = previousOpenGraphDescription }
  }, [cartOpen, setCartOpen])

  const validCustomer = Object.values(customer).every((value) => value.trim()) && customer.email.includes('@')
  const input = (paymentMethod: 'Paystack' | 'OPay bank transfer', receiptPath?: string, paystackReference?: string) => ({
    customer,
    items: lines.map((line: CartLine) => ({ productId: line.productId, title: line.title, quantity: line.quantity, unitPrice: line.unitPrice, length: line.length, closure: line.closure, color: line.color })),
    total: subtotal,
    paymentMethod,
    ...(receiptPath ? { receiptPath } : {}),
    ...(paystackReference ? { paystackReference } : {}),
  })

  async function completeOrder(ref: string) {
    const link = whatsappOrderUrl(ref, customer, lines, subtotal)
    clearCart()
    setCartOpen(false)
    toast.success(`QLH order ${ref} created. Opening WhatsApp…`)
    window.location.assign(link)
  }

  async function pay(event: FormEvent) {
    event.preventDefault()
    if (!lines.length) return
    if (!validCustomer) { toast.error('Please complete your name, phone, email, and delivery location.'); return }
    setBusy(true)
    try {
      if (method === 'opay') {
        if (!receipt) throw new Error('Upload your OPay receipt to continue.')
        const upload = await createPaymentReceiptUpload({ data: { contentType: receipt.type, size: receipt.size } })
        let uploaded: Response
        try {
          uploaded = await fetch(upload.uploadUrl, { method: 'PUT', headers: { 'Content-Type': receipt.type }, body: receipt })
        } catch {
          throw new Error('Could not connect to Supabase Storage to upload the receipt. Check your internet connection and Supabase project URL, then try again.')
        }
        if (!uploaded.ok) {
          let detail = ''
          try {
            const body = await uploaded.text()
            try {
              const payload = JSON.parse(body) as { message?: string; error?: string; error_description?: string }
              detail = payload.message || payload.error_description || payload.error || ''
            } catch {
              detail = body.replace(/\s+/g, ' ').slice(0, 180)
            }
          } catch {
            // Use the HTTP status if Storage does not return JSON.
          }
          throw new Error(`Receipt upload failed (HTTP ${uploaded.status}${detail ? `: ${detail}` : ''}). Check the payment-receipts bucket setup and try again.`)
        }
        const receiptPath = upload.path
        const result = await createOrder({ data: input('OPay bank transfer', receiptPath) })
        await completeOrder(result.ref)
      } else {
        if (!paystackKey) throw new Error('Add the Paystack public key to enable online checkout.')
        const pending = await initializePaystackCheckout({ data: input('Paystack') })
        const { default: Paystack } = await import('@paystack/inline-js')
        new Paystack().resumeTransaction(pending.accessCode)
        let checks = 0
        const poll = window.setInterval(async () => {
          checks += 1
          try {
            const result = await verifyPaystackOrder({ data: { reference: pending.ref } })
            if (result.paid) {
              window.clearInterval(poll)
              await completeOrder(result.ref)
              return
            }
          } catch (error) {
            window.clearInterval(poll)
            setBusy(false)
            toast.error(error instanceof Error ? error.message : 'Payment verification failed. Contact QLH before retrying.')
            return
          }
          if (checks >= 100) {
            window.clearInterval(poll)
            toast.info(`Payment for ${pending.ref} is still processing. The order reference is included in WhatsApp.`)
            await completeOrder(pending.ref)
          }
        }, 3000)
      }
    } catch (error) {
      setBusy(false)
      toast.error(error instanceof Error ? error.message : 'We could not complete your order.')
    }
  }

  async function copyAccount() {
    await navigator.clipboard.writeText('OPay | Omoye Agana | 9151655131')
    setCopied(true)
    toast.success('OPay details copied')
    window.setTimeout(() => setCopied(false), 1800)
  }

  if (!cartOpen) return null
  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false) }}>
    <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="bag-title">
      <div className="cart-head"><button type="button" className="back-link" onClick={() => setCartOpen(false)}><ArrowLeft size={17} /> Continue shopping</button><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close bag"><X /></button></div>
      <div className="cart-title-row"><div><span className="eyebrow">Your QLH edit</span><h2 id="bag-title">The bag<span className="gold-period">.</span></h2></div><span className="cart-count-pill">{lines.reduce((sum, line) => sum + line.quantity, 0)} items</span></div>
      <div className="cart-scroll">
        {lines.length === 0 ? <div className="empty-cart"><ShoppingBag size={34} /><h3>Your bag is waiting.</h3><p>Choose a style to begin your QLH edit.</p><button className="button button-dark" onClick={() => setCartOpen(false)}>Explore the collection</button></div> : <>
          <div className="cart-lines">{lines.map((line) => <div className="cart-line" key={line.key}>
            <img src={line.image} alt="" width={75} height={91} loading="lazy" decoding="async" /><div className="cart-line-copy"><b>{line.title}</b><small>{line.length ? `${line.length} in · ${line.closure} · ` : ''}{line.color}</small><strong>{formatNaira(line.unitPrice * line.quantity)}</strong>
              <div className="quantity-control"><button onClick={() => setQuantity(line.key, line.quantity - 1)} aria-label="Decrease quantity"><Minus size={13} /></button><span>{line.quantity}</span><button onClick={() => setQuantity(line.key, line.quantity + 1)} aria-label="Increase quantity"><Plus size={13} /></button></div>
            </div><button className="remove-line" onClick={() => removeLine(line.key)} aria-label={`Remove ${line.title}`}><X size={16} /></button>
          </div>)}</div>
          <div className="cart-total"><span>Items total</span><strong>{formatNaira(subtotal)}</strong></div>
          <p className="delivery-note"><b>Delivery is not included.</b> Your courier will confirm the nationwide delivery price separately.</p>
          <form className="checkout-form" onSubmit={pay}>
            <span className="eyebrow">Where should we send it?</span><h3>Customer details</h3>
            <div className="checkout-fields"><label>Name or nickname<input required autoComplete="name" value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} placeholder="Your name" /></label><label>Phone number<input required autoComplete="tel" value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} placeholder="+234" /></label><label>Email address<input required type="email" autoComplete="email" value={customer.email} onChange={(event) => setCustomer({ ...customer, email: event.target.value })} placeholder="you@example.com" /></label><label className="full-field">Where are we delivering your order to?<input required autoComplete="street-address" value={customer.location} onChange={(event) => setCustomer({ ...customer, location: event.target.value })} placeholder="e.g. Uselu Market, Benin City" /><small className="delivery-location-help">Keep it short and include a nearby landmark or the closest park to help the courier find you.</small></label></div>
            <span className="eyebrow payment-eyebrow">Choose a payment method</span>
            <div className="payment-tabs"><button type="button" className={method === 'paystack' ? 'active' : ''} onClick={() => setMethod('paystack')}><span className="payment-mark">P</span><span>Paystack<small>Card · Bank · USSD</small></span></button><button type="button" className={method === 'opay' ? 'active' : ''} onClick={() => setMethod('opay')}><span className="payment-mark opay">O</span><span>OPay transfer<small>Upload receipt</small></span></button></div>
            {method === 'opay' && <div className="transfer-box"><div><small>QWEEN'S LUXE HOUSE · OPay</small><b>Omoye Agana</b><strong>9151655131</strong></div><button type="button" className="copy-button" onClick={copyAccount}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy'}</button><label className="receipt-upload">{receipt ? <Check size={16} /> : <Plus size={16} />}<span>{receipt ? receipt.name : 'Attach payment receipt (image or PDF)'}</span><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setReceipt(event.target.files?.[0] ?? null)} /></label></div>}
            <button className="button button-primary checkout-button" type="submit" disabled={busy || !lines.length}>{busy ? <><LoaderCircle className="spin" size={16} /> Processing…</> : method === 'paystack' ? <>Pay {formatNaira(subtotal)} <ArrowUpRight size={17} /></> : <>Confirm transfer order <ArrowUpRight size={17} /></>}</button>
            <p className="checkout-fine">Your order reference and item total will be sent to QLH on WhatsApp. Delivery is quoted separately. Your details are saved with the order.</p>
          </form>
        </>}
      </div>
    </aside>
  </div>
}

import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Eye, Heart, ShoppingBag } from 'lucide-react'
import { toast } from 'sonner'
import type { Product } from '@/data/products'
import { colorOptions, productPhoto } from '@/data/color-photos'
import { formatNaira, unitPrice } from '@/utils/pricing'
import { cartLine } from '@/utils/cart'
import { useStore } from './StoreProvider'
import { TryOnModal } from './TryOnModal'

type Props = { product: Product; initialLength?: number; initialClosure?: string; autoScroll?: boolean }

export function ProductCard({ product, initialLength, initialClosure, autoScroll = false }: Props) {
  const [length, setLength] = useState(initialLength ?? 20)
  const [closure, setClosure] = useState(initialClosure ?? '5x5')
  const [color, setColor] = useState('Black')
  const [displayImage, setDisplayImage] = useState(product.image)
  const [tryOn, setTryOn] = useState(false)
  const { addLine, setCartOpen } = useStore()
  const cardRef = useRef<HTMLElement>(null)
  const price = unitPrice(product, length, closure)
  const selectedColor = colorOptions.find((item) => item.name === color)

  useEffect(() => { let active = true; void productPhoto(product.image, color).then((source) => { if (active) setDisplayImage(source) }); return () => { active = false } }, [product.image, color])
  useEffect(() => { if (initialLength !== undefined) setLength(initialLength) }, [initialLength])
  useEffect(() => { if (initialClosure !== undefined) setClosure(initialClosure) }, [initialClosure])
  useEffect(() => { if (autoScroll) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [autoScroll])

  function addToBag() {
    addLine(cartLine(product, length, closure, color))
    setCartOpen(true)
    toast.success(`${product.title} added to your bag`)
  }

  return <article id={`product-${product.id}`} ref={cardRef} className="product-card" data-product-id={product.id}>
    <div className="product-image-wrap">
      <img className="product-image" src={displayImage} alt={`${product.title} wig, ${color} shade preview`} loading="lazy" />
      {selectedColor && color !== 'Black' && <span className="image-color-hint" style={{ background: selectedColor.tint }} aria-label={`${color} shade selected`} />}
      {product.badge && <span className="product-badge">{product.badge}</span>}
      <button className="tryon-trigger" onClick={() => setTryOn(true)}><Eye size={15} /> Try it on</button>
      <button className="save-product" aria-label={`Save ${product.title}`} onClick={() => toast('Saved for this visit')}><Heart size={17} /></button>
    </div>
    <div className="product-info">
      <div className="product-kicker"><span>{product.category}</span><span className="stars">✦ <b>QLH EDIT</b></span></div>
      <h3>{product.title}</h3>
      <p className="product-description">{product.description}</p>
      {!product.fixedPrice && <div className="product-options">
        <label>Length<select value={length} onChange={(event) => setLength(Number(event.target.value))}>{product.lengths?.map((value) => <option key={value} value={value}>{value} inches</option>)}</select></label>
        <label>Closure<select value={closure} onChange={(event) => setClosure(event.target.value)}>{product.closures?.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="color-select-label">Color<select value={color} onChange={(event) => setColor(event.target.value)}>{product.colors?.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      </div>}
      {product.fixedPrice && <div className="product-options fixed-color"><label>Color<select value={color} onChange={(event) => setColor(event.target.value)}>{product.colors?.map((value) => <option key={value} value={value}>{value}</option>)}</select></label><span>Vendor confirms other shades</span></div>}
      {!product.fixedPrice && <p className="color-confirm">Selected shade: <i style={{ background: selectedColor?.tint }} /> {color}. Final shade is confirmed with the vendor.</p>}
      <div className="product-buy-row"><div className="product-price"><small>ITEM PRICE</small><strong>{formatNaira(price)}</strong></div><button className="add-button" onClick={addToBag}><ShoppingBag size={16} /><span>Add to bag</span><ArrowUpRight size={15} /></button></div>
      {tryOn && <TryOnModal product={product} length={length} color={color} onClose={() => setTryOn(false)} />}
    </div>
  </article>
}

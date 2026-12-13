import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Eye, Heart, ShoppingBag } from 'lucide-react'
import { toast } from 'sonner'
import type { Product } from '@/data/products'
import { colorOptions, productPhoto } from '@/data/color-photos'
import { formatNaira, isHairProduct, unitPrice } from '@/utils/pricing'
import { cartLine } from '@/utils/cart'
import { useStore } from './StoreProvider'
import { TryOnModal } from './TryOnModal'

type Props = { product: Product; initialLength?: number; initialClosure?: string; autoScroll?: boolean }

export function ProductCard({ product, initialLength, initialClosure, autoScroll = false }: Props) {
  const [length, setLength] = useState(initialLength ?? 20)
  const [closure, setClosure] = useState(initialClosure ?? '5x5')
  const [color, setColor] = useState(product.defaultColor ?? product.colors?.[0] ?? 'Black')
  const [displayImage, setDisplayImage] = useState(product.image)
  const [tryOn, setTryOn] = useState(false)
  const { addLine, setCartOpen, pricingOverrides } = useStore()
  const cardRef = useRef<HTMLElement>(null)
  const override = pricingOverrides[product.id]
  const configurableHair = isHairProduct(product) && !product.fixedPrice
  const availableColors = override?.isHair ? override.colors.filter((option) => option.enabled).map((option) => option.name) : (product.colors ?? [])
  const price = unitPrice(product, length, closure, color, override)
  const selectedColor = colorOptions.find((item) => item.name === color)

  useEffect(() => { let active = true; void productPhoto(product.image, color, product.colorPhotos).then((source) => { if (active) setDisplayImage(source) }); return () => { active = false } }, [product.image, product.colorPhotos, color])
  useEffect(() => { if (initialLength !== undefined) setLength(initialLength) }, [initialLength])
  useEffect(() => { if (initialClosure !== undefined) setClosure(initialClosure) }, [initialClosure])
  useEffect(() => { if (product.defaultColor && availableColors.includes(product.defaultColor)) setColor(product.defaultColor) }, [product.id, product.defaultColor])
  useEffect(() => { if (autoScroll) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [autoScroll])
  useEffect(() => {
    if (availableColors.length && !availableColors.includes(color)) setColor(availableColors[0])
    else if (!availableColors.length && color) setColor('')
  }, [availableColors.join('|'), color])

  function addToBag() {
    if (!color) { toast.error('This product has no available colors right now.'); return }
    if (product.inStock === false) { toast.error('This product is currently sold out.'); return }
    addLine(cartLine(product, length, closure, color, override))
    setCartOpen(true)
    toast.success(`${product.title} added to your bag`)
  }

  return <article id={`product-${product.id}`} ref={cardRef} className="product-card" data-product-id={product.id}>
    <div className="product-image-wrap">
      <img className="product-image" src={displayImage} alt={`${product.title} wig, ${color} shade preview`} width={product.colorPhotoDimensions?.[color]?.width ?? product.imageWidth} height={product.colorPhotoDimensions?.[color]?.height ?? product.imageHeight} loading="lazy" decoding="async" />
      {selectedColor && color !== 'Black' && <span className="image-color-hint" style={{ background: selectedColor.tint }} aria-label={`${color} shade selected`} />}
      {product.badge && <span className="product-badge">{product.badge}</span>}
      {product.inStock === false && <span className="product-badge product-sold-out">Sold out</span>}
      {isHairProduct(product) && <button className="tryon-trigger" onClick={() => setTryOn(true)}><Eye size={15} /> Try it on</button>}
      <button className="save-product" aria-label={`Save ${product.title}`} onClick={() => toast('Saved for this visit')}><Heart size={17} /></button>
    </div>
      <div className="product-info">
      <div className="product-kicker"><span>{product.category}</span><span className="stars">✦ <b>QLH EDIT</b></span></div>
      <h3>{product.title}</h3>
      <p className="product-description">{product.description}</p>
      {configurableHair && <div className="product-options">
        <label>Length<select value={length} onChange={(event) => setLength(Number(event.target.value))}>{product.lengths?.map((value) => <option key={value} value={value}>{value} inches</option>)}</select></label>
        <label>Closure<select value={closure} onChange={(event) => setClosure(event.target.value)}>{product.closures?.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="color-select-label">Color<select value={color} onChange={(event) => setColor(event.target.value)}>{availableColors.length ? availableColors.map((value) => <option key={value} value={value}>{value}</option>) : <option value="">Unavailable</option>}</select></label>
      </div>}
      {!configurableHair && <div className="product-options fixed-color"><label>Color<select value={color} onChange={(event) => setColor(event.target.value)}>{availableColors.length ? availableColors.map((value) => <option key={value} value={value}>{value}</option>) : <option value="">Unavailable</option>}</select></label>{isHairProduct(product) && <span>Vendor confirms other shades</span>}</div>}
      {isHairProduct(product) && <p className="color-confirm">Selected shade: <i style={{ background: selectedColor?.tint }} /> {color}. Final shade is confirmed with the vendor.</p>}
      <div className="product-buy-row"><div className="product-price"><small>ITEM PRICE</small><strong>{formatNaira(price)}</strong></div><button className="add-button" onClick={addToBag} disabled={!availableColors.length || product.inStock === false}><ShoppingBag size={16} /><span>{product.inStock === false ? 'Sold out' : 'Add to bag'}</span><ArrowUpRight size={15} /></button></div>
      {tryOn && <TryOnModal product={product} length={length} color={color} price={price} onAddToBag={() => { addToBag(); setTryOn(false) }} onClose={() => setTryOn(false)} />}
    </div>
  </article>
}

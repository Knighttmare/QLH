import { useEffect, useState } from 'react'
import { ImagePlus, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { Product } from '@/data/products'
import { slugifyProductName } from '@/data/products'
import { closureFees, formatNaira, type ProductColorPrice, type ProductPricingRecord } from '@/utils/pricing'
import { adminGetProductPricing, adminSaveProduct, adminSaveProductPricing, adminUploadProductImage } from '@/utils/product-pricing.functions'
import { useStore } from './StoreProvider'

type AdminProduct = Omit<Product, 'colors'> & Omit<ProductPricingRecord, 'colors'> & { colors: ProductColorPrice[] }
const defaultCategories = ['Wigs', 'Bundles', 'Closures', 'Frontals', 'Accessories', 'Hair Care', 'Styling Tools']
const lengthsDefault = Array.from({ length: 36 }, (_, index) => index + 5)

function numberValue(value: string) { return Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0 }
function blankProduct(): AdminProduct {
  return { id: '', title: '', category: 'Wigs', description: '', image: '', imageWidth: 600, imageHeight: 900, basePrice: 100000, fixedPrice: false, isHair: true, inStock: true, lengths: lengthsDefault, closures: ['2x6', '5x5', '6x6', 'Full Frontal'], defaultColor: 'Black', colorPhotos: {}, tryOnCutoutImage: '', colorTryOnCutouts: {}, productId: '', basePrice10Inch: 100000, unitPrice: null, colors: [{ name: 'Black', enabled: true, extraPricePer10Inch: 0 }], updatedAt: null }
}

async function compressImage(file: File) {
  const imageUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = imageUrl
    await image.decode()
    const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare the image in this browser.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.84, 0.76, 0.68, 0.58, 0.48]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
      if (blob && blob.size <= 145 * 1024) return { base64: `data:image/webp;base64,${await blobToBase64(blob)}`, width: canvas.width, height: canvas.height }
    }
    throw new Error('This image cannot be reduced below 150 KB. Try a smaller or simpler photo.')
  } finally { URL.revokeObjectURL(imageUrl) }
}

function blobToBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('Could not read the selected image.'))
    reader.readAsDataURL(blob)
  })
}

export function AdminPricingManager({ pin }: { pin: string }) {
  const [records, setRecords] = useState<AdminProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [loadError, setLoadError] = useState('')
  const { refreshPricing, refreshCatalog } = useStore()

  useEffect(() => {
    let active = true
    void adminGetProductPricing({ data: { pin } })
      .then((rows) => { if (active) setRecords(rows as AdminProduct[]) })
      .catch((error) => { if (active) setLoadError(error instanceof Error ? error.message : 'Could not load products.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [pin])

  function change(id: string, patch: Partial<AdminProduct>) {
    setRecords((current) => current.map((product) => product.id === id ? { ...product, ...patch } : product))
  }

  function addProduct() {
    const product = blankProduct()
    product.id = `new-product-${Date.now().toString(36)}`
    product.productId = product.id
    product.title = 'New product'
    product.description = 'Add a short product description.'
    setRecords((current) => [product, ...current])
  }

  function updateColor(product: AdminProduct, index: number, patch: Partial<ProductColorPrice>) {
    const colorPrices = [...product.colors]
    colorPrices[index] = { ...colorPrices[index], ...patch }
    const colorPhotos = { ...(product.colorPhotos ?? {}) }
    const colorPhotoDimensions = { ...(product.colorPhotoDimensions ?? {}) }
    const colorTryOnCutouts = { ...(product.colorTryOnCutouts ?? {}) }
    const oldName = product.colors[index].name
    if (patch.name !== undefined && oldName !== patch.name && colorPhotos[oldName]) { colorPhotos[patch.name] = colorPhotos[oldName]; delete colorPhotos[oldName] }
    if (patch.name !== undefined && oldName !== patch.name && colorPhotoDimensions[oldName]) { colorPhotoDimensions[patch.name] = colorPhotoDimensions[oldName]; delete colorPhotoDimensions[oldName] }
    if (patch.name !== undefined && oldName !== patch.name && colorTryOnCutouts[oldName]) { colorTryOnCutouts[patch.name] = colorTryOnCutouts[oldName]; delete colorTryOnCutouts[oldName] }
    change(product.id, { colors: colorPrices, colorPhotos, colorPhotoDimensions, colorTryOnCutouts, defaultColor: product.defaultColor === oldName && patch.name ? patch.name : product.defaultColor, productId: product.id })
  }

  function addColor(product: AdminProduct) {
    change(product.id, { colors: [...product.colors, { name: '', enabled: true, extraPricePer10Inch: 0 }] })
  }

  function removeColor(product: AdminProduct, index: number) {
    const next = product.colors.filter((_, itemIndex) => itemIndex !== index)
    const validNames = new Set(next.map((color) => color.name))
    change(product.id, { colors: next, colorPhotos: Object.fromEntries(Object.entries(product.colorPhotos ?? {}).filter(([name]) => validNames.has(name))), colorPhotoDimensions: Object.fromEntries(Object.entries(product.colorPhotoDimensions ?? {}).filter(([name]) => validNames.has(name))), colorTryOnCutouts: Object.fromEntries(Object.entries(product.colorTryOnCutouts ?? {}).filter(([name]) => validNames.has(name))) })
  }

  async function uploadPhoto(product: AdminProduct, file: File | undefined, colorName?: string, kind: 'photo' | 'cutout' = 'photo') {
    if (!file) return
    const key = `${product.id}:${colorName ?? 'main'}:${kind}`
    setUploadingKey(key)
    try {
      const compressed = await compressImage(file)
      const uploadName = slugifyProductName(`${product.id}-${colorName ?? 'main'}-${kind}`) || 'product-image'
      const uploaded = await adminUploadProductImage({ data: { pin, name: uploadName, base64: compressed.base64 } })
      const updated: AdminProduct = colorName
        ? kind === 'cutout'
          ? { ...product, colorTryOnCutouts: { ...(product.colorTryOnCutouts ?? {}), [colorName]: uploaded.url } }
          : { ...product, colorPhotos: { ...(product.colorPhotos ?? {}), [colorName]: uploaded.url }, colorPhotoDimensions: { ...(product.colorPhotoDimensions ?? {}), [colorName]: { width: compressed.width, height: compressed.height } } }
        : kind === 'cutout' ? { ...product, tryOnCutoutImage: uploaded.url } : { ...product, image: uploaded.url, imageWidth: compressed.width, imageHeight: compressed.height }
      change(product.id, updated)
      await adminSaveProduct({ data: { pin, product: toProduct(updated) } })
      await refreshCatalog()
      toast.success(`${colorName ? `${colorName} photo` : 'Product photo'} replaced`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not upload the product photo.')
    } finally { setUploadingKey(null) }
  }

  async function save(product: AdminProduct) {
    setSavingId(product.id)
    try {
      const productPayload = toProduct(product)
      await adminSaveProduct({ data: { pin, product: productPayload } })
      const pricing = await adminSaveProductPricing({ data: { pin, productId: product.id, basePrice10Inch: product.isHair && !product.fixedPrice ? product.basePrice10Inch : null, unitPrice: product.isHair && !product.fixedPrice ? null : product.unitPrice ?? product.basePrice, colors: product.isHair ? product.colors : [] } })
      change(product.id, { ...product, ...pricing, productId: product.id, updatedAt: pricing.updatedAt })
      await Promise.all([refreshPricing(), refreshCatalog()])
      toast.success(`${product.title || 'Product'} saved`)
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not save this product.') }
    finally { setSavingId(null) }
  }

  if (loading) return <div className="admin-empty"><LoaderCircle className="spin" /> Loading products and prices…</div>
  if (loadError) return <div className="pricing-load-error"><b>Products could not be loaded.</b><span>{loadError}</span><small>Run the product_catalog and image bucket SQL from supabase/schema.sql, then refresh this section.</small></div>

  return <section className="pricing-manager">
    <div className="pricing-manager-intro"><div><h2>Products & Pricing</h2><p>Create products, manage options, and assign real photos to each shade.</p></div><button type="button" className="button button-dark" onClick={addProduct}><Plus size={16} /> Add product</button></div>
    <div className="pricing-product-list">{records.map((product) => <article className="pricing-product" key={product.id}>
      <div className="pricing-product-heading"><div><span className="eyebrow">{product.category} · {product.isHair ? 'Hair' : 'Non-hair'}</span><h3>{product.title || 'New product'}</h3></div><label className="pricing-color-toggle"><input type="checkbox" checked={product.inStock !== false} onChange={(event) => change(product.id, { inStock: event.target.checked })} /> In stock</label></div>
      <div className="pricing-product-form">
        <label>Product name<input value={product.title} maxLength={100} onChange={(event) => change(product.id, { title: event.target.value })} /></label>
        <label>Product slug<input value={product.id} disabled={!product.id.startsWith('new-product-')} onChange={(event) => { const id = slugifyProductName(event.target.value); if (id) change(product.id, { id, productId: id }) }} /></label>
        <label>Storefront section<select value={product.category} onChange={(event) => change(product.id, { category: event.target.value })}>{[...new Set([...defaultCategories, product.category])].map((category) => <option key={category}>{category}</option>)}</select></label>
        {product.isHair && <label>Default selected color<select value={product.defaultColor ?? product.colors[0]?.name ?? ''} onChange={(event) => change(product.id, { defaultColor: event.target.value })}>{product.colors.filter((color) => color.enabled).map((color) => <option key={color.name}>{color.name}</option>)}</select></label>}
        <label className="pricing-description-field">Description<textarea value={product.description} maxLength={500} onChange={(event) => change(product.id, { description: event.target.value })} /></label>
      </div>
      <div className="pricing-main-photo"><img src={product.image || '/images/qlh-logo-cropped.jpg'} alt={`${product.title} main`} width={90} height={110} /><div><b>Main product photo</b><small>{product.image || 'Upload a photo to create this product.'}</small><label className="pricing-upload-button"><ImagePlus size={15} /> {uploadingKey === `${product.id}:main:photo` ? 'Compressing/uploading…' : 'Replace Photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingKey !== null} onChange={(event) => void uploadPhoto(product, event.target.files?.[0])} /></label></div><div className="pricing-cutout-upload"><b>Try-on cutout photo <small>(optional transparent wig PNG)</small></b><label className="pricing-upload-button"><ImagePlus size={14} /> {uploadingKey === `${product.id}:main:cutout` ? 'Uploading…' : product.tryOnCutoutImage ? 'Replace cutout' : 'Add cutout'}<input type="file" accept="image/png,image/webp" disabled={uploadingKey !== null} onChange={(event) => void uploadPhoto(product, event.target.files?.[0], undefined, 'cutout')} /></label></div></div>
      <div className="pricing-price-field"><label>{product.isHair && !product.fixedPrice ? 'Base price at 10 inches (NGN)' : 'Single item price (NGN)'}<input type="number" min="1" step="1000" value={product.isHair && !product.fixedPrice ? product.basePrice10Inch ?? product.basePrice : product.unitPrice ?? product.basePrice} onChange={(event) => change(product.id, product.isHair && !product.fixedPrice ? { basePrice: numberValue(event.target.value), basePrice10Inch: numberValue(event.target.value) } : { basePrice: numberValue(event.target.value), unitPrice: numberValue(event.target.value) })} /></label>
        <label className="pricing-color-toggle"><input type="checkbox" checked={product.isHair} onChange={(event) => change(product.id, { isHair: event.target.checked })} /> Length-priced hair</label>
        {product.isHair && <label className="pricing-color-toggle"><input type="checkbox" checked={product.fixedPrice} onChange={(event) => change(product.id, { fixedPrice: event.target.checked })} /> Flat price (ignore length)</label>}
      </div>
      {product.isHair && <div className="pricing-product-form"><label>Available lengths in inches<input value={(product.lengths ?? []).join(', ')} onChange={(event) => change(product.id, { lengths: event.target.value.split(',').map((value) => Number(value.trim())).filter((value) => Number.isInteger(value) && value >= 5 && value <= 60) })} placeholder="10, 12, 14, 16, 18, 20" /></label><fieldset className="pricing-closure-field"><legend>Closures / lace options</legend>{['2x6', '5x5', '6x6', 'Full Frontal'].map((closure) => <label key={closure}><input type="checkbox" checked={(product.closures ?? []).includes(closure)} onChange={(event) => change(product.id, { closures: event.target.checked ? [...(product.closures ?? []), closure] : (product.closures ?? []).filter((item) => item !== closure) })} /> {closure}</label>)}</fieldset></div>}
      <div className="pricing-colors"><div className="pricing-subhead"><div><b>Colors, fees & matching photos</b><small>Color selection shows its assigned photo; otherwise the main product photo stays visible.</small></div><button type="button" className="pricing-add-color" onClick={() => addColor(product)}><Plus size={14} /> Add color</button></div>
        {product.colors.map((color, index) => <div className="pricing-color-row" key={`${product.id}-${index}`}>
          <label className="pricing-color-name">Color name<input value={color.name} onChange={(event) => updateColor(product, index, { name: event.target.value })} placeholder="e.g. Natural Black, Piano, Two-toned" /></label>
          <label className="pricing-color-fee">Extra per 10 inches (NGN)<input type="number" min="0" step="1000" value={color.extraPricePer10Inch} onChange={(event) => updateColor(product, index, { extraPricePer10Inch: numberValue(event.target.value) })} /></label>
          <label className="pricing-color-toggle"><input type="checkbox" checked={color.enabled} onChange={(event) => updateColor(product, index, { enabled: event.target.checked })} /> Available</label>
          <div className="pricing-color-photo">{product.colorPhotos?.[color.name] && <img src={product.colorPhotos[color.name]} alt={`${color.name} ${product.title}`} width={52} height={64} />}<label className="pricing-upload-button"><ImagePlus size={14} />{uploadingKey === `${product.id}:${color.name}:photo` ? 'Uploading…' : product.colorPhotos?.[color.name] ? 'Replace Photo' : 'Add Photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingKey !== null || !color.name.trim()} onChange={(event) => void uploadPhoto(product, event.target.files?.[0], color.name)} /></label><label className="pricing-upload-button"><ImagePlus size={14} />{uploadingKey === `${product.id}:${color.name}:cutout` ? 'Uploading…' : product.colorTryOnCutouts?.[color.name] ? 'Replace cutout' : 'Try-on cutout'}<input type="file" accept="image/png,image/webp" disabled={uploadingKey !== null || !color.name.trim()} onChange={(event) => void uploadPhoto(product, event.target.files?.[0], color.name, 'cutout')} /></label></div>
          <button type="button" className="pricing-remove-color" aria-label={`Remove ${color.name || 'color'} option`} onClick={() => removeColor(product, index)}><Trash2 size={15} /></button>
        </div>)}
      </div>
      {product.isHair && !product.fixedPrice && <div className="pricing-preview"><b>Live sample prices</b><span>10", 16", 20" before closure fees; selected-color fee included.</span>{[10, 16, 20].map((inches) => { const base = Math.round((inches / 10) * (product.basePrice10Inch ?? product.basePrice)); const colorFee = Math.round((inches / 10) * (product.colors.find((color) => color.enabled)?.extraPricePer10Inch ?? 0)); return <span key={inches}>{inches}" {formatNaira(base + colorFee + closureFees['2x6'])}</span> })}</div>}
      <div className="pricing-save-row"><small>{product.updatedAt ? `Last saved ${new Date(product.updatedAt).toLocaleString()}` : 'Unsaved changes'}</small><button type="button" className="button button-primary" disabled={savingId !== null || uploadingKey !== null} onClick={() => void save(product)}>{savingId === product.id ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />} Save product</button></div>
    </article>)}</div>
  </section>
}

function toProduct(product: AdminProduct): Product {
  const names = (product.colors ?? []).map((color) => color.name).filter(Boolean)
  return { id: product.id || slugifyProductName(product.title), title: product.title.trim(), category: product.category, description: product.description.trim(), image: product.image, imageWidth: product.imageWidth || 600, imageHeight: product.imageHeight || 900, basePrice: product.isHair && !product.fixedPrice ? product.basePrice10Inch ?? product.basePrice : product.unitPrice ?? product.basePrice, fixedPrice: product.fixedPrice, isHair: product.isHair, inStock: product.inStock !== false, featured: product.featured, ...(product.badge ? { badge: product.badge } : {}), ...(product.isHair ? { lengths: product.lengths ?? lengthsDefault, closures: product.closures ?? [] } : {}), colors: names, defaultColor: product.defaultColor && names.includes(product.defaultColor) ? product.defaultColor : names[0], colorPhotos: Object.fromEntries(Object.entries(product.colorPhotos ?? {}).filter(([name]) => names.includes(name))), colorPhotoDimensions: Object.fromEntries(Object.entries(product.colorPhotoDimensions ?? {}).filter(([name]) => names.includes(name))), ...(product.tryOnCutoutImage ? { tryOnCutoutImage: product.tryOnCutoutImage } : {}), colorTryOnCutouts: Object.fromEntries(Object.entries(product.colorTryOnCutouts ?? {}).filter(([name]) => names.includes(name))) }
}

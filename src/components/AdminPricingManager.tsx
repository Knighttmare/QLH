import { useEffect, useState } from 'react'
import { LoaderCircle, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { closureFees, formatNaira, type ProductColorPrice, type ProductPricingRecord } from '@/utils/pricing'
import { adminGetProductPricing, adminSaveProductPricing } from '@/utils/product-pricing.functions'
import { useStore } from './StoreProvider'

function numberValue(value: string) { return Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0 }

export function AdminPricingManager({ pin }: { pin: string }) {
  const [records, setRecords] = useState<ProductPricingRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState('')
  const { refreshPricing } = useStore()

  useEffect(() => {
    let active = true
    void adminGetProductPricing({ data: { pin } })
      .then((rows) => { if (active) setRecords(rows) })
      .catch((error) => { if (active) setLoadError(error instanceof Error ? error.message : 'Could not load product pricing.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [pin])

  function updateRecord(productId: string, update: Partial<ProductPricingRecord>) {
    setRecords((current) => current.map((row) => row.productId === productId ? { ...row, ...update } : row))
  }

  function updateColor(productId: string, index: number, update: Partial<ProductColorPrice>) {
    const record = records.find((row) => row.productId === productId)
    if (!record) return
    updateRecord(productId, { colors: record.colors.map((color, colorIndex) => colorIndex === index ? { ...color, ...update } : color) })
  }

  function addColor(productId: string) {
    const record = records.find((row) => row.productId === productId)
    if (!record) return
    updateRecord(productId, { colors: [...record.colors, { name: '', enabled: true, extraPricePer10Inch: 0 }] })
  }

  function removeColor(productId: string, index: number) {
    const record = records.find((row) => row.productId === productId)
    if (!record) return
    updateRecord(productId, { colors: record.colors.filter((_, colorIndex) => colorIndex !== index) })
  }

  async function save(record: ProductPricingRecord) {
    setSavingId(record.productId)
    try {
      const saved = await adminSaveProductPricing({ data: {
        pin,
        productId: record.productId,
        basePrice10Inch: record.basePrice10Inch,
        unitPrice: record.unitPrice,
        colors: record.colors,
      } })
      updateRecord(record.productId, { updatedAt: saved.updatedAt })
      await refreshPricing()
      toast.success(`${record.title} pricing saved`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save product pricing.')
    } finally {
      setSavingId(null)
    }
  }

  const hair = records.filter((record) => record.isHair)
  const nonHair = records.filter((record) => !record.isHair)

  function renderProduct(record: ProductPricingRecord) {
    const selectedColor = record.colors.find((color) => color.enabled) ?? record.colors[0]
    const variableHair = record.isHair && !record.fixedPrice
    const sample = (inches: number) => {
      const base = Math.round((inches / 10) * (record.basePrice10Inch ?? 0))
      const colorFee = Math.round((inches / 10) * (selectedColor?.extraPricePer10Inch ?? 0))
      return formatNaira(base + colorFee + closureFees['2x6'])
    }

    return <article className="pricing-product" key={record.productId}>
      <div className="pricing-product-heading"><div><span className="eyebrow">{record.category}{record.fixedPrice && record.isHair ? ' · fixed-price style' : ''}</span><h3>{record.title}</h3></div><span className={`pricing-kind ${record.isHair ? 'is-hair' : ''}`}>{record.isHair ? 'Hair' : 'Non-Hair'}</span></div>
      <div className="pricing-price-field"><label>{variableHair ? '10-inch base price (NGN)' : 'Single item price (NGN)'}<input type="number" min="0" step="1000" value={variableHair ? record.basePrice10Inch ?? 0 : record.unitPrice ?? 0} onChange={(event) => updateRecord(record.productId, variableHair ? { basePrice10Inch: numberValue(event.target.value) } : { unitPrice: numberValue(event.target.value) })} /></label></div>

      {record.isHair && <div className="pricing-colors">
        <div className="pricing-subhead"><div><b>Color options & extra fees</b><small>Each hair product has its own list. Disabled shades are hidden from shoppers.</small></div><button type="button" className="pricing-add-color" onClick={() => addColor(record.productId)}><Plus size={14} /> Add color</button></div>
        {record.colors.map((color, index) => <div className="pricing-color-row" key={`${record.productId}-${index}`}>
          <label className="pricing-color-name">Color name<input value={color.name} onChange={(event) => updateColor(record.productId, index, { name: event.target.value })} placeholder="e.g. Natural Black" /></label>
          <label className="pricing-color-fee">Extra per 10 inches (NGN)<input type="number" min="0" step="1000" value={color.extraPricePer10Inch} onChange={(event) => updateColor(record.productId, index, { extraPricePer10Inch: numberValue(event.target.value) })} /></label>
          <label className="pricing-color-toggle"><input type="checkbox" checked={color.enabled} onChange={(event) => updateColor(record.productId, index, { enabled: event.target.checked })} /> Available</label>
          <button type="button" className="pricing-remove-color" aria-label={`Remove ${color.name || 'color'} option`} onClick={() => removeColor(record.productId, index)}><Trash2 size={15} /></button>
        </div>)}
        {!record.colors.length && <p className="pricing-no-colors">No colors added yet. Add an available shade to let shoppers choose it.</p>}
      </div>}

      {variableHair && <div className="pricing-preview"><b>Live sample prices</b><span>{selectedColor ? `Includes ${selectedColor.name || 'selected color'} + 2x6 lace` : 'Includes 2x6 lace; no color fee'} · </span>{[10, 16, 20].map((inches) => <span key={inches}>{inches}" {sample(inches)}{inches === 20 ? '' : ' · '}</span>)}</div>}
      {record.isHair && record.fixedPrice && <p className="pricing-fixed-note">This catalog style keeps its flat-price behavior. Color extra fees are applied at the 10-inch baseline.</p>}
      <div className="pricing-save-row"><small>{record.updatedAt ? `Last saved ${new Date(record.updatedAt).toLocaleString()}` : 'Using catalog defaults until saved'}</small><button type="button" className="button button-primary" disabled={savingId !== null} onClick={() => void save(record)}>{savingId === record.productId ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />} Save pricing</button></div>
    </article>
  }

  if (loading) return <div className="admin-empty"><LoaderCircle className="spin" /> Loading products and prices…</div>
  if (loadError) return <div className="pricing-load-error"><b>Product pricing could not be loaded.</b><span>{loadError}</span><small>Run the product_pricing table SQL from supabase/schema.sql, then refresh this section.</small></div>

  return <section className="pricing-manager">
    <div className="pricing-manager-intro"><div><h2>Products & Pricing</h2><p>Changes save to Supabase and are used for storefront prices and order totals.</p></div></div>
    <section className="pricing-group"><div className="pricing-group-heading"><h3>Hair</h3><span>Length-priced hair uses the 10-inch rate. Existing fixed-price styles stay flat.</span></div><div className="pricing-product-list">{hair.map(renderProduct)}</div></section>
    <section className="pricing-group"><div className="pricing-group-heading"><h3>Non-Hair</h3><span>Accessories and care products use a single item price.</span></div><div className="pricing-product-list">{nonHair.map(renderProduct)}</div></section>
  </section>
}

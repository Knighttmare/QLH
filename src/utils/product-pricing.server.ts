import { products, getProduct } from '@/data/products'
import type { ProductColorPrice, ProductPricingRecord } from './pricing'
import { verifyAdminPin } from './admin-auth.server'
import { fetchSupabase, getSupabaseServerConfig, supabaseAuthHeaders, supabaseResponseError } from './supabase.server'

type PricingRow = {
  product_id: string
  is_hair: boolean
  base_price_10_inch: number | null
  unit_price: number | null
  colors: ProductColorPrice[] | null
  updated_at: string | null
}

async function fetchRows() {
  const { url, serviceRoleKey } = getSupabaseServerConfig()
  const response = await fetchSupabase(`${url}/rest/v1/product_pricing?select=product_id,is_hair,base_price_10_inch,unit_price,colors,updated_at`, { headers: supabaseAuthHeaders(serviceRoleKey) }, 'reading product pricing')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not read product pricing. Confirm the product_pricing table exists and run the SQL in supabase/schema.sql')
  return await response.json() as PricingRow[]
}

function isHairProduct(product: (typeof products)[number]) {
  return product.category === 'Wigs' || product.category === 'Frontals'
}

function defaultRecord(product: (typeof products)[number]): ProductPricingRecord {
  const isHair = isHairProduct(product)
  return {
    productId: product.id,
    title: product.title,
    category: product.category,
    isHair,
    fixedPrice: Boolean(product.fixedPrice),
    basePrice10Inch: isHair && !product.fixedPrice ? product.basePrice : null,
    unitPrice: product.fixedPrice || !isHair ? product.basePrice : null,
    colors: isHair ? (product.colors ?? []).map((name) => ({ name, enabled: true, extraPricePer10Inch: 0 })) : [],
  }
}

function recordFromRow(product: (typeof products)[number], row?: PricingRow): ProductPricingRecord {
  const fallback = defaultRecord(product)
  if (!row) return fallback
  return {
    ...fallback,
    isHair: fallback.isHair,
    basePrice10Inch: fallback.isHair && !product.fixedPrice ? row.base_price_10_inch ?? fallback.basePrice10Inch : null,
    unitPrice: product.fixedPrice || !fallback.isHair ? row.unit_price ?? fallback.unitPrice : null,
    colors: fallback.isHair && Array.isArray(row.colors) ? row.colors : fallback.colors,
    updatedAt: row.updated_at,
  }
}

export async function getPublicProductPricing(): Promise<ProductPricingRecord[]> {
  try {
    const rows = await fetchRows()
    const byId = new Map(rows.map((row) => [row.product_id, row]))
    return rows.flatMap((row) => {
      const product = getProduct(row.product_id)
      return product ? [recordFromRow(product, row)] : []
    }).filter((row) => byId.has(row.productId))
  } catch {
    // A missing table or provider configuration should leave the static catalog usable.
    return []
  }
}

export async function getAdminProductPricing(pin: string) {
  await verifyAdminPin(pin)
  const rows = await fetchRows()
  const byId = new Map(rows.map((row) => [row.product_id, row]))
  return products.map((product) => recordFromRow(product, byId.get(product.id)))
}

export async function saveAdminProductPricing(pin: string, input: {
  productId: string
  basePrice10Inch: number | null
  unitPrice: number | null
  colors: ProductColorPrice[]
}) {
  await verifyAdminPin(pin)
  const product = getProduct(input.productId)
  if (!product) throw new Error('That product is not in the QLH catalog.')
  const isHair = isHairProduct(product)
  const variableHair = isHair && !product.fixedPrice
  const basePrice10Inch = variableHair ? input.basePrice10Inch : null
  const unitPrice = variableHair ? null : input.unitPrice
  const validPrice = (value: number | null) => value !== null && Number.isSafeInteger(value) && value >= 1 && value <= 1_000_000_000
  if (variableHair && !validPrice(basePrice10Inch)) throw new Error('Enter a valid 10-inch base price in NGN.')
  if (!variableHair && !validPrice(unitPrice)) throw new Error('Enter a valid single-item price in NGN.')

  const colors = isHair ? input.colors : []
  if (!Array.isArray(colors) || colors.length > 60) throw new Error('A product can have up to 60 color options.')
  const normalizedColors = colors.map((color) => ({
    name: String(color.name ?? '').trim().slice(0, 60),
    enabled: color.enabled === true,
    extraPricePer10Inch: Number(color.extraPricePer10Inch),
  }))
  if (normalizedColors.some((color) => !color.name || !Number.isSafeInteger(color.extraPricePer10Inch) || color.extraPricePer10Inch < 0 || color.extraPricePer10Inch > 1_000_000_000)) {
    throw new Error('Each color needs a name and a non-negative whole-number extra fee.')
  }
  if (new Set(normalizedColors.map((color) => color.name.toLocaleLowerCase())).size !== normalizedColors.length) throw new Error('Each color name must be unique for this product.')

  const { url, serviceRoleKey } = getSupabaseServerConfig()
  const response = await fetchSupabase(`${url}/rest/v1/product_pricing?on_conflict=product_id`, {
    method: 'POST',
    headers: supabaseAuthHeaders(serviceRoleKey, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' }),
    body: JSON.stringify({
      product_id: product.id,
      is_hair: isHair,
      base_price_10_inch: basePrice10Inch,
      unit_price: unitPrice,
      colors: normalizedColors,
      updated_at: new Date().toISOString(),
    }),
  }, 'saving product pricing')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not save product pricing. Confirm the product_pricing table and service role grants are set up')
  const rows = await response.json() as PricingRow[]
  return recordFromRow(product, rows[0])
}

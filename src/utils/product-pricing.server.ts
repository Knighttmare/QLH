import { products as defaultProducts, getProduct as getDefaultProduct, type Product } from '@/data/products'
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

type CatalogRow = { product_id: string; product: Product }

async function fetchRows() {
  const { url, serviceRoleKey } = getSupabaseServerConfig()
  const response = await fetchSupabase(`${url}/rest/v1/product_pricing?select=product_id,is_hair,base_price_10_inch,unit_price,colors,updated_at`, { headers: supabaseAuthHeaders(serviceRoleKey) }, 'reading product pricing')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not read product pricing. Confirm the product_pricing table exists and run the SQL in supabase/schema.sql')
  return await response.json() as PricingRow[]
}

export async function getPublicCatalogProducts(): Promise<Product[]> {
  try {
    const { url, serviceRoleKey } = getSupabaseServerConfig()
    const response = await fetchSupabase(`${url}/rest/v1/product_catalog?select=product_id,product&order=created_at.asc`, { headers: supabaseAuthHeaders(serviceRoleKey) }, 'reading the product catalog')
    if (!response.ok) throw await supabaseResponseError(response, 'Could not read the product catalog')
    const rows = await response.json() as CatalogRow[]
    const byId = new Map(rows.filter((row) => row.product && row.product_id === row.product.id).map((row) => [row.product_id, row.product]))
    const merged = defaultProducts.map((product) => byId.get(product.id) ?? product)
    const known = new Set(defaultProducts.map((product) => product.id))
    for (const row of rows) if (!known.has(row.product_id) && row.product?.id === row.product_id) merged.push(row.product)
    return merged
  } catch {
    return defaultProducts
  }
}

export async function saveAdminProduct(pin: string, product: Product) {
  await verifyAdminPin(pin)
  if (!product || typeof product !== 'object') throw new Error('Product details are missing.')
  const title = typeof product.title === 'string' ? product.title.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().replace(/\s+/g, ' ') : ''
  const description = typeof product.description === 'string' ? product.description.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().replace(/\s+/g, ' ') : ''
  const category = typeof product.category === 'string' ? product.category.trim().replace(/\s+/g, ' ') : ''
  if (typeof product.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.id) || product.id.length > 80 || !title || title.length > 100 || !description || description.length > 500 || !category || category.length > 50) throw new Error('Enter a valid product name, description, and category.')
  const colors = Array.isArray(product.colors) ? product.colors.map((color) => String(color).trim().replace(/\s+/g, ' ')).filter(Boolean) : []
  if (!colors.length || colors.length > 60 || colors.some((color) => color.length > 60) || new Set(colors.map((color) => color.toLocaleLowerCase())).size !== colors.length) throw new Error('Add at least one unique color option (up to 60).')
  const lengths = Array.isArray(product.lengths) ? [...new Set(product.lengths.map(Number))] : []
  if (product.isHair !== false && (!lengths.length || lengths.length > 56 || lengths.some((length) => !Number.isInteger(length) || length < 5 || length > 60))) throw new Error('Hair products need valid available lengths from 5 to 60 inches.')
  const closures = Array.isArray(product.closures) ? product.closures.map(String).filter((value, index, all) => ['2x6', '5x5', '6x6', 'Full Frontal'].includes(value) && all.indexOf(value) === index) : []
  if (product.isHair !== false && !product.fixedPrice && !closures.length) throw new Error('Choose at least one closure option for this hair product.')
  if (!Number.isSafeInteger(product.basePrice) || product.basePrice < 1 || product.basePrice > 1_000_000_000) throw new Error('Enter a valid product base price in NGN.')
  const { url, serviceRoleKey } = getSupabaseServerConfig()
  const imageAllowed = (image: string) => image.startsWith('/images/') || image.startsWith(`${url}/storage/v1/object/public/qlh-product-images/`)
  if (typeof product.image !== 'string' || !imageAllowed(product.image)) throw new Error('Use an existing QLH image or upload a product photo.')
  const colorPhotos = product.colorPhotos && typeof product.colorPhotos === 'object' ? product.colorPhotos : {}
  if (Object.entries(colorPhotos).some(([name, image]) => !colors.includes(name) || typeof image !== 'string' || !imageAllowed(image))) throw new Error('A color photo is invalid or does not match an available color.')
  const colorTryOnCutouts = product.colorTryOnCutouts && typeof product.colorTryOnCutouts === 'object' ? product.colorTryOnCutouts : {}
  if (product.tryOnCutoutImage !== undefined && (typeof product.tryOnCutoutImage !== 'string' || !imageAllowed(product.tryOnCutoutImage))) throw new Error('The product try-on cutout photo is invalid.')
  if (Object.entries(colorTryOnCutouts).some(([name, image]) => !colors.includes(name) || typeof image !== 'string' || !imageAllowed(image))) throw new Error('A color try-on cutout is invalid or does not match an available color.')
  const normalizedProduct: Product = {
    id: product.id,
    title,
    description,
    category,
    image: product.image,
    imageWidth: Number.isInteger(product.imageWidth) && product.imageWidth > 0 ? Math.min(product.imageWidth, 2400) : 600,
    imageHeight: Number.isInteger(product.imageHeight) && product.imageHeight > 0 ? Math.min(product.imageHeight, 3000) : 900,
    basePrice: product.basePrice,
    fixedPrice: product.fixedPrice === true,
    isHair: product.isHair !== false,
    inStock: product.inStock !== false,
    featured: product.featured === true,
    ...(typeof product.badge === 'string' && product.badge.trim() ? { badge: product.badge.trim().slice(0, 40) } : {}),
    ...(product.isHair !== false ? { lengths: lengths.sort((a, b) => a - b), closures } : {}),
    colors,
    ...(typeof product.defaultColor === 'string' && colors.includes(product.defaultColor) ? { defaultColor: product.defaultColor } : {}),
    colorPhotos: Object.fromEntries(Object.entries(colorPhotos)),
    ...(product.tryOnCutoutImage ? { tryOnCutoutImage: product.tryOnCutoutImage } : {}),
    colorTryOnCutouts: Object.fromEntries(Object.entries(colorTryOnCutouts)),
    colorPhotoDimensions: Object.fromEntries(Object.entries(product.colorPhotoDimensions ?? {}).filter(([name, dimensions]) => colors.includes(name) && dimensions && Number.isInteger(dimensions.width) && Number.isInteger(dimensions.height)).map(([name, dimensions]) => [name, { width: Math.min(dimensions.width, 2400), height: Math.min(dimensions.height, 3000) }])),
  }
  const response = await fetchSupabase(`${url}/rest/v1/product_catalog?on_conflict=product_id`, {
    method: 'POST',
    headers: supabaseAuthHeaders(serviceRoleKey, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ product_id: normalizedProduct.id, product: normalizedProduct, updated_at: new Date().toISOString() }),
  }, 'saving a catalog product')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not save product. Run the product_catalog and image bucket SQL in supabase/schema.sql')
  return normalizedProduct
}

export async function uploadAdminProductImage(pin: string, name: string, base64: string) {
  await verifyAdminPin(pin)
  if (typeof name !== 'string' || !/^[a-z0-9-]{1,90}$/.test(name) || typeof base64 !== 'string' || base64.length > 210 * 1024) throw new Error('The product image upload details are invalid or too large.')
  const match = base64.match(/^data:image\/(webp|jpeg|png);base64,([a-z0-9+/=]+)$/i)
  if (!match) throw new Error('Choose a valid WebP, JPEG, or PNG image.')
  const bytes = Buffer.from(match[2], 'base64')
  if (bytes.length < 1 || bytes.length > 150 * 1024) throw new Error('Product images must be compressed to 150 KB or less before upload.')
  const mime = match[1].toLowerCase()
  const validImage = mime === 'png'
    ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : mime === 'jpeg'
      ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : bytes.length > 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
  if (!validImage) throw new Error('The uploaded file does not match its claimed image format.')
  const extension = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase()
  const contentType = `image/${match[1].toLowerCase()}`
  const path = `products/${name}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${extension}`
  const { url, serviceRoleKey } = getSupabaseServerConfig()
  const response = await fetchSupabase(`${url}/storage/v1/object/qlh-product-images/${path}`, {
    method: 'POST',
    headers: supabaseAuthHeaders(serviceRoleKey, { 'Content-Type': contentType, 'x-upsert': 'false' }),
    body: bytes,
  }, 'uploading a product image')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not upload product image. Check the qlh-product-images bucket setup')
  return { url: `${url}/storage/v1/object/public/qlh-product-images/${path}`, size: bytes.length }
}

function isHairProduct(product: Product) {
  return product.isHair ?? product.category !== 'Accessories'
}

function defaultRecord(product: Product): ProductPricingRecord {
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

function recordFromRow(product: Product, row?: PricingRow): ProductPricingRecord {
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
    const catalog = await getPublicCatalogProducts()
    return catalog.filter((product) => byId.has(product.id)).map((product) => recordFromRow(product, byId.get(product.id)))
  } catch {
    // A missing table or provider configuration should leave the static catalog usable.
    return []
  }
}

export async function getAdminProductPricing(pin: string) {
  await verifyAdminPin(pin)
  const rows = await fetchRows()
  const byId = new Map(rows.map((row) => [row.product_id, row]))
  return (await getPublicCatalogProducts()).map((product) => ({ ...product, ...recordFromRow(product, byId.get(product.id)) }))
}

export async function saveAdminProductPricing(pin: string, input: {
  productId: string
  basePrice10Inch: number | null
  unitPrice: number | null
  colors: ProductColorPrice[]
}) {
  await verifyAdminPin(pin)
  const catalogProduct = (await getPublicCatalogProducts()).find((item) => item.id === input.productId) ?? getDefaultProduct(input.productId)
  if (!catalogProduct) throw new Error('That product is not in the QLH catalog.')
  const isHair = isHairProduct(catalogProduct)
  const variableHair = isHair && !catalogProduct.fixedPrice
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
      product_id: catalogProduct.id,
      is_hair: isHair,
      base_price_10_inch: basePrice10Inch,
      unit_price: unitPrice,
      colors: normalizedColors,
      updated_at: new Date().toISOString(),
    }),
  }, 'saving product pricing')
  if (!response.ok) throw await supabaseResponseError(response, 'Could not save product pricing. Confirm the product_pricing table and service role grants are set up')
  const rows = await response.json() as PricingRow[]
  return recordFromRow(catalogProduct, rows[0])
}

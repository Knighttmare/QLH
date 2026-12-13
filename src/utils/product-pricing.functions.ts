import { createServerFn } from '@tanstack/react-start'
import { getAdminProductPricing, getPublicCatalogProducts, getPublicProductPricing, saveAdminProduct, saveAdminProductPricing, uploadAdminProductImage } from './product-pricing.server'
import type { ProductColorPrice } from './pricing'
import type { Product } from '@/data/products'

export const getStorefrontProductPricing = createServerFn({ method: 'GET' })
  .handler(() => getPublicProductPricing())

export const getStorefrontCatalog = createServerFn({ method: 'GET' })
  .handler(() => getPublicCatalogProducts())

export const adminGetProductPricing = createServerFn({ method: 'POST' })
  .validator((data: { pin: string }) => data)
  .handler(({ data }) => getAdminProductPricing(data.pin))

export const adminSaveProductPricing = createServerFn({ method: 'POST' })
  .validator((data: { pin: string; productId: string; basePrice10Inch: number | null; unitPrice: number | null; colors: ProductColorPrice[] }) => data)
  .handler(({ data }) => saveAdminProductPricing(data.pin, data))

export const adminSaveProduct = createServerFn({ method: 'POST' })
  .validator((data: { pin: string; product: Product }) => data)
  .handler(({ data }) => saveAdminProduct(data.pin, data.product))

export const adminUploadProductImage = createServerFn({ method: 'POST' })
  .validator((data: { pin: string; name: string; base64: string }) => data)
  .handler(({ data }) => uploadAdminProductImage(data.pin, data.name, data.base64))

import { createServerFn } from '@tanstack/react-start'
import { getAdminProductPricing, getPublicProductPricing, saveAdminProductPricing } from './product-pricing.server'
import type { ProductColorPrice } from './pricing'

export const getStorefrontProductPricing = createServerFn({ method: 'GET' })
  .handler(() => getPublicProductPricing())

export const adminGetProductPricing = createServerFn({ method: 'POST' })
  .validator((data: { pin: string }) => data)
  .handler(({ data }) => getAdminProductPricing(data.pin))

export const adminSaveProductPricing = createServerFn({ method: 'POST' })
  .validator((data: { pin: string; productId: string; basePrice10Inch: number | null; unitPrice: number | null; colors: ProductColorPrice[] }) => data)
  .handler(({ data }) => saveAdminProductPricing(data.pin, data))

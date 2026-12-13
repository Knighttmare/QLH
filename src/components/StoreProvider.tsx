import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { products as defaultProducts, type Product } from '@/data/products'
import type { CartLine } from '@/utils/cart'
import { readCart, writeCart } from '@/utils/cart'
import { unitPrice, type ProductPricingRecord } from '@/utils/pricing'
import { getStorefrontCatalog, getStorefrontProductPricing } from '@/utils/product-pricing.functions'
import { photoForColor } from '@/data/color-photos'

type StoreContextValue = {
  lines: CartLine[]
  addLine: (line: CartLine) => void
  removeLine: (key: string) => void
  setQuantity: (key: string, quantity: number) => void
  clearCart: () => void
  openCart: () => void
  cartOpen: boolean
  setCartOpen: (open: boolean) => void
  pricingOverrides: Record<string, ProductPricingRecord>
  products: Product[]
  refreshCatalog: () => Promise<void>
  refreshPricing: () => Promise<void>
}
const StoreContext = createContext<StoreContextValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [cartReady, setCartReady] = useState(false)
  const [pricingReady, setPricingReady] = useState(false)
  const [pricingOverrides, setPricingOverrides] = useState<Record<string, ProductPricingRecord>>({})
  const [products, setProducts] = useState<Product[]>(defaultProducts)
  useEffect(() => { setLines(readCart()); setCartReady(true) }, [])
  useEffect(() => { if (cartReady) writeCart(lines) }, [cartReady, lines])

  const refreshPricing = useCallback(async () => {
    try {
      const rows = await getStorefrontProductPricing()
      setPricingOverrides(Object.fromEntries(rows.map((row) => [row.productId, row])))
    } catch {
      // Keep the local catalog prices available if the pricing service is offline.
    } finally {
      setPricingReady(true)
    }
  }, [])

  const refreshCatalog = useCallback(async () => {
    try { setProducts(await getStorefrontCatalog()) }
    catch { /* The compiled catalog remains usable if Supabase is not configured. */ }
  }, [])

  useEffect(() => {
    void refreshPricing()
    void refreshCatalog()
    const onFocus = () => { void refreshPricing(); void refreshCatalog() }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refreshPricing, refreshCatalog])

  useEffect(() => {
    if (!cartReady || !pricingReady) return
    setLines((current) => current.map((line) => {
      const product = products.find((item) => item.id === line.productId)
      if (!product) return line
      return { ...line, title: product.title, image: photoForColor(product.image, line.color ?? '', product.colorPhotos), unitPrice: unitPrice(product, line.length ?? 10, line.closure ?? '2x6', line.color ?? '', pricingOverrides[line.productId]) }
    }))
  }, [cartReady, pricingReady, pricingOverrides, products])

  const value = useMemo<StoreContextValue>(() => ({
    lines,
    addLine: (line) => setLines((current) => {
      const existing = current.find((item) => item.key === line.key)
      return existing
        ? current.map((item) => item.key === line.key ? { ...item, quantity: item.quantity + 1 } : item)
        : [...current, line]
    }),
    removeLine: (key) => setLines((current) => current.filter((item) => item.key !== key)),
    setQuantity: (key, quantity) => setLines((current) => current.map((item) => item.key === key ? { ...item, quantity: Math.max(1, quantity) } : item)),
    clearCart: () => setLines([]),
    openCart: () => setCartOpen(true),
    cartOpen,
    setCartOpen,
    pricingOverrides,
    products,
    refreshCatalog,
    refreshPricing,
  }), [lines, cartOpen, pricingOverrides, products, refreshCatalog, refreshPricing])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const value = useContext(StoreContext)
  if (!value) throw new Error('useStore must be used inside StoreProvider')
  return value
}

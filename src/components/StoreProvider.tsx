import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getProduct } from '@/data/products'
import type { CartLine } from '@/utils/cart'
import { readCart, writeCart } from '@/utils/cart'
import { unitPrice, type ProductPricingRecord } from '@/utils/pricing'
import { getStorefrontProductPricing } from '@/utils/product-pricing.functions'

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
  refreshPricing: () => Promise<void>
}
const StoreContext = createContext<StoreContextValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [cartReady, setCartReady] = useState(false)
  const [pricingReady, setPricingReady] = useState(false)
  const [pricingOverrides, setPricingOverrides] = useState<Record<string, ProductPricingRecord>>({})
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

  useEffect(() => {
    void refreshPricing()
    const onFocus = () => { void refreshPricing() }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refreshPricing])

  useEffect(() => {
    if (!cartReady || !pricingReady) return
    setLines((current) => current.map((line) => {
      const product = getProduct(line.productId)
      if (!product) return line
      return { ...line, title: product.title, image: product.image, unitPrice: unitPrice(product, line.length ?? 10, line.closure ?? '2x6', line.color ?? '', pricingOverrides[line.productId]) }
    }))
  }, [cartReady, pricingReady, pricingOverrides])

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
    refreshPricing,
  }), [lines, cartOpen, pricingOverrides, refreshPricing])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const value = useContext(StoreContext)
  if (!value) throw new Error('useStore must be used inside StoreProvider')
  return value
}

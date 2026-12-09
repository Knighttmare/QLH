import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { CartLine } from '@/utils/cart'
import { readCart, writeCart } from '@/utils/cart'

type StoreContextValue = {
  lines: CartLine[]
  addLine: (line: CartLine) => void
  removeLine: (key: string) => void
  setQuantity: (key: string, quantity: number) => void
  clearCart: () => void
  openCart: () => void
  cartOpen: boolean
  setCartOpen: (open: boolean) => void
}
const StoreContext = createContext<StoreContextValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  useEffect(() => setLines(readCart()), [])
  useEffect(() => writeCart(lines), [lines])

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
  }), [lines, cartOpen])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const value = useContext(StoreContext)
  if (!value) throw new Error('useStore must be used inside StoreProvider')
  return value
}

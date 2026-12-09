import type { Product } from '@/data/products'

export function searchProducts(products: Product[], query: string, category = 'All') {
  const q = query.trim().toLowerCase()
  return products.filter((product) => {
    const inCategory = category === 'All' || product.category === category
    const haystack = [product.title, product.category, product.description, ...(product.colors ?? [])].join(' ').toLowerCase()
    return inCategory && (!q || haystack.includes(q))
  })
}

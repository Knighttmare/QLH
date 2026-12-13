import { useMemo } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowUpRight, Search, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { categories } from '@/data/collections'
import { products as fallbackProducts } from '@/data/products'
import { searchProducts } from '@/utils/catalog-search'
import { ProductCard } from '@/components/ProductCard'
import { useStore } from '@/components/StoreProvider'
import { unitPrice } from '@/utils/pricing'
import { seoHead, updateDocumentMetadata } from '@/utils/seo'
import { useEffect } from 'react'

type SearchParams = { q?: string; category?: string }
export const Route = createFileRoute('/catalog')({
  head: () => seoHead('Shop Wigs, Hair & Care | Qween’s Luxe House', 'Browse Qween’s Luxe House wigs, hair textures, colors, closures, and satin care. Filter the collection and customize your look.', '/catalog'),
  validateSearch: (search: Record<string, unknown>): SearchParams => ({ q: typeof search.q === 'string' ? search.q : '', category: typeof search.category === 'string' ? search.category : 'All' }),
  component: CatalogPage,
})

function CatalogPage() {
  const { q = '', category = 'All' } = Route.useSearch()
  const navigate = useNavigate({ from: '/catalog' })
  const [sort, setSort] = useState('featured')
  const { pricingOverrides, products } = useStore()
  useEffect(() => {
    const title = category === 'All' ? 'Shop Wigs, Hair & Care | Qween’s Luxe House' : `${category} Collection | Qween’s Luxe House`
    const description = category === 'All' ? 'Browse Qween’s Luxe House wigs, hair textures, colors, closures, and satin care. Filter the collection and customize your look.' : `Explore the Qween’s Luxe House ${category.toLowerCase()} collection. Compare styles, colors, and prices, and find your next look.`
    updateDocumentMetadata(title, description)
  }, [category])
  const results = useMemo(() => {
    const found = searchProducts(products.length ? products : fallbackProducts, q, category)
    const startingPrice = (product: (typeof products)[number]) => unitPrice(product, 10, '2x6', product.colors?.[0] ?? '', pricingOverrides[product.id])
    if (sort === 'price-low') return [...found].sort((a, b) => startingPrice(a) - startingPrice(b))
    if (sort === 'price-high') return [...found].sort((a, b) => startingPrice(b) - startingPrice(a))
    if (sort === 'name') return [...found].sort((a, b) => a.title.localeCompare(b.title))
    return found
  }, [q, category, sort, pricingOverrides])
  return <>
    <section className="catalog-hero"><div><span className="eyebrow light">Made for your crown</span><h1>The collection<span>.</span></h1><p>Find the texture, length and finish that feels most like you.</p></div><div className="catalog-mark">QLH<br /><span>01 — HAIR & CARE</span></div></section>
    <section className="catalog-wrap">
      <div className="catalog-toolbar"><div className="catalog-search"><Search size={17} /><input value={q} onChange={(event) => void navigate({ search: (previous) => ({ ...previous, q: event.target.value || undefined }) })} placeholder="Search styles, textures, colors…" aria-label="Search catalog" /></div><label className="sort-select"><SlidersHorizontal size={15} /><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name: A to Z</option></select></label></div>
      <div className="category-tabs" role="tablist" aria-label="Collections">{categories.map((name) => <button key={name} role="tab" aria-selected={category === name} className={category === name ? 'active' : ''} onClick={() => void navigate({ search: (previous) => ({ ...previous, category: name === 'All' ? undefined : name }) })}>{name}</button>)}</div>
      <div className="catalog-result-row"><span>{results.length} {results.length === 1 ? 'piece' : 'pieces'} in this edit</span>{q && <button onClick={() => void navigate({ search: { category } })}>Clear search</button>}</div>
      {results.length ? <div className="product-grid">{results.map((product) => <ProductCard key={product.id} product={product} />)}</div> : <div className="empty-results"><span className="eyebrow">Nothing found just yet</span><h2>Try another search<span className="gold-period">.</span></h2><p>Search a texture, style or color. For unlisted shades, our vendor can confirm what’s available.</p><Link className="button button-dark" to="/contact">Ask QLH <ArrowUpRight size={16} /></Link></div>}
      <p className="catalog-delivery-note">Displayed prices are for items only. Nationwide delivery is quoted separately by the courier.</p>
    </section>
  </>
}

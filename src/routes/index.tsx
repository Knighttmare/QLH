import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUpRight, Sparkles } from 'lucide-react'
import { products as fallbackProducts } from '@/data/products'
import { siteMedia } from '@/data/site-media'
import { ProductCard } from '@/components/ProductCard'
import { CollectionNav } from '@/components/CollectionNav'
import { TrackLookup } from '@/components/TrackLookup'
import { seoHead, updateDocumentMetadata } from '@/utils/seo'
import { useEffect } from 'react'
import { useStore } from '@/components/StoreProvider'

const closureLabels: Record<string, string> = {
  '2x6': '2x6',
  '5x5': '5x5',
  '6x6': '6x6',
  'full-frontal': 'Full Frontal',
}
const hairSlugToProductId: Record<string, string> = {
  'bone-straight': 'bone-straight',
  'pixies-curl': 'pixies-curl',
  'bouncy-hair': 'bouncy-hair',
  'yaki-kinky-straight': 'yaki-kinky-straight',
  'burmese-curl': 'burmese-curl',
  'straight-hair': 'straight-hair',
  'deep-wave': 'deep-wave',
  'full-frontal': 'full-frontal',
  'messy-bun': 'messy-bun',
  'royal-satin-care-set': 'royal-satin-care',
}
const availableLengths = Array.from({ length: 36 }, (_, index) => 5 + index)

type HomeSearch = { hair?: string; length?: number; closure?: string }

export const Route = createFileRoute('/')({
  head: () => seoHead("Qween's Luxe House | Luxury Hair Made for Your Crown", 'Shop luxury wigs, expressive textures, and satin hair care at Qween’s Luxe House. Explore the collection and find your next look.', '/'),
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const rawHair = typeof search.hair === 'string' ? search.hair.toLowerCase() : ''
    const hair = Object.hasOwn(hairSlugToProductId, rawHair) ? rawHair : undefined
    const rawLength = typeof search.length === 'number' || typeof search.length === 'string' ? Number(search.length) : NaN
    const length = availableLengths.includes(rawLength) ? rawLength : undefined
    const rawClosure = typeof search.closure === 'string' ? search.closure.toLowerCase().replaceAll(' ', '-') : ''
    const closure = Object.hasOwn(closureLabels, rawClosure) ? rawClosure : undefined
    return { hair, length, closure }
  },
  component: HomePage,
})

function HomePage() {
  const { hair, length, closure } = Route.useSearch()
  const { products } = useStore()
  const catalog = products.length ? products : fallbackProducts
  const linkedProduct = hair ? catalog.find((product) => product.id === hairSlugToProductId[hair]) : undefined
  const displayedProducts = linkedProduct ? [linkedProduct] : catalog.filter((product) => product.featured).slice(0, 4)

  useEffect(() => {
    if (linkedProduct) updateDocumentMetadata(`${linkedProduct.title} | Qween’s Luxe House`, `Explore ${linkedProduct.title} at Qween’s Luxe House. Select your length, closure, color, and see your item price.`)
    else updateDocumentMetadata("Qween's Luxe House | Luxury Hair Made for Your Crown", 'Shop luxury wigs, expressive textures, and satin hair care at Qween’s Luxe House. Explore the collection and find your next look.')
  }, [linkedProduct])

  return <>
    <section className="hero" style={{ backgroundImage: `${siteMedia.heroOverlay}, url('${siteMedia.heroBackground}')`, backgroundPosition: `center, ${siteMedia.heroPosition}` }}>
      <div className="hero-grain" />
      <div className="hero-copy">
        <div className="hero-kicker"><span /> THE QLH EDIT · LUXURY HAIR & CARE</div>
        <h1>Find your<br /><em>hair era.</em></h1>
        <p>Beautiful hair, thoughtfully selected to make you feel like the main character in every room.</p>
        <div className="hero-actions"><Link className="button button-primary" to="/catalog">Shop collections <ArrowUpRight size={17} /></Link><a className="button button-outline" href="#track-order">Track your order <ArrowDown size={16} /></a></div>
        <div className="hero-signature"><span>✳</span><span>✳</span><span>✳</span> Your texture. Your crown. Your way.</div>
      </div>
      <div className="hero-side-note">QLH · EST. WITH LOVE</div>
      <div className="hero-scroll">SCROLL TO EXPLORE <span /></div>
    </section>

    <section className="section-wrap best-section" id="best-sellers">
      <div className="section-heading"><div><span className="eyebrow">{linkedProduct ? 'Your selected look' : 'Chosen with intention'}</span><h2>{linkedProduct ? linkedProduct.title : 'Our best sellers'}<span className="gold-period">.</span></h2><p className="section-subtitle">{linkedProduct ? 'Choose your options and see the item price update straight away.' : 'The styles our crown community keeps coming back to.'}</p></div><Link className="text-link" to="/catalog">Shop all hair <span>↗</span></Link></div>
      <div className={`product-grid featured-grid${linkedProduct ? ' featured-grid-selected' : ''}`}>{displayedProducts.map((product) => <ProductCard key={product.id} product={product} initialLength={linkedProduct ? length ?? 20 : undefined} initialClosure={linkedProduct ? closureLabels[closure ?? '5x5'] : undefined} autoScroll={Boolean(linkedProduct)} />)}</div>
    </section>

    <section className="track-band" id="track-order"><div className="track-band-inner"><TrackLookup /></div></section>
    <CollectionNav />

    <section className="editorial-section"><div className="editorial-image"><img src="/images/burmese-curl.jpg" alt="QLH curls, photographed on a display stand" width={418} height={768} loading="lazy" decoding="async" /><span className="editorial-stamp">01 <i>—</i> THE QLH EDIT</span></div><div className="editorial-copy"><span className="eyebrow">A little more you</span><h2>Good hair is<br /><em>a feeling.</em></h2><p>From sleek and polished to soft and full, choose the look that lets you show up exactly as you are.</p><Link className="button button-dark" to="/about">Meet QLH <ArrowUpRight size={16} /></Link></div></section>

    <section className="purple-cta"><div className="cta-sparkle"><Sparkles size={31} /></div><span className="eyebrow light">Your crown, your rules</span><h2>Let’s find your<br /><em>next favorite.</em></h2><p>Tell us what you love and we’ll help you choose.</p><Link className="button button-light" to="/catalog">Explore the collection <ArrowUpRight size={17} /></Link><span className="cta-ornament">QLH</span></section>

    <section className="community-section"><div><span className="eyebrow">The QLH community</span><h2>Your story could be<br />the next one we share<span className="gold-period">.</span></h2><p>We’re saving this space for real customer hair stories. Want to be featured? Send us your look.</p></div><a className="button button-dark" href="https://wa.me/2349093784721?text=Hello%20QLH%2C%20I%27d%20love%20to%20share%20my%20hair%20story.">Share your QLH look <ArrowUpRight size={16} /></a></section>
  </>
}

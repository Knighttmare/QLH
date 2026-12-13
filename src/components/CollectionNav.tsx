import { Link } from '@tanstack/react-router'
import { collections } from '@/data/collections'

export function CollectionNav() {
  return <section className="section-wrap collection-section">
    <div className="section-heading"><div><span className="eyebrow">Find your feeling</span><h2>Shop by collection<span className="gold-period">.</span></h2></div><Link className="text-link" to="/catalog">View all collections <span>↗</span></Link></div>
    <div className="collection-grid">{collections.map((item, index) => <Link key={item.name} to="/catalog" search={{ category: item.name }} className="collection-card">
      <div className="collection-image"><img src={item.image} alt="" width={item.width} height={item.height} loading="lazy" decoding="async" /><span className="collection-number">0{index + 1}</span></div>
      <div className="collection-copy"><div><small>{item.count}</small><h3>{item.name}</h3></div><span className="round-arrow">↗</span></div>
    </Link>)}</div>
  </section>
}

import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Menu, Search, ShoppingBag, X } from 'lucide-react'
import { useStore } from './StoreProvider'
import { inquiryLink } from '@/utils/whatsapp'

const links = [['Shop', '/catalog'], ['Our Story', '/about'], ['Contact', '/contact']] as const

function TrackingForm({ close }: { close?: () => void }) {
  const [ref, setRef] = useState('')
  const navigate = useNavigate()
  return <form className="nav-track" onSubmit={(event) => { event.preventDefault(); if (ref.trim()) { void navigate({ to: '/track', search: { ref: ref.trim().toUpperCase() } }); close?.() } }}>
    <input aria-label="Order reference" value={ref} onChange={(event) => setRef(event.target.value)} placeholder="Order reference" />
    <button className="nav-track-button" aria-label="Track order" type="submit"><span>Track</span><Search size={15} /></button>
  </form>
}

export function Header() {
  const { lines, openCart } = useStore()
  const [menuOpen, setMenuOpen] = useState(false)
  const count = lines.reduce((sum, line) => sum + line.quantity, 0)
  const close = () => setMenuOpen(false)
  return <>
    <div className="site-header-stack">
    <div className="announcement"><span>Luxury hair, made for your crown</span><span className="announcement-dot">✦</span><span>Nationwide delivery · <a href={inquiryLink()} target="_blank" rel="noreferrer">Need help? Contact us</a></span></div>
    <header className="site-header">
      <Link to="/" className="brand-lockup" aria-label="Qween's Luxe House home">
        <img src="/images/qlh-logo-cropped.jpg" alt="QLH — The Luxury Hair made for ur Crown" width={1270} height={950} />
        <span className="brand-wordmark"><b>QWEEN'S LUXE HOUSE</b><small>THE LUXURY HAIR MADE FOR UR CROWN</small></span>
      </Link>
      <nav className="desktop-nav" aria-label="Main navigation">
        {links.map(([label, href]) => <Link key={href} to={href}>{label}</Link>)}
        <Link to="/track">Track order</Link>
      </nav>
      <div className="header-actions">
        <Link className="header-search" to="/catalog" aria-label="Search catalog"><Search /></Link>
        <button className="bag-button" type="button" onClick={openCart} aria-label={`Open bag, ${count} items`}><ShoppingBag /><span className="bag-count">{count}</span></button>
        <button className="menu-button" type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu /></button>
      </div>
    </header>
    </div>
    {menuOpen && <div className="mobile-menu-backdrop" onClick={close} role="presentation">
      <aside className="mobile-menu" onClick={(event) => event.stopPropagation()} aria-label="Mobile menu">
        <div className="mobile-menu-top"><span>Explore QLH</span><button type="button" onClick={close} aria-label="Close menu"><X /></button></div>
        {links.map(([label, href]) => <Link key={href} to={href} onClick={close}>{label}<span>↗</span></Link>)}
        <TrackingForm close={close} />
        <div className="mobile-menu-note">Your texture. Your crown. Your way.</div>
      </aside>
    </div>}
  </>
}

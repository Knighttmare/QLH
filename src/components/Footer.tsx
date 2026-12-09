import { ArrowUpRight, Instagram } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { contacts } from '@/utils/whatsapp'

export function Footer() {
  return <footer className="site-footer">
    <div className="footer-top">
      <div className="footer-brand"><div className="footer-monogram">QLH</div><h2>Made for your crown.</h2><p>Luxury hair and care, selected to let your confidence take the lead.</p></div>
      <div className="footer-column"><span className="footer-label">Explore</span><Link to="/catalog">Shop the collection</Link><Link to="/about">Our story</Link><Link to="/track">Track your order</Link><Link to="/contact">Contact</Link></div>
      <div className="footer-column"><span className="footer-label">Say hello</span><a href="https://wa.me/2349093784721">Order on WhatsApp <ArrowUpRight size={14} /></a><a href={`tel:${contacts.care.replaceAll(' ', '')}`}>{contacts.care}</a><a href={contacts.community}>Join our WhatsApp community <ArrowUpRight size={14} /></a><a href={contacts.instagram}><Instagram size={14} /> Instagram</a><a href={contacts.facebook}>Facebook <ArrowUpRight size={14} /></a></div>
      <div className="footer-cta"><span className="eyebrow light">Your next good hair day</span><h3>Find the style<br />that feels like you.</h3><Link className="button button-light" to="/catalog">Shop all hair <ArrowUpRight size={17} /></Link></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} Qween's Luxe House</span><span>Delivery is quoted separately by the courier.</span><span>Made with care in Nigeria</span></div>
  </footer>
}

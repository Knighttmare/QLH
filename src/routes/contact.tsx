import { createFileRoute } from '@tanstack/react-router'
import { ArrowUpRight, Instagram, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { contacts } from '@/utils/whatsapp'
import { seoHead } from '@/utils/seo'

export const Route = createFileRoute('/contact')({ head: () => seoHead('Contact Qween’s Luxe House | Hair & Order Help', 'Contact the Qween’s Luxe House team for style advice, color and length availability, order questions, and delivery help.', '/contact'), component: ContactPage })

function ContactPage() {
  return <>
    <section className="contact-hero"><span className="eyebrow light">We’re one message away</span><h1>Let’s talk<br /><em>good hair.</em></h1><p>Questions about a style, a shade, or your order? We’re happy to help.</p></section>
    <section className="contact-layout"><div className="contact-main"><span className="eyebrow">Reach the QLH team</span><h2>How can we help<span className="gold-period">?</span></h2><div className="contact-cards">
      <a className="contact-card featured-contact" href="https://wa.me/2349093784721"><span className="contact-icon"><MessageCircle /></span><small>ORDER & STYLE HELP</small><b>WhatsApp QLH</b><span>{contacts.order}<ArrowUpRight size={16} /></span></a>
      <a className="contact-card" href="tel:+2349066909700"><span className="contact-icon"><Phone /></span><small>CUSTOMER CARE</small><b>Call our team</b><span>{contacts.care}<ArrowUpRight size={16} /></span></a>
      <a className="contact-card" href={contacts.community}><span className="contact-icon"><MessageCircle /></span><small>COMMUNITY</small><b>Join the QLH circle</b><span>WhatsApp community<ArrowUpRight size={16} /></span></a>
      <a className="contact-card" href={contacts.instagram}><span className="contact-icon"><Instagram /></span><small>FOLLOW ALONG</small><b>Find us on Instagram</b><span>@qween_omo<ArrowUpRight size={16} /></span></a>
      <a className="contact-card" href={contacts.facebook}><span className="contact-icon"><ArrowUpRight /></span><small>FOLLOW ALONG</small><b>Find us on Facebook</b><span>QLH social<ArrowUpRight size={16} /></span></a>
    </div></div><aside className="contact-aside"><div className="contact-aside-top"><MapPin size={23} /><span className="eyebrow light">Nationwide delivery</span></div><h3>Wherever you are,<br />your crown can travel.</h3><p>Delivery pricing is confirmed separately by the courier and is not included in the item total.</p><div className="contact-divider" /><p>For an unlisted color or length, message us and we’ll confirm current vendor availability.</p><a href="https://wa.me/2349093784721?text=Hello%20QLH%2C%20please%20help%20me%20confirm%20a%20color%20or%20length.">Ask about an option <ArrowUpRight size={15} /></a></aside></section>
  </>
}

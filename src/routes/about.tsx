import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowUpRight, Heart, Sparkles, Star } from 'lucide-react'
import { seoHead } from '@/utils/seo'

export const Route = createFileRoute('/about')({ head: () => seoHead('Our Story | Qween’s Luxe House', 'Meet Qween’s Luxe House, a beauty and hair care brand helping you find styles that feel like you.', '/about'), component: AboutPage })

function AboutPage() {
  return <>
    <section className="page-hero about-hero"><div><span className="eyebrow light">A little about us</span><h1>Hair made for<br /><em>your crown.</em></h1><p>Qween’s Luxe House brings together expressive hair and thoughtful care, so choosing your next look can feel as good as wearing it.</p><Link className="button button-primary" to="/catalog">Find your style <ArrowUpRight size={16} /></Link></div><div className="page-hero-image"><img src="/images/bouncy-hair.jpg" alt="QLH bouncy hair style" width={390} height={768} loading="lazy" decoding="async" /></div></section>
    <section className="section-wrap about-story"><div className="about-story-aside"><span className="eyebrow">The QLH feeling</span><div className="about-roundel">QLH<br /><small>MADE FOR YOUR CROWN</small></div></div><div className="about-story-copy"><h2>There’s a look<br />that feels like <em>you.</em></h2><p>Some days call for a sleek finish. Others call for curls with a little extra movement. We believe the right style can make getting ready feel like a small celebration of yourself.</p><p>That’s why QLH brings hair and satin care together in one place, with options to explore and a real person ready to help you choose.</p><div className="about-values"><div><Sparkles /><b>Explore freely</b><span>Choose a texture, length and shade that feels right.</span></div><div><Heart /><b>Care for your crown</b><span>Find thoughtful touches for your hair routine.</span></div><div><Star /><b>Here to help</b><span>Ask us when you want a second opinion.</span></div></div><Link className="text-link" to="/contact">Talk to QLH <span>↗</span></Link></div></section>
    <section className="purple-cta about-cta"><span className="eyebrow light">Make it your moment</span><h2>Your texture.<br /><em>Your crown.</em></h2><Link className="button button-light" to="/catalog">Shop the edit <ArrowUpRight size={16} /></Link></section>
  </>
}

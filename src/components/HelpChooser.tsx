import { useEffect, useState } from 'react'
import { Bot, LoaderCircle, X } from 'lucide-react'
import { WhatsAppInquiryBubble } from './WhatsAppInquiryBubble'

const teasers = [
  'Confused on what to buy? Let our AI match your budget & style in 30 secs 👑✨',
  'Need help choosing? Tell our AI your budget & look! 🛍️✨',
  'Not sure what will fit you? Ask our AI Stylist — get hair picks for your budget! 💁‍♀️',
]

export function HelpChooser() {
  const [teaser, setTeaser] = useState(true)
  const [teaserIndex, setTeaserIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const botId = import.meta.env.VITE_BOTPRESS_BOT_ID as string | undefined

  useEffect(() => {
    const interval = window.setInterval(() => setTeaserIndex((index) => (index + 1) % teasers.length), 10000)
    return () => window.clearInterval(interval)
  }, [])

  async function openStylist() {
    setTeaser(false)
    setError('')
    if (!botId) {
      setError('Botpress is not configured yet. Add the QLH Bot ID to the site environment.')
      return
    }
    setLoading(true)
    try {
      const { openBotpressWebchat } = await import('@/utils/botpress-edge')
      await openBotpressWebchat(botId)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The QLH AI Stylist could not be opened. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return <div className="help-widget">
    {teaser && <div className="help-teaser"><span key={teaserIndex} className="help-teaser-message" aria-live="polite">{teasers[teaserIndex]}</span><button onClick={() => setTeaser(false)} aria-label="Dismiss help suggestion"><X size={13} /></button></div>}
    {error && <div className="help-connect-error" role="status">{error}</div>}
    <button className="help-launcher" onClick={() => void openStylist()} disabled={loading} aria-label={loading ? 'Opening QLH AI Stylist' : 'Open QLH AI Stylist'}>{loading ? <LoaderCircle className="help-spinner" /> : <Bot />}<span>{loading ? 'Opening stylist…' : 'Help me choose'}</span></button>
    <WhatsAppInquiryBubble />
  </div>
}

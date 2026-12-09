import { MessageCircle } from 'lucide-react'
import { inquiryLink } from '@/utils/whatsapp'

export function WhatsAppInquiryBubble() {
  return <a className="whatsapp-inquiry-bubble" href={inquiryLink()} target="_blank" rel="noreferrer" aria-label="Chat with Qween’s Luxe House on WhatsApp">
    <MessageCircle size={18} /><span>Chat with us</span>
  </a>
}

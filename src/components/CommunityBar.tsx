import { UsersRound } from 'lucide-react'
import { contacts } from '@/utils/whatsapp'

export function CommunityBar() {
  return <a className="community-bar" href={contacts.community} target="_blank" rel="noreferrer"><UsersRound size={17} /><span>Join our WhatsApp community</span><span className="community-arrow">↗</span></a>
}

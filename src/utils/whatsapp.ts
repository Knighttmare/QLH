export const contacts = {
  order: '+234 909 378 4721',
  orderDigits: '2349093784721',
  care: '+234 906 690 9700',
  community: import.meta.env.VITE_WHATSAPP_COMMUNITY_URL || 'https://chat.whatsapp.com/IA12EBXb5OD10PN0Vt4Keb?mode=gi_t',
  instagram: 'https://www.instagram.com/qween_omo/',
  facebook: 'https://www.facebook.com/share/1DrdpnQrgB/',
}

export const inquiryMessage = 'Hi, Qween’s Luxe House. I’m here to make an inquiry. My name is ----.'
export const inquiryLink = (message = inquiryMessage) => `https://wa.me/${contacts.orderDigits}?text=${encodeURIComponent(message)}`

import { colorOptions } from './color-photos'

export type Product = {
  id: string
  title: string
  category: string
  description: string
  image: string
  imageWidth: number
  imageHeight: number
  defaultColor?: string
  colorPhotos?: Record<string, string>
  colorPhotoDimensions?: Record<string, { width: number; height: number }>
  tryOnCutoutImage?: string
  colorTryOnCutouts?: Record<string, string>
  inStock?: boolean
  isHair?: boolean
  basePrice: number
  fixedPrice?: boolean
  lengths?: number[]
  closures?: string[]
  colors?: string[]
  featured?: boolean
  badge?: string
}

const wigLengths = Array.from({ length: 36 }, (_, index) => 5 + index)
const closures = ['2x6', '5x5', '6x6', 'Full Frontal']
const colors = colorOptions.map((color) => color.name)

export const products: Product[] = [
  { id: 'bone-straight', title: 'Bone Straight', category: 'Wigs', description: 'Glass-smooth lengths with a clean, polished finish.', image: '/images/bone-straight.jpg', imageWidth: 402, imageHeight: 765, basePrice: 120000, lengths: wigLengths, closures, colors, featured: true, badge: 'Best seller' },
  { id: 'pixies-curl', title: 'Pixies Curl', category: 'Wigs', description: 'Soft defined curls with a playful, touchable shape.', image: '/images/pixies-curl.jpg', imageWidth: 395, imageHeight: 765, basePrice: 100000, lengths: wigLengths, closures, colors, featured: true },
  { id: 'bouncy-hair', title: 'Bouncy Hair', category: 'Wigs', description: 'Full, flowing movement and a naturally bouncy finish.', image: '/images/bouncy-hair.jpg', imageWidth: 390, imageHeight: 768, basePrice: 100000, lengths: wigLengths, closures, colors, featured: true, badge: 'Loved' },
  { id: 'yaki-kinky-straight', title: 'Yaki / Kinky Straight', category: 'Wigs', description: 'A softly textured straight look with beautiful body.', image: '/images/yaki-kinky.jpg', imageWidth: 395, imageHeight: 770, basePrice: 100000, lengths: wigLengths, closures, colors },
  { id: 'burmese-curl', title: 'Burmese Curl', category: 'Wigs', description: 'Rich, glossy curls made for a statement moment.', image: '/images/burmese-curl.jpg', imageWidth: 418, imageHeight: 768, basePrice: 100000, lengths: wigLengths, closures, colors, featured: true },
  { id: 'straight-hair', title: 'Straight Hair', category: 'Wigs', description: 'A versatile straight texture for easy everyday styling.', image: '/images/bone-straight.jpg', imageWidth: 402, imageHeight: 765, basePrice: 60000, lengths: wigLengths, closures, colors, badge: 'Image reference' },
  { id: 'deep-wave', title: 'Deep Wave', category: 'Wigs', description: 'Deep, defined waves with a soft, full silhouette.', image: '/images/deep-wave.jpg', imageWidth: 418, imageHeight: 768, basePrice: 60000, lengths: wigLengths, closures, colors },
  { id: 'full-frontal', title: 'Full Frontal', category: 'Frontals', description: 'A lace-front style with a natural hairline from the QLH collection.', image: '/images/qlh-hero-portrait.jpg', imageWidth: 1024, imageHeight: 1280, basePrice: 35000, fixedPrice: true, colors: ['Black', 'Other — confirm with vendor'], featured: true, badge: 'Fixed price' },
  { id: 'messy-bun', title: 'Messy Bun', category: 'Wigs', description: 'An effortless bun style for an instantly finished look.', image: '/images/full-frontal-messy-bun.jpg', imageWidth: 410, imageHeight: 768, basePrice: 35000, fixedPrice: true, colors: ['Black', 'Other — confirm with vendor'], badge: 'Fixed price' },
  { id: 'royal-satin-care', title: 'Royal Satin Care Set', category: 'Accessories', description: 'A satin set to help care for your hair overnight.', image: '/images/royal-satin-care.jpg', imageWidth: 428, imageHeight: 768, basePrice: 15000, fixedPrice: true, colors: ['Black', 'Other — confirm with vendor'], badge: 'Care essential' },
]

export const featuredProducts = products.filter((product) => product.featured)

export function slugifyProductName(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)
}

export function getProduct(id: string) {
  return products.find((product) => product.id === id)
}

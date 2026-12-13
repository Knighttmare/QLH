export const colorOptions = [
  { name: 'Black', value: 'black', tint: '#211b1a' },
  { name: 'Red', value: 'red', tint: '#9e263b' },
  { name: 'Burgundy', value: 'burgundy', tint: '#6c1838' },
  { name: 'Gold', value: 'gold', tint: '#bd9148' },
  { name: 'Piano', value: 'piano', tint: '#e9e0d2' },
  { name: 'Two-toned', value: 'two-toned', tint: '#8a5842' },
  { name: 'Other — confirm with vendor', value: 'other', tint: '#8c7b73' },
]

export function productPhoto(image: string, color: string, colorPhotos?: Record<string, string>): Promise<string> {
  // Use a real vendor/owner supplied photo for the selected shade. Never tint
  // the default photo because it creates misleading half-colored previews.
  return Promise.resolve(colorPhotos?.[color] || image)
}

export function photoForColor(image: string, color: string, colorPhotos?: Record<string, string>) {
  return colorPhotos?.[color] || image
}

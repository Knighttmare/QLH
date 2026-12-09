export const colorOptions = [
  { name: 'Black', value: 'black', tint: '#211b1a' },
  { name: 'Red', value: 'red', tint: '#9e263b' },
  { name: 'Burgundy', value: 'burgundy', tint: '#6c1838' },
  { name: 'Gold', value: 'gold', tint: '#bd9148' },
  { name: 'Piano', value: 'piano', tint: '#e9e0d2' },
  { name: 'Two-toned', value: 'two-toned', tint: '#8a5842' },
  { name: 'Other — confirm with vendor', value: 'other', tint: '#8c7b73' },
]

const shades: Record<string, [number, number, number]> = {
  Red: [190, 37, 47],
  Burgundy: [119, 28, 61],
  Gold: [184, 134, 48],
  Piano: [204, 191, 177],
}

export function productPhoto(image: string, color: string): Promise<string> {
  const target = shades[color]
  if (!target && color !== 'Two-toned') return Promise.resolve(image)
  return new Promise((resolve) => {
    const source = new Image()
    source.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = source.naturalWidth
      canvas.height = source.naturalHeight
      const context = canvas.getContext('2d')
      if (!context) return resolve(image)
      context.drawImage(source, 0, 0)
      const frame = context.getImageData(0, 0, canvas.width, canvas.height)
      const pixels = frame.data
      for (let index = 0; index < pixels.length; index += 4) {
        const [red, green, blue] = [pixels[index], pixels[index + 1], pixels[index + 2]]
        const brightness = (red + green + blue) / 3
        // Tint only the dark hair pixels. Beige display stands and the studio
        // background stay close to the catalogue photo.
        if (brightness > 142 || red > 168 || green > 145) continue
        const x = Math.floor((index / 4) % canvas.width)
        const shade = color === 'Two-toned' && x > canvas.width / 2 ? [168, 116, 71] : target ?? [119, 28, 61]
        const amount = color === 'Piano' ? 0.78 : 0.68
        const light = 0.52 + brightness / 370
        pixels[index] = Math.min(255, Math.round(red * (1 - amount) + shade[0] * light * amount))
        pixels[index + 1] = Math.min(255, Math.round(green * (1 - amount) + shade[1] * light * amount))
        pixels[index + 2] = Math.min(255, Math.round(blue * (1 - amount) + shade[2] * light * amount))
      }
      context.putImageData(frame, 0, 0)
      resolve(canvas.toDataURL('image/jpeg', 0.9))
    }
    source.onerror = () => resolve(image)
    source.src = image
  })
}

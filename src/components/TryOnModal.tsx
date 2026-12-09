import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Camera, Move, RotateCcw, Upload, X } from 'lucide-react'
import type { Product } from '@/data/products'
import { colorOptions } from '@/data/color-photos'

type Props = { product: Product; length: number; color: string; onClose: () => void }

function approximateHairCutout(src: string) {
  return new Promise<string>((resolve) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      if (!context) return resolve(src)
      context.drawImage(image, 0, 0)
      const frame = context.getImageData(0, 0, canvas.width, canvas.height)
      const pixels = frame.data
      for (let index = 0; index < pixels.length; index += 4) {
        const [red, green, blue] = [pixels[index], pixels[index + 1], pixels[index + 2]]
        // Catalogue photography uses a pale mannequin and warm studio backdrop.
        // This quick key removes most of those light pixels for a visual guide.
        const paleStudio = red > 142 && green > 112 && blue > 82
        const mannequinSkin = red > green * 1.08 && green > blue * 1.08 && red - blue < 115 && red > 65 && green > 40 && blue > 20
        if (paleStudio || mannequinSkin) pixels[index + 3] = 0
      }
      context.putImageData(frame, 0, 0)
      resolve(canvas.toDataURL('image/png'))
    }
    image.onerror = () => resolve(src)
    image.src = src
  })
}

const colorFilters: Record<string, string> = {
  Red: 'hue-rotate(305deg) saturate(1.8)',
  Burgundy: 'hue-rotate(280deg) saturate(1.6)',
  Gold: 'sepia(.8) saturate(1.8) hue-rotate(350deg)',
  Piano: 'grayscale(.3) brightness(1.1)',
  'Two-toned': 'hue-rotate(330deg) saturate(1.3)',
  'Other — confirm with vendor': 'none',
  Black: 'brightness(.82)',
}

export function TryOnModal({ product, length, color, onClose }: Props) {
  const [photo, setPhoto] = useState('')
  const [cutout, setCutout] = useState('')
  const [scale, setScale] = useState(90)
  const [position, setPosition] = useState({ x: 5, y: 3 })
  const drag = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null)
  const colorFilter = useMemo(() => colorFilters[color] ?? 'none', [color])

  useEffect(() => { void approximateHairCutout(product.image).then(setCutout) }, [product.image])
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onEscape)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onEscape); document.body.style.overflow = '' }
  }, [onClose])

  function readPhoto(file?: File) {
    if (!file || !file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = () => setPhoto(String(reader.result ?? ''))
    reader.readAsDataURL(file)
  }
  function onPointerDown(event: PointerEvent<HTMLImageElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, originX: position.x, originY: position.y }
  }
  function onPointerMove(event: PointerEvent<HTMLImageElement>) {
    if (!drag.current) return
    const stage = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!stage) return
    setPosition({ x: drag.current.originX + ((event.clientX - drag.current.x) / stage.width) * 100, y: drag.current.originY + ((event.clientY - drag.current.y) / stage.height) * 100 })
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="tryon-modal" role="dialog" aria-modal="true" aria-labelledby="tryon-title">
      <div className="tryon-head"><div><span className="eyebrow">A personal preview</span><h2 id="tryon-title">Try it on my face</h2></div><button className="icon-button" onClick={onClose} aria-label="Close try-on"><X /></button></div>
      <div className="tryon-content">
        <div className="tryon-stage-wrap">
          <div className={`tryon-stage ${photo ? 'has-photo' : ''}`}>
            {photo ? <img className="tryon-face" src={photo} alt="Your photo" /> : <div className="tryon-empty"><div className="face-outline"><span /></div><b>Your photo goes here</b><small>Choose a clear, front-facing picture.</small></div>}
            {photo && cutout && <img className="tryon-hair" src={cutout} alt="Drag to position the selected wig preview" draggable={false} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={(event) => { drag.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }} onLostPointerCapture={() => { drag.current = null }} style={{ left: `${position.x}%`, top: `${position.y}%`, width: `${scale}%`, filter: colorFilter, transform: `scaleY(${Math.min(1.25, .72 + length / 70)})`, transformOrigin: 'top center' }} />}
            <span className="tryon-stage-label">Preview only</span>
          </div>
          <div className="tryon-upload-actions">
            <label className="button button-dark"><Upload size={16} /> Upload a photo<input hidden type="file" accept="image/*" onChange={(event) => readPhoto(event.target.files?.[0])} /></label>
            <label className="button button-quiet"><Camera size={16} /> Take a photo<input hidden type="file" accept="image/*" capture="user" onChange={(event) => readPhoto(event.target.files?.[0])} /></label>
          </div>
        </div>
        <div className="tryon-controls">
          <span className="eyebrow">Your selected look</span><h3>{product.title}</h3>
          <p className="tryon-detail">{length}" length <span>·</span> {color} <span>·</span> manual preview</p>
          <label className="control-label">Preview size <span>{scale}%</span><input type="range" min="48" max="120" value={scale} onChange={(event) => setScale(Number(event.target.value))} /></label>
          <p className="drag-hint"><Move size={15} /> Drag the wig preview on your photo to position it.</p>
          <button className="reset-button" onClick={() => { setScale(90); setPosition({ x: 5, y: 3 }) }}><RotateCcw size={14} /> Reset position</button>
          <div className="tryon-note">Approximate preview only. Product photos may include mannequin details, so the overlay is a guide, not a fit or color guarantee. Your photo stays on this device.</div>
          <button className="text-button" onClick={() => { setPhoto(''); setPosition({ x: 5, y: 3 }) }}>Remove my photo</button>
        </div>
      </div>
    </section>
  </div>
}

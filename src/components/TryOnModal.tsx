import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, LoaderCircle, RotateCcw, Upload, X } from 'lucide-react'
import type { Product } from '@/data/products'
import { formatNaira } from '@/utils/pricing'
import { detectTryOnFit, downscaleTryOnPhoto, prepareWigCutout, type AutoFit, type WigCutout } from '@/utils/try-on-vision'

type Props = { product: Product; length: number; color: string; price: number; onAddToBag: () => void; onClose: () => void }

export function TryOnModal({ product, length, color, price, onAddToBag, onClose }: Props) {
  const [photo, setPhoto] = useState('')
  const [cutout, setCutout] = useState<WigCutout | null>(null)
  const [fit, setFit] = useState<AutoFit | null>(null)
  const [zoom, setZoom] = useState(100)
  const [horizontal, setHorizontal] = useState(0)
  const [vertical, setVertical] = useState(0)
  const [tilt, setTilt] = useState(0)
  const [processing, setProcessing] = useState(false)
  const [status, setStatus] = useState('Upload a clear, front-facing photo to auto-fit the wig.')
  const faceRef = useRef<HTMLImageElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const photoGenerationRef = useRef(0)
  const visionReadyRef = useRef(false)
  const fitRequestedGenerationRef = useRef(-1)

  const selectedPhoto = product.colorPhotos?.[color] || product.image
  const cutoutSource = useMemo(() => product.colorTryOnCutouts?.[color] || (product.colorPhotos?.[color] ? product.colorPhotos[color] : product.tryOnCutoutImage || selectedPhoto), [product.colorPhotos, product.colorTryOnCutouts, product.image, product.tryOnCutoutImage, color, selectedPhoto])

  useEffect(() => {
    let active = true
    let previous: WigCutout | null = null
    setCutout(null)
    void prepareWigCutout(cutoutSource, Boolean(product.colorTryOnCutouts?.[color] || (!product.colorPhotos?.[color] && product.tryOnCutoutImage)), (readyCutout) => {
      if (!active) { if (readyCutout.owned) URL.revokeObjectURL(readyCutout.src); return }
      if (previous?.owned && previous.src !== readyCutout.src) URL.revokeObjectURL(previous.src)
      previous = readyCutout
      setCutout(readyCutout)
    })
      .then((prepared) => {
        if (!active) { if (prepared.owned) URL.revokeObjectURL(prepared.src); return }
        previous = prepared
        setCutout(prepared)
      })
      .catch(() => { if (active && photoGenerationRef.current === 0) setStatus('The wig preview is preparing. Your photo will stay visible.') })
    return () => { active = false; if (previous?.owned) URL.revokeObjectURL(previous.src) }
  }, [cutoutSource, color, product.colorTryOnCutouts, product.colorPhotos, product.tryOnCutoutImage])

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    const previousOverflow = document.body.style.overflow
    window.addEventListener('keydown', onEscape)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onEscape); document.body.style.overflow = previousOverflow }
  }, [onClose])

  async function fitFace(image = faceRef.current) {
    if (!image || !stageRef.current) return
    const generation = photoGenerationRef.current
    setProcessing(true)
    setStatus('Fitting hair…')
    try {
      const detected = await detectTryOnFit(image, stageRef.current)
      if (generation !== photoGenerationRef.current) return
      setFit(detected)
      setZoom(100); setHorizontal(0); setVertical(0); setTilt(0)
      setStatus('Ready — adjust the sliders if needed.')
    } catch {
      if (generation !== photoGenerationRef.current) return
      setFit({ centerX: 50, hairlineY: 32, width: 125, angle: 0 })
      setStatus('Ready — adjust the sliders if needed.')
    } finally { if (generation === photoGenerationRef.current) setProcessing(false) }
  }

  function startFitWhenReady() {
    const generation = photoGenerationRef.current
    const image = faceRef.current
    if (!visionReadyRef.current || !image?.complete || !image.naturalWidth || fitRequestedGenerationRef.current === generation) return
    fitRequestedGenerationRef.current = generation
    void fitFace(image)
  }

  useEffect(() => () => { if (photo.startsWith('blob:')) URL.revokeObjectURL(photo) }, [photo])

  function readPhoto(file?: File) {
    if (!file || !file.type.startsWith('image/')) return
    const generation = ++photoGenerationRef.current
    visionReadyRef.current = false
    fitRequestedGenerationRef.current = -1
    setFit({ centerX: 50, hairlineY: 32, width: 125, angle: 0 })
    setZoom(100); setHorizontal(0); setVertical(0); setTilt(0)
    setProcessing(true)
    setStatus('Fitting hair…')
    const previewUrl = URL.createObjectURL(file)
    setPhoto(previewUrl)
    void downscaleTryOnPhoto(file).then((optimized) => {
      if (generation !== photoGenerationRef.current) return
      visionReadyRef.current = true
      if (optimized !== file) {
        const optimizedUrl = URL.createObjectURL(optimized)
        setPhoto((current) => {
          if (current === previewUrl) return optimizedUrl
          URL.revokeObjectURL(optimizedUrl)
          return current
        })
      }
      startFitWhenReady()
    }).catch((error) => {
      if (generation !== photoGenerationRef.current) return
      setProcessing(false)
      setStatus('Your photo is shown. Ready — adjust the sliders if needed.')
    })
  }

  const overlayStyle = (() => {
    if (!fit || !cutout || !stageRef.current || !cutout.naturalWidth || !cutout.naturalHeight) return undefined
    const stage = stageRef.current.getBoundingClientRect()
    const width = fit.width * zoom / 100
    const imageHeight = (stage.width * width / 100) * (cutout.naturalHeight / cutout.naturalWidth)
    const top = fit.hairlineY + vertical - (imageHeight * cutout.anchorY / stage.height) * 100
    return { left: `${fit.centerX + horizontal}%`, top: `${top}%`, width: `${width}%`, transform: `translateX(-50%) rotate(${fit.angle + tilt}deg)` }
  })()

  function resetAutoFit() {
    setZoom(100); setHorizontal(0); setVertical(0); setTilt(0)
    fitRequestedGenerationRef.current = -1
    startFitWhenReady()
  }

  if (typeof document === 'undefined') return null
  return createPortal(<div className="modal-backdrop tryon-fullscreen-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="tryon-modal tryon-fullscreen" role="dialog" aria-modal="true" aria-labelledby="tryon-title">
      <header className="tryon-head"><div><span className="eyebrow">A personal preview</span><h2 id="tryon-title">Try it on my face</h2><p className="tryon-selected-summary">{product.title} <span>·</span> {length}" <span>·</span> {color} <span>·</span> {formatNaira(price)}</p></div><button className="icon-button" onClick={onClose} aria-label="Close try-on"><X /></button></header>
      <div className="tryon-content tryon-fullscreen-content">
        <div className="tryon-stage-wrap">
          <div ref={stageRef} className={`tryon-stage ${photo ? 'has-photo' : ''}`}>
            {photo ? <img ref={faceRef} className="tryon-face" src={photo} alt="Your photo for the wig preview" onLoad={startFitWhenReady} /> : <div className="tryon-empty"><div className="face-outline"><span /></div><b>Your photo goes here</b><small>Choose a clear, front-facing picture.</small></div>}
            {photo && cutout && <img className="tryon-hair" src={cutout.src} alt={`${color} ${product.title} wig preview`} draggable={false} onLoad={(event) => { const image = event.currentTarget; if (cutout && image.naturalWidth) setCutout({ ...cutout, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight }) }} style={overlayStyle} />}
            {processing && <span className="tryon-processing"><LoaderCircle className="spin" size={15} />Fitting hair…</span>}
            <span className="tryon-stage-label">Preview only</span>
          </div>
          <button type="button" className="button button-primary tryon-add-button" onClick={onAddToBag}><span>Add to bag</span><b>{formatNaira(price)}</b></button>
          <div className="tryon-upload-actions">
            <label className="button button-dark"><Upload size={16} /> Upload a photo<input hidden type="file" accept="image/*" onChange={(event) => readPhoto(event.target.files?.[0])} /></label>
            <label className="button button-quiet"><Camera size={16} /> Take a photo<input hidden type="file" accept="image/*" capture="user" onChange={(event) => readPhoto(event.target.files?.[0])} /></label>
          </div>
        </div>
        <aside className="tryon-controls">
          <span className="eyebrow">Your selected look</span><h3>{product.title}</h3>
          <p className="tryon-detail">{length}" length <span>·</span> {color}</p>
          <p className="tryon-modal-price">{formatNaira(price)}</p>
          <div className="tryon-adjustments">
            <label className="control-label">Zoom / Size <span>{zoom}%</span><input type="range" min="65" max="145" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
            <label className="control-label">Vertical position <span>{vertical > 0 ? '+' : ''}{vertical}%</span><input type="range" min="-25" max="25" value={vertical} onChange={(event) => setVertical(Number(event.target.value))} /></label>
            <label className="control-label">Horizontal position <span>{horizontal > 0 ? '+' : ''}{horizontal}%</span><input type="range" min="-25" max="25" value={horizontal} onChange={(event) => setHorizontal(Number(event.target.value))} /></label>
            <label className="control-label">Tilt <span>{tilt > 0 ? '+' : ''}{tilt}°</span><input type="range" min="-20" max="20" value={tilt} onChange={(event) => setTilt(Number(event.target.value))} /></label>
          </div>
          <button className="reset-button" onClick={resetAutoFit} disabled={!photo || processing}><RotateCcw size={14} /> Reset Auto-Fit</button>
          <p className="tryon-status" aria-live="polite">{status}{!cutout && photo ? ' · Wig cutout is preparing; your photo stays visible.' : ''}</p>
          <div className="tryon-note">Approximate preview only. Hair segmentation and face alignment run in your browser; your photo is not uploaded. For the cleanest wig edge, use a transparent cutout photo.</div>
          {photo && <button className="text-button" onClick={() => { photoGenerationRef.current++; visionReadyRef.current = false; setProcessing(false); setPhoto(''); setFit(null); setStatus('Upload a clear, front-facing photo to auto-fit the wig.') }}>Remove my photo</button>}
        </aside>
      </div>
    </section>
  </div>, document.body)
}

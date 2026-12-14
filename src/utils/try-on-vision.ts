export type AutoFit = { centerX: number; hairlineY: number; width: number; angle: number }
export type WigCutout = { src: string; owned: boolean; anchorX: number; anchorY: number; naturalWidth?: number; naturalHeight?: number }

type VisionResult = { id: number; fit?: AutoFit; result?: { transparent: true } | { transparent: false; blob: Blob; anchorX: number; anchorY: number }; error?: string }
type VisionRequest = { task: 'fit'; bitmap: ImageBitmap; width: number; height: number; stageWidth: number; stageHeight: number } | { task: 'cutout'; bitmap: ImageBitmap; width: number; height: number }
type Pending = { resolve: (result: VisionResult) => void; reject: (error: Error) => void; timer: number }

let worker: Worker | undefined
let nextId = 0
const pending = new Map<number, Pending>()

function rejectPending(error: Error) {
  worker?.terminate()
  worker = undefined
  for (const [id, request] of pending) {
    window.clearTimeout(request.timer)
    request.reject(error)
    pending.delete(id)
  }
}

function visionWorker() {
  if (worker) return worker
  if (typeof Worker === 'undefined') throw new Error('This browser does not support background image fitting.')
  worker = new Worker(new URL('../workers/try-on-vision.worker.ts', import.meta.url), { type: 'module', name: 'qlh-try-on-vision' })
  worker.onmessage = ({ data }: MessageEvent<VisionResult>) => {
    const request = pending.get(data.id)
    if (!request) return
    window.clearTimeout(request.timer)
    pending.delete(data.id)
    if (data.error) request.reject(new Error(data.error))
    else request.resolve(data)
  }
  worker.onerror = () => rejectPending(new Error('Image fitting was interrupted. Your photo is still available for manual adjustment.'))
  return worker
}

function requestVision(request: VisionRequest, timeoutMs: number) {
  const id = ++nextId
  const currentWorker = visionWorker()
  return new Promise<VisionResult>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      rejectPending(new Error('Fitting is taking too long on this device. Your photo is shown; use the sliders to adjust the wig.'))
    }, timeoutMs)
    pending.set(id, { resolve, reject, timer })
    try { currentWorker.postMessage({ ...request, id }, [request.bitmap]) }
    catch (error) {
      window.clearTimeout(timer)
      pending.delete(id)
      request.bitmap.close()
      reject(error instanceof Error ? error : new Error('Could not start image fitting.'))
    }
  })
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load this wig photo for try-on.'))
    image.src = src
  })
}

export async function downscaleTryOnPhoto(file: File): Promise<Blob> {
  if (typeof createImageBitmap === 'function') {
    const original = await createImageBitmap(file)
    try {
      const scale = Math.min(1, 1024 / Math.max(original.width, original.height))
      if (scale === 1) return file
      const width = Math.max(1, Math.round(original.width * scale))
      const height = Math.max(1, Math.round(original.height * scale))
      const resized = await createImageBitmap(original, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
      try {
        const canvas = document.createElement('canvas')
        canvas.width = width; canvas.height = height
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Could not resize this photo on your device.')
        context.drawImage(resized, 0, 0, width, height)
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
        if (!blob) throw new Error('Could not resize this photo on your device.')
        return blob
      } finally { resized.close() }
    } finally { original.close() }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await loadImage(objectUrl)
    const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight))
    if (scale === 1) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not resize this photo on your device.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!blob) throw new Error('Could not resize this photo on your device.')
    return blob
  } finally { URL.revokeObjectURL(objectUrl) }
}

export async function prepareWigCutout(src: string, isPreparedCutout = false): Promise<WigCutout> {
  const image = await loadImage(src)
  if (isPreparedCutout) return { src, owned: false, anchorX: 0.5, anchorY: 0.2, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight }
  const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const bitmap = await createImageBitmap(image, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
  const { result } = await requestVision({ task: 'cutout', bitmap, width, height }, 20000)
  if (!result) throw new Error('The wig cutout could not be prepared. Upload a transparent Try-On Cutout Photo in /admin.')
  if (result.transparent) return { src, owned: false, anchorX: 0.5, anchorY: 0.2, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight }
  const cutoutUrl = URL.createObjectURL(result.blob)
  const cutoutImage = await loadImage(cutoutUrl)
  return { src: cutoutUrl, owned: true, anchorX: result.anchorX, anchorY: result.anchorY, naturalWidth: cutoutImage.naturalWidth, naturalHeight: cutoutImage.naturalHeight }
}

export async function detectTryOnFit(photo: HTMLImageElement, stage: HTMLElement): Promise<AutoFit> {
  const bitmap = await createImageBitmap(photo)
  const rect = stage.getBoundingClientRect()
  const { fit } = await requestVision({ task: 'fit', bitmap, width: photo.naturalWidth, height: photo.naturalHeight, stageWidth: rect.width, stageHeight: rect.height }, 15000)
  if (!fit) throw new Error('Could not fit the wig to this photo. Your photo is shown; use the sliders to adjust it.')
  return fit
}

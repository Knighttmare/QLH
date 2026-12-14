import type { FaceLandmarker, ImageSegmenter, WasmFileset } from '@mediapipe/tasks-vision'

export type AutoFit = { centerX: number; hairlineY: number; width: number; angle: number }
export type WigCutout = { src: string; owned: boolean; anchorX: number; anchorY: number; naturalWidth?: number; naturalHeight?: number }

const wasmRoot = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm'
const faceModel = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
const hairModel = 'https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass/resolve/main/selfie_multiclass_256x256.tflite'

let filesetPromise: Promise<{ vision: typeof import('@mediapipe/tasks-vision'); fileset: WasmFileset }> | undefined
let facePromise: Promise<FaceLandmarker> | undefined
let segmenterPromise: Promise<ImageSegmenter> | undefined

function withTimeout<T>(task: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), timeoutMs)
    task.then((value) => { window.clearTimeout(timer); resolve(value) }, (error: unknown) => {
      window.clearTimeout(timer)
      reject(error instanceof Error ? error : new Error(message))
    })
  })
}

async function loadVisionFiles() {
  filesetPromise ??= (async () => {
    const vision = await import('@mediapipe/tasks-vision')
    const fileset = await vision.FilesetResolver.forVisionTasks(wasmRoot)
    return { vision, fileset }
  })()
  try { return await withTimeout(filesetPromise, 12000, 'Vision models are taking longer than expected.') }
  catch (error) { filesetPromise = undefined; throw error }
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load the wig preview.'))
    image.src = src
  })
}

function encodePng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not prepare the transparent wig preview.')), 'image/png'))
}

function cutoutCanvas(image: HTMLImageElement, width: number, height: number, mask?: Uint8Array, maskWidth?: number, maskHeight?: number) {
  const sourceCanvas = document.createElement('canvas')
  sourceCanvas.width = width; sourceCanvas.height = height
  const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true })
  if (!sourceContext) throw new Error('This browser could not prepare the wig preview.')
  sourceContext.drawImage(image, 0, 0, width, height)
  const original = sourceContext.getImageData(0, 0, width, height)
  const pixels = original.data
  let skinMinX = width, skinMinY = height, skinMaxX = 0, skinMaxY = 0, skinPixels = 0
  if (!mask) {
    for (let y = Math.floor(height * 0.05); y < height * 0.62; y += 2) for (let x = Math.floor(width * 0.18); x < width * 0.82; x += 2) {
      const index = (y * width + x) * 4
      const r = pixels[index], g = pixels[index + 1], b = pixels[index + 2]
      const skin = r > 96 && r < 180 && r - g > 18 && g - b > 12 && r - b < 145 && g > b * 1.08
      if (skin) { skinMinX = Math.min(skinMinX, x); skinMaxX = Math.max(skinMaxX, x); skinMinY = Math.min(skinMinY, y); skinMaxY = Math.max(skinMaxY, y); skinPixels++ }
    }
  } else if (maskWidth && maskHeight) {
    for (let y = 0; y < maskHeight; y++) for (let x = 0; x < maskWidth; x++) if (mask[y * maskWidth + x] === 3) {
      skinMinX = Math.min(skinMinX, Math.floor(x / maskWidth * width)); skinMaxX = Math.max(skinMaxX, Math.ceil(x / maskWidth * width))
      skinMinY = Math.min(skinMinY, Math.floor(y / maskHeight * height)); skinMaxY = Math.max(skinMaxY, Math.ceil(y / maskHeight * height)); skinPixels++
    }
  }
  const hasFace = skinPixels > 20 && skinMaxX > skinMinX && skinMaxY > skinMinY
  const holeX = hasFace ? (skinMinX + skinMaxX) / 2 : width * 0.5
  const faceTop = hasFace ? skinMinY : height * 0.15
  const faceHeight = hasFace ? skinMaxY - skinMinY : height * 0.25
  const holeY = faceTop + faceHeight * 0.55
  const radiusX = hasFace ? Math.max(1, (skinMaxX - skinMinX) * 0.58) : width * 0.17
  const radiusY = Math.max(1, faceHeight * 0.78)
  let minX = width, minY = height, maxX = 0, maxY = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const index = (y * width + x) * 4
    const r = pixels[index], g = pixels[index + 1], b = pixels[index + 2]
    const outsideBg = r > 182 && g > 145 && b > 112 && r > g * 1.04
    const mannequinSkin = r > 96 && r - g > 18 && g - b > 12 && r - b < 145 && g > b * 1.08
    const mx = mask && maskWidth ? Math.min(maskWidth - 1, Math.floor(x / width * maskWidth)) : 0
    const my = mask && maskHeight ? Math.min(maskHeight - 1, Math.floor(y / height * maskHeight)) : 0
    const hair = !mask || !maskWidth || mask[my * maskWidth + mx] === 1
    if (outsideBg || mannequinSkin || !hair) { pixels[index + 3] = 0; continue }
    const dx = (x - holeX) / radiusX
    const dy = (y - holeY) / radiusY
    const distance = dx * dx + dy * dy
    if (distance <= 0.92) pixels[index + 3] = 0
    else if (distance < 1.08) pixels[index + 3] = Math.round(pixels[index + 3] * ((distance - 0.92) / 0.16))
    if (pixels[index + 3] > 0) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y) }
  }
  if (maxX <= minX || maxY <= minY) throw new Error('A transparent wig cutout could not be made.')
  const cropWidth = maxX - minX + 1
  const cropHeight = maxY - minY + 1
  const cropped = document.createElement('canvas')
  cropped.width = cropWidth; cropped.height = cropHeight
  const croppedContext = cropped.getContext('2d')
  if (!croppedContext) throw new Error('A transparent wig cutout could not be made.')
  croppedContext.putImageData(original, -minX, -minY)
  return { canvas: cropped, anchorX: Math.max(0, Math.min(1, (holeX - minX) / cropWidth)), anchorY: Math.max(0, Math.min(1, (faceTop - minY) / cropHeight)) }
}

async function fallbackCutout(image: HTMLImageElement): Promise<WigCutout> {
  const scale = Math.min(1, 720 / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const cutout = cutoutCanvas(image, width, height)
  const blob = await encodePng(cutout.canvas)
  const src = URL.createObjectURL(blob)
  const preview = await loadImage(src)
  return { src, owned: true, anchorX: cutout.anchorX, anchorY: cutout.anchorY, naturalWidth: preview.naturalWidth, naturalHeight: preview.naturalHeight }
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
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not resize this photo on your device.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!blob) throw new Error('Could not resize this photo on your device.')
    return blob
  } finally { URL.revokeObjectURL(objectUrl) }
}

export async function prepareWigCutout(src: string, isPreparedCutout = false, onFallback?: (cutout: WigCutout) => void): Promise<WigCutout> {
  const image = await loadImage(src)
  if (isPreparedCutout) return { src, owned: false, anchorX: 0.5, anchorY: 0.2, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight }
  const fallback = await fallbackCutout(image)
  onFallback?.(fallback)
  try {
    const scale = Math.min(1, 720 / Math.max(image.naturalWidth, image.naturalHeight))
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return fallback
    context.drawImage(image, 0, 0, width, height)
    const tasks = await loadVisionFiles()
    const segmenter = await getHairSegmenter(tasks)
    const result = segmenter.segment(canvas)
    const mask = result.categoryMask
    if (!mask) return fallback
    const extracted = cutoutCanvas(image, width, height, mask.getAsUint8Array(), mask.width, mask.height)
    const blob = await encodePng(extracted.canvas)
    const improvedUrl = URL.createObjectURL(blob)
    const improvedImage = await loadImage(improvedUrl)
    const improved = { src: improvedUrl, owned: true, anchorX: extracted.anchorX, anchorY: extracted.anchorY, naturalWidth: improvedImage.naturalWidth, naturalHeight: improvedImage.naturalHeight }
    onFallback?.(improved)
    URL.revokeObjectURL(fallback.src)
    return improved
  } catch {
    return fallback
  }
}

async function getHairSegmenter(tasks: Awaited<ReturnType<typeof loadVisionFiles>>) {
  segmenterPromise ??= tasks.vision.ImageSegmenter.createFromOptions(tasks.fileset, {
    baseOptions: { modelAssetPath: hairModel, delegate: 'GPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false,
  }).catch(() => tasks.vision.ImageSegmenter.createFromOptions(tasks.fileset, {
    baseOptions: { modelAssetPath: hairModel, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false,
  }))
  try { return await withTimeout(segmenterPromise, 15000, 'Hair fitting is unavailable right now.') }
  catch (error) { segmenterPromise = undefined; throw error }
}

export async function detectTryOnFit(photo: HTMLImageElement, stage: HTMLElement): Promise<AutoFit> {
  const tasks = await loadVisionFiles()
  facePromise ??= tasks.vision.FaceLandmarker.createFromOptions(tasks.fileset, {
    baseOptions: { modelAssetPath: faceModel, delegate: 'GPU' }, runningMode: 'IMAGE', numFaces: 1,
  }).catch(() => tasks.vision.FaceLandmarker.createFromOptions(tasks.fileset, {
    baseOptions: { modelAssetPath: faceModel, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1,
  }))
  let landmarker: FaceLandmarker
  try { landmarker = await withTimeout(facePromise, 15000, 'Face fitting is unavailable right now.') }
  catch (error) { facePromise = undefined; throw error }
  let landmarks: ReturnType<FaceLandmarker['detect']>['faceLandmarks'][number] | undefined
  try { landmarks = landmarker.detect(photo).faceLandmarks[0] }
  catch { facePromise = undefined; throw new Error('Face fitting is unavailable right now.') }
  if (!landmarks) throw new Error('No face landmarks found.')
  const rect = stage.getBoundingClientRect()
  const imageScale = Math.min(rect.width / photo.naturalWidth, rect.height / photo.naturalHeight)
  const imageLeft = (rect.width - photo.naturalWidth * imageScale) / 2
  const imageTop = (rect.height - photo.naturalHeight * imageScale) / 2
  const point = (index: number) => ({ x: imageLeft + landmarks[index].x * photo.naturalWidth * imageScale, y: imageTop + landmarks[index].y * photo.naturalHeight * imageScale })
  const leftEye = point(33), rightEye = point(263), forehead = point(10)
  const eyeWidth = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y)
  const targetWidth = Math.max(100, Math.min(rect.width * 1.4, eyeWidth * 2.85))
  return {
    centerX: ((leftEye.x + rightEye.x) / 2 / rect.width) * 100,
    hairlineY: (forehead.y / rect.height) * 100,
    width: (targetWidth / rect.width) * 100,
    angle: Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 180 / Math.PI,
  }
}

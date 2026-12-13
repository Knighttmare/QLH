import type { FaceLandmarker, ImageSegmenter, WasmFileset } from '@mediapipe/tasks-vision'

const wasmRoot = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm'
const faceModel = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
const hairModel = 'https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass/resolve/main/selfie_multiclass_256x256.tflite'

let filesetPromise: Promise<{ vision: typeof import('@mediapipe/tasks-vision'); fileset: WasmFileset }> | undefined
let facePromise: Promise<FaceLandmarker> | undefined
let segmenterPromise: Promise<ImageSegmenter> | undefined

async function loadFileset() {
  filesetPromise ??= (async () => {
    const vision = await import('@mediapipe/tasks-vision')
    const fileset = await vision.FilesetResolver.forVisionTasks(wasmRoot)
    return { vision, fileset }
  })()
  return filesetPromise
}

async function faceLandmarker() {
  facePromise ??= (async () => {
    const { vision, fileset } = await loadFileset()
    return vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: faceModel, delegate: 'GPU' }, runningMode: 'IMAGE', numFaces: 1,
    }).catch(() => vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: faceModel, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1,
    }))
  })()
  return facePromise
}

async function hairSegmenter() {
  segmenterPromise ??= (async () => {
    const { vision, fileset } = await loadFileset()
    return vision.ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: hairModel, delegate: 'GPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false,
    }).catch(() => vision.ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: hairModel, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false,
    }))
  })()
  return segmenterPromise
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

export type WigCutout = { src: string; owned: boolean; anchorX: number; anchorY: number; naturalWidth?: number; naturalHeight?: number; warning?: string }

export async function prepareWigCutout(src: string, isPreparedCutout = false): Promise<WigCutout> {
  const image = await loadImage(src)
  if (isPreparedCutout) return { src, owned: false, anchorX: 0.5, anchorY: 0.2 }

  const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const sourceCanvas = document.createElement('canvas')
  sourceCanvas.width = width
  sourceCanvas.height = height
  const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true })
  if (!sourceContext) throw new Error('This browser could not prepare the wig photo.')
  sourceContext.drawImage(image, 0, 0, width, height)
  const source = sourceContext.getImageData(0, 0, width, height)
  let hasAlpha = false
  for (let i = 3; i < source.data.length; i += 4) {
    if (source.data[i] < 250) { hasAlpha = true; break }
  }
  if (hasAlpha) return { src, owned: false, anchorX: 0.5, anchorY: 0.2 }

  try {
    const segmenter = await hairSegmenter()
    const result = segmenter.segment(sourceCanvas)
    const mask = result.categoryMask
    if (!mask) throw new Error('Hair mask was unavailable.')
    const labels = mask.getAsUint8Array()
    const maskWidth = mask.width
    const maskHeight = mask.height
    const output = document.createElement('canvas')
    output.width = width
    output.height = height
    const context = output.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Could not create the transparent wig image.')
    const pixels = source.data
    let minX = width, minY = height, maxX = 0, maxY = 0
    let faceMinX = maskWidth, faceMinY = maskHeight, faceMaxX = 0, faceMaxY = 0, faceCount = 0
    for (let y = 0; y < maskHeight; y++) for (let x = 0; x < maskWidth; x++) {
      if (labels[y * maskWidth + x] === 3) {
        faceMinX = Math.min(faceMinX, x); faceMaxX = Math.max(faceMaxX, x)
        faceMinY = Math.min(faceMinY, y); faceMaxY = Math.max(faceMaxY, y); faceCount++
      }
    }
    const hasFaceRegion = faceCount > 20 && faceMaxX > faceMinX && faceMaxY > faceMinY
    const holeX = hasFaceRegion ? ((faceMinX + faceMaxX) / 2 / maskWidth) * width : width * 0.5
    const faceTop = hasFaceRegion ? (faceMinY / maskHeight) * height : height * 0.15
    const faceHeight = hasFaceRegion ? ((faceMaxY - faceMinY) / maskHeight) * height : height * 0.26
    const holeY = faceTop + faceHeight * 0.56
    const radiusX = hasFaceRegion ? ((faceMaxX - faceMinX) / maskWidth) * width * 0.57 : width * 0.17
    const radiusY = Math.max(faceHeight * 0.82, height * 0.1)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const maskX = Math.min(maskWidth - 1, Math.floor((x / width) * maskWidth))
      const maskY = Math.min(maskHeight - 1, Math.floor((y / height) * maskHeight))
      const index = (y * width + x) * 4
      const label = labels[maskY * maskWidth + maskX]
      if (label !== 1) { pixels[index + 3] = 0; continue }
      const dx = (x - holeX) / Math.max(radiusX, 1)
      const dy = (y - holeY) / Math.max(radiusY, 1)
      const distance = dx * dx + dy * dy
      if (distance <= 0.92) pixels[index + 3] = 0
      else if (distance < 1.08) pixels[index + 3] = Math.round(pixels[index + 3] * ((distance - 0.92) / 0.16))
      if (pixels[index + 3] > 0) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y) }
    }
    if (maxX <= minX || maxY <= minY) throw new Error('No clear wig area was detected.')
    context.putImageData(source, 0, 0)
    const cropWidth = maxX - minX + 1
    const cropHeight = maxY - minY + 1
    const cropped = document.createElement('canvas')
    cropped.width = cropWidth
    cropped.height = cropHeight
    const croppedContext = cropped.getContext('2d')
    if (!croppedContext) throw new Error('Could not crop the wig preview.')
    croppedContext.putImageData(context.getImageData(minX, minY, cropWidth, cropHeight), 0, 0)
    const blob = await new Promise<Blob>((resolve, reject) => cropped.toBlob((value) => value ? resolve(value) : reject(new Error('Could not encode the transparent wig cutout.')), 'image/png'))
    return { src: URL.createObjectURL(blob), owned: true, anchorX: Math.max(0, Math.min(1, (holeX - minX) / cropWidth)), anchorY: Math.max(0, Math.min(1, (faceTop - minY) / cropHeight)) }
  } catch (error) {
    return { src, owned: false, anchorX: 0.5, anchorY: 0.2, warning: error instanceof Error ? error.message : 'Automatic wig cutout was unavailable.' }
  }
}

export type AutoFit = { centerX: number; hairlineY: number; width: number; angle: number }

export async function detectTryOnFit(photo: HTMLImageElement, stage: HTMLElement): Promise<AutoFit> {
  const face = await faceLandmarker()
  const landmarks = face.detect(photo).faceLandmarks[0]
  if (!landmarks) throw new Error('No face found. Try a clear, front-facing photo with your full forehead visible.')
  const stageRect = stage.getBoundingClientRect()
  const imageScale = Math.min(stageRect.width / photo.naturalWidth, stageRect.height / photo.naturalHeight)
  const imageLeft = (stageRect.width - photo.naturalWidth * imageScale) / 2
  const imageTop = (stageRect.height - photo.naturalHeight * imageScale) / 2
  const point = (index: number) => ({ x: imageLeft + landmarks[index].x * photo.naturalWidth * imageScale, y: imageTop + landmarks[index].y * photo.naturalHeight * imageScale })
  const leftEye = point(33)
  const rightEye = point(263)
  const forehead = point(10)
  const eyeWidth = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y)
  const imageHeight = stageRect.height
  const targetWidth = Math.max(100, Math.min(stageRect.width * 1.4, eyeWidth * 2.85))
  return {
    centerX: ((leftEye.x + rightEye.x) / 2 / stageRect.width) * 100,
    hairlineY: (forehead.y / imageHeight) * 100,
    width: (targetWidth / stageRect.width) * 100,
    angle: Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 180 / Math.PI,
  }
}

import type { FaceLandmarker, ImageSegmenter, WasmFileset } from '@mediapipe/tasks-vision'

const wasmRoot = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm'
const faceModel = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
const hairModel = 'https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass/resolve/main/selfie_multiclass_256x256.tflite'

type Request = { id: number; task: 'fit'; bitmap: ImageBitmap; width: number; height: number; stageWidth: number; stageHeight: number } | { id: number; task: 'cutout'; bitmap: ImageBitmap; width: number; height: number }
type WorkerScope = { postMessage: (message: unknown) => void; onmessage: ((event: MessageEvent<Request>) => void) | null }
const scope = self as unknown as WorkerScope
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

async function getFaceLandmarker() {
  facePromise ??= (async () => {
    const { vision, fileset } = await loadFileset()
    return vision.FaceLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: faceModel, delegate: 'GPU' }, runningMode: 'IMAGE', numFaces: 1 })
      .catch(() => vision.FaceLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: faceModel, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1 }))
  })()
  return facePromise
}

async function getHairSegmenter() {
  segmenterPromise ??= (async () => {
    const { vision, fileset } = await loadFileset()
    return vision.ImageSegmenter.createFromOptions(fileset, { baseOptions: { modelAssetPath: hairModel, delegate: 'GPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false })
      .catch(() => vision.ImageSegmenter.createFromOptions(fileset, { baseOptions: { modelAssetPath: hairModel, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false }))
  })()
  return segmenterPromise
}

async function segmentHair(bitmap: ImageBitmap, width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('This browser could not prepare the wig photo.')
  context.drawImage(bitmap, 0, 0, width, height)
  const source = context.getImageData(0, 0, width, height)
  for (let i = 3; i < source.data.length; i += 4) if (source.data[i] < 250) return { transparent: true as const }

  const segmenter = await getHairSegmenter()
  const mask = segmenter.segment(bitmap).categoryMask
  if (!mask) throw new Error('Hair mask was unavailable.')
  const labels = mask.getAsUint8Array()
  const maskWidth = mask.width
  const maskHeight = mask.height
  let minX = width, minY = height, maxX = 0, maxY = 0
  let faceMinX = maskWidth, faceMinY = maskHeight, faceMaxX = 0, faceMaxY = 0, faceCount = 0
  for (let y = 0; y < maskHeight; y++) for (let x = 0; x < maskWidth; x++) {
    if (labels[y * maskWidth + x] === 3) {
      faceMinX = Math.min(faceMinX, x); faceMaxX = Math.max(faceMaxX, x)
      faceMinY = Math.min(faceMinY, y); faceMaxY = Math.max(faceMaxY, y); faceCount++
    }
  }
  const hasFace = faceCount > 20 && faceMaxX > faceMinX && faceMaxY > faceMinY
  const holeX = hasFace ? ((faceMinX + faceMaxX) / 2 / maskWidth) * width : width * 0.5
  const faceTop = hasFace ? (faceMinY / maskHeight) * height : height * 0.15
  const faceHeight = hasFace ? ((faceMaxY - faceMinY) / maskHeight) * height : height * 0.26
  const holeY = faceTop + faceHeight * 0.56
  const radiusX = hasFace ? ((faceMaxX - faceMinX) / maskWidth) * width * 0.57 : width * 0.17
  const radiusY = Math.max(faceHeight * 0.82, height * 0.1)

  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const mx = Math.min(maskWidth - 1, Math.floor((x / width) * maskWidth))
    const my = Math.min(maskHeight - 1, Math.floor((y / height) * maskHeight))
    const index = (y * width + x) * 4
    if (labels[my * maskWidth + mx] !== 1) { source.data[index + 3] = 0; continue }
    const dx = (x - holeX) / Math.max(radiusX, 1)
    const dy = (y - holeY) / Math.max(radiusY, 1)
    const distance = dx * dx + dy * dy
    if (distance <= 0.92) source.data[index + 3] = 0
    else if (distance < 1.08) source.data[index + 3] = Math.round(source.data[index + 3] * ((distance - 0.92) / 0.16))
    if (source.data[index + 3] > 0) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y) }
  }
  if (maxX <= minX || maxY <= minY) throw new Error('No clear wig area was detected.')
  const cropWidth = maxX - minX + 1
  const cropHeight = maxY - minY + 1
  const cropped = new OffscreenCanvas(cropWidth, cropHeight)
  const croppedContext = cropped.getContext('2d')
  if (!croppedContext) throw new Error('Could not crop the wig preview.')
  croppedContext.putImageData(source, -minX, -minY)
  const blob = await cropped.convertToBlob({ type: 'image/png' })
  return {
    transparent: false as const,
    blob,
    anchorX: Math.max(0, Math.min(1, (holeX - minX) / cropWidth)),
    anchorY: Math.max(0, Math.min(1, (faceTop - minY) / cropHeight)),
  }
}

scope.onmessage = async ({ data }) => {
  try {
    if (data.task === 'fit') {
      const landmarker = await getFaceLandmarker()
      const landmarks = landmarker.detect(data.bitmap).faceLandmarks[0]
      if (!landmarks) throw new Error('No face found. Your photo is still shown; adjust the sliders to position the wig.')
      const scale = Math.min(data.stageWidth / data.width, data.stageHeight / data.height)
      const imageLeft = (data.stageWidth - data.width * scale) / 2
      const imageTop = (data.stageHeight - data.height * scale) / 2
      const point = (index: number) => ({ x: imageLeft + landmarks[index].x * data.width * scale, y: imageTop + landmarks[index].y * data.height * scale })
      const leftEye = point(33)
      const rightEye = point(263)
      const forehead = point(10)
      const eyeWidth = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y)
      const targetWidth = Math.max(100, Math.min(data.stageWidth * 1.4, eyeWidth * 2.85))
      scope.postMessage({ id: data.id, fit: {
        centerX: ((leftEye.x + rightEye.x) / 2 / data.stageWidth) * 100,
        hairlineY: (forehead.y / data.stageHeight) * 100,
        width: (targetWidth / data.stageWidth) * 100,
        angle: Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 180 / Math.PI,
      } })
    } else {
      const result = await segmentHair(data.bitmap, data.width, data.height)
      scope.postMessage({ id: data.id, result })
    }
  } catch (error) {
    scope.postMessage({ id: data.id, error: error instanceof Error ? error.message : 'The try-on vision task could not complete.' })
  } finally {
    data.bitmap.close()
  }
}

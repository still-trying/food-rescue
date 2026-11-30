export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB
const MAX_DIMENSION_PX = 1280
const OUTPUT_QUALITY = 0.82

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp'

const ALLOWED_IMAGE_TYPES: readonly AllowedImageMime[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

const MIME_TO_EXT: Record<AllowedImageMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export function isAllowedImageMime(mime: string): mime is AllowedImageMime {
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(mime)
}

/**
 * Inspect file magic bytes to verify the image is genuinely JPEG, PNG, or WebP
 * rather than trusting the spoofable File.type or filename extension.
 */
export async function detectImageMimeFromBytes(
  file: Blob
): Promise<AllowedImageMime | null> {
  const buffer = await file.slice(0, 12).arrayBuffer()
  const bytes = new Uint8Array(buffer)

  if (bytes.length < 4) {
    return null
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png'
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }

  return null
}

export type PreparedPhoto = {
  blob: Blob
  contentType: AllowedImageMime
  extension: string
}

export type PhotoQualityReport = {
  isAcceptable: boolean
  issues: string[]
  meanLuminance: number
  edgeSharpness: number
}

const MIN_RECOMMENDED_DIM_PX = 240
const QUALITY_SAMPLE_DIM = 64

/**
 * Pure pixel-level photo quality check (luminance exposure, resolution,
 * and edge gradient sharpness) so callers can warn about dark or blurry photos.
 */
export function analyzeImageSample(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  naturalWidth: number,
  naturalHeight: number
): PhotoQualityReport {
  const issues: string[] = []
  if (naturalWidth < MIN_RECOMMENDED_DIM_PX || naturalHeight < MIN_RECOMMENDED_DIM_PX) {
    issues.push('Low resolution photo — a clearer close-up helps rescuers.')
  }

  const pixelCount = width * height
  if (pixelCount <= 0 || rgba.length < pixelCount * 4) {
    return {
      isAcceptable: issues.length === 0,
      issues,
      meanLuminance: 0,
      edgeSharpness: 0,
    }
  }

  const luma = new Float32Array(pixelCount)
  let lumaSum = 0
  for (let i = 0; i < pixelCount; i++) {
    const offset = i * 4
    const r = rgba[offset] ?? 0
    const g = rgba[offset + 1] ?? 0
    const b = rgba[offset + 2] ?? 0
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    luma[i] = y
    lumaSum += y
  }

  const meanLuminance = lumaSum / pixelCount

  let gradSum = 0
  let gradSamples = 0
  if (width >= 2 && height >= 2) {
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const idx = y * width + x
        const cur = luma[idx] ?? 0
        const dx = Math.abs(cur - (luma[idx + 1] ?? cur))
        const dy = Math.abs(cur - (luma[idx + width] ?? cur))
        gradSum += dx + dy
        gradSamples += 2
      }
    }
  }

  const edgeSharpness = gradSamples > 0 ? gradSum / gradSamples : 0

  if (meanLuminance < 28) {
    issues.push('Photo looks very dark — brighter lighting helps.')
  } else if (meanLuminance > 242) {
    issues.push('Photo looks overexposed — try reducing glare.')
  }

  if (width >= 8 && height >= 8 && edgeSharpness < 4.5) {
    issues.push('Photo looks blurry or lacks food detail.')
  }

  return {
    isAcceptable: issues.length === 0,
    issues,
    meanLuminance: Number(meanLuminance.toFixed(1)),
    edgeSharpness: Number(edgeSharpness.toFixed(2)),
  }
}

export async function assessPhotoQuality(
  file: Blob
): Promise<PhotoQualityReport> {
  const image = await loadImageElement(file)
  const sampleW = Math.min(QUALITY_SAMPLE_DIM, Math.max(1, image.naturalWidth))
  const sampleH = Math.min(QUALITY_SAMPLE_DIM, Math.max(1, image.naturalHeight))

  const canvas = document.createElement('canvas')
  canvas.width = sampleW
  canvas.height = sampleH
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return {
      isAcceptable: true,
      issues: [],
      meanLuminance: 128,
      edgeSharpness: 10,
    }
  }

  ctx.drawImage(image, 0, 0, sampleW, sampleH)
  const imageData = ctx.getImageData(0, 0, sampleW, sampleH)
  return analyzeImageSample(
    imageData.data,
    sampleW,
    sampleH,
    image.naturalWidth,
    image.naturalHeight
  )
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: AllowedImageMime,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality)
  })
}

function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Failed to decode image.'))
    }
    img.src = url
  })
}

/**
 * Validate magic bytes, strip EXIF metadata (including GPS coordinates) by
 * re-encoding onto an offscreen canvas, and downscale oversized images.
 */
export async function prepareFoodPhotoForUpload(
  file: File
): Promise<PreparedPhoto> {
  const detectedMime = await detectImageMimeFromBytes(file)
  if (!detectedMime) {
    throw new Error('Please select a valid JPG, PNG, or WebP image.')
  }

  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    throw new Error('Image size must be 5 MB or smaller.')
  }

  const image = await loadImageElement(file)
  const scale = Math.min(
    1,
    MAX_DIMENSION_PX / Math.max(image.naturalWidth || 1, image.naturalHeight || 1)
  )
  const targetWidth = Math.max(1, Math.round(image.naturalWidth * scale))
  const targetHeight = Math.max(1, Math.round(image.naturalHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Unable to process the selected image in this browser.')
  }

  ctx.drawImage(image, 0, 0, targetWidth, targetHeight)

  // Prefer WebP for smaller uploads; fall back to JPEG if WebP encoding is unsupported.
  let outputMime: AllowedImageMime = 'image/webp'
  let outputBlob = await canvasToBlob(canvas, outputMime, OUTPUT_QUALITY)

  if (!outputBlob || outputBlob.type !== 'image/webp') {
    outputMime = 'image/jpeg'
    outputBlob = await canvasToBlob(canvas, outputMime, OUTPUT_QUALITY)
  }

  if (!outputBlob) {
    throw new Error('Unable to compress the selected image.')
  }

  return {
    blob: outputBlob,
    contentType: outputMime,
    extension: MIME_TO_EXT[outputMime],
  }
}


/**
 * Client-side image preparation for photo upload.
 *
 * Browser storage is a hard constraint: localStorage typically caps out near
 * 5 MB for the whole origin, and a single modern phone photo is 3-5 MB as
 * encoded. Storing one would fill the budget instantly and, once full, *every*
 * subsequent save would silently fail.
 *
 * So the image is decoded, downscaled to ID-card proportions and re-encoded as
 * a compact JPEG before it is stored. A 4 MB upload lands at roughly 40-90 KB,
 * which leaves room for a full set of student photos.
 */

/** Fits inside the 3:4 frame the ID card already reserves for a photo. */
const MAX_WIDTH = 480
const MAX_HEIGHT = 640
const QUALITY = 0.82

const MAX_INPUT_BYTES = 25 * 1024 * 1024

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('That file could not be read as an image.'))
    }
    img.src = url
  })
}

/**
 * Reads an image file and returns { dataUrl, width, height, bytes }.
 * Rejects anything that is not a usable image, with a message worth showing.
 */
export async function prepareImageFile(file) {
  if (!file) throw new Error('No file selected.')

  if (!/^image\//.test(file.type)) {
    throw new Error('Please choose an image file (JPEG, PNG or WebP).')
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('That image is larger than 25 MB. Please choose a smaller one.')
  }

  const img = await loadImage(file)

  // Never upscale: a small source keeps its size and stays crisp.
  const scale = Math.min(1, MAX_WIDTH / img.naturalWidth, MAX_HEIGHT / img.naturalHeight)
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot process the image.')

  // JPEG has no alpha, so fill white first to avoid black transparent edges.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, width, height)

  const dataUrl = canvas.toDataURL('image/jpeg', QUALITY)

  return {
    dataUrl,
    width,
    height,
    bytes: Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75),
  }
}

export const IMAGE_LIMITS = {
  maxWidth: MAX_WIDTH,
  maxHeight: MAX_HEIGHT,
  approxBudgetBytes: 120 * 1024,
}
// Turns a photo the user picks in Account Settings into a small square JPEG data URL, small
// enough to keep in this browser's localStorage (see Dashboard.jsx). Pure browser helper
// (canvas); nothing is uploaded or written to Firestore.
// Exports prepareProfilePhoto.
const PHOTO_SIZE = 256
const MAX_FILE_BYTES = 10 * 1024 * 1024
const JPEG_QUALITY = 0.85

const jpegSignature = [0xff, 0xd8, 0xff]
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const riffSignature = [0x52, 0x49, 0x46, 0x46]
const webpSignature = [0x57, 0x45, 0x42, 0x50]

/** True when `bytes` contains `signature` starting at `start` (checks a file's magic number). */
function matchesSignature(bytes, signature, start = 0) {
  return signature.every((value, index) => bytes[start + index] === value)
}

/**
 * Checks the file is a real JPG, PNG or WebP of at most 10 MB, crops it to a centred square,
 * and scales it to 256 x 256 on a white background.
 * @param {File} file  The file from an <input type="file">.
 * @returns {Promise<string>} A 'data:image/jpeg;base64,...' URL.
 * @throws {Error} With a message fit to show the user when the file is unusable.
 */
export async function prepareProfilePhoto(file) {
  if (!file?.size) throw new Error('Choose a photo that contains an image.')
  if (file.size > MAX_FILE_BYTES) throw new Error('Choose a photo 10 MB or smaller.')

  let bytes
  try {
    bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  } catch {
    throw new Error('Could not read this photo. Choose another file.')
  }

  const isWebp = matchesSignature(bytes, riffSignature) && matchesSignature(bytes, webpSignature, 8)
  if (!matchesSignature(bytes, jpegSignature) && !matchesSignature(bytes, pngSignature) && !isWebp) {
    throw new Error('Choose a JPG, PNG, or WebP photo.')
  }

  let image
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('Could not open this photo. Choose another image.')
  }

  try {
    const canvas = document.createElement('canvas')
    canvas.width = PHOTO_SIZE
    canvas.height = PHOTO_SIZE
    const context = canvas.getContext('2d')
    const size = Math.min(image.width, image.height)
    if (!context || !size) throw new Error('Could not prepare this photo. Choose another image.')

    const left = (image.width - size) / 2
    const top = (image.height - size) / 2
    context.fillStyle = '#fff'
    context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE)
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, left, top, size, size, 0, 0, PHOTO_SIZE, PHOTO_SIZE)
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  } finally {
    image.close()
  }
}

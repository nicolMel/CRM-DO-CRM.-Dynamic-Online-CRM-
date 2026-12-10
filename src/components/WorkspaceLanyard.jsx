// Draws the front and back of the workspace ID card on a canvas (logo, photo or initials,
// name, role) and hands the images to the 3D Lanyard. UI component, loaded lazily by
// WorkspaceId.jsx. Exports the WorkspaceLanyard component.
import { useEffect, useState } from 'react'
import Lanyard from './Lanyard.jsx'

const WIDTH = 900
const HEIGHT = 640
const PAPER = '#fbfbf8'
const FOREST = '#1f3d1b'
const STRAP = '#dee9da'
const INK = '#121412'
const MUTED = '#55635a'
const FONT = 'Barlow, "Segoe UI", sans-serif'

/** Loads an image URL; resolves to the image, or null if there is no source or it fails. */
function loadImage(source) {
  if (!source) return Promise.resolve(null)
  return new Promise(resolve => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = source
  })
}

/**
 * Paints the card's two faces on a 900 x 640 canvas.
 * @returns {{ front: string, back: string } | null}  PNG data URLs, or null without a 2D context.
 */
function makeFaces(mark, portrait, { name, initials, roleLabel }) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  if (!context) return null

  context.fillStyle = PAPER
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = FOREST
  context.fillRect(0, HEIGHT - 30, WIDTH, 30)
  context.textBaseline = 'middle'

  if (mark) context.drawImage(mark, 53, 82, 112, 112)
  context.font = `700 62px ${FONT}`
  context.fillStyle = FOREST
  context.fillText('EACOMM CRM', mark ? 185 : 66, 139)
  context.fillStyle = '#dbe5d7'
  context.fillRect(64, 219, WIDTH - 128, 4)

  context.fillStyle = '#ebf2e8'
  context.beginPath()
  context.roundRect(64, 280, 156, 156, 19)
  context.fill()
  if (portrait) {
    context.save()
    context.clip()
    context.drawImage(portrait, 64, 280, 156, 156)
    context.restore()
  } else {
    context.font = `700 72px ${FONT}`
    context.fillStyle = FOREST
    context.textAlign = 'center'
    context.fillText(initials, 142, 360)
    context.textAlign = 'left'
  }

  context.font = `700 85px ${FONT}`
  context.fillStyle = INK
  context.fillText(name, 254, 329, WIDTH - 318)
  context.font = `500 62px ${FONT}`
  context.fillStyle = MUTED
  context.fillText(roleLabel, 254, 415, WIDTH - 318)
  const front = canvas.toDataURL()

  context.fillStyle = FOREST
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = PAPER
  context.beginPath()
  context.roundRect(315, 132, 270, 260, 22)
  context.fill()
  if (mark) context.drawImage(mark, 344, 156, 212, 212)
  context.textAlign = 'center'
  context.font = `700 69px ${FONT}`
  context.fillText('EACOMM CRM', WIDTH / 2, 475)
  return { front, back: canvas.toDataURL() }
}

/**
 * The 3D lanyard wearing this person's ID card.
 * @param {object} props
 * @param {string} props.name
 * @param {string} props.initials  Shown when there is no photo.
 * @param {string} props.roleLabel
 * @param {string} [props.photo]   Profile photo data URL.
 * @param {(ready: boolean) => void} props.onReady  true once the scene is drawn, false if it failed.
 */
export default function WorkspaceLanyard({ name, initials, roleLabel, photo, onReady }) {
  const [faces, setFaces] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([loadImage(`${import.meta.env.BASE_URL}eacomm-mark.png`), loadImage(photo)])
      .then(([mark, portrait]) => {
        if (active) setFaces(makeFaces(mark, portrait, { name, initials, roleLabel }))
      })
      .catch(() => {
        if (active) onReady(false)
      })
    return () => { active = false }
  }, [name, initials, roleLabel, photo, onReady])

  if (!faces) return null

  return (
    <Lanyard
      frontImage={faces.front}
      backImage={faces.back}
      cardColor={PAPER}
      strapColor={STRAP}
      orientation="landscape"
      finish="matte"
      metal="graphite"
      size={0.67}
      strapLength={0.34}
      damping={0.68}
      breeze={0}
      intro={false}
      onReady={onReady}
    />
  )
}

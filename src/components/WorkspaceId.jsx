// The "Workspace ID" badge on the Overview (UI component). Shows a flat HTML ID card, and,
// unless the user prefers reduced motion, swaps in the 3D swinging lanyard once it has loaded.
// The 3D scene (three.js) is loaded lazily so it never slows the first page load.
// Exports the WorkspaceId component.
import { lazy, Suspense, useEffect, useState } from 'react'
import styles from './DashboardOverview.module.css'

// Loaded on demand; if the chunk fails to load, nothing is shown and the flat card stays.
const WorkspaceLanyard = lazy(() =>
  import('./WorkspaceLanyard.jsx').catch(() => ({ default: () => null })),
)

/**
 * The signed-in person's ID card.
 * @param {object} props
 * @param {string} props.displayName
 * @param {string} props.roleLabel
 * @param {string} [props.photo]  Profile photo data URL; initials are shown without one.
 */
export default function WorkspaceId({ displayName, roleLabel, photo = '' }) {
  const name = displayName?.trim() || 'Team member'
  const initials = name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
  const [motionAllowed, setMotionAllowed] = useState(false)
  const [sceneReady, setSceneReady] = useState(false)
  const [failedPhoto, setFailedPhoto] = useState('')
  const showScene = motionAllowed && sceneReady

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    function syncMotion() {
      setMotionAllowed(!preference.matches)
      if (preference.matches) setSceneReady(false)
    }
    syncMotion()
    preference.addEventListener('change', syncMotion)
    return () => preference.removeEventListener('change', syncMotion)
  }, [])

  return (
    <aside className={styles.workspaceId} aria-label="Workspace ID">
      <div className={showScene ? styles.idAccessible : styles.idFallback}>
        <div className={styles.idHanger}>
          <span className={styles.idStrap} aria-hidden="true" />
          <div className={styles.idCard}>
            <span className={styles.idSlot} aria-hidden="true" />
            <span className={styles.idCaption}>
              <img src={`${import.meta.env.BASE_URL}eacomm-mark.png`} alt="" width="18" height="18" />
              Workspace ID
            </span>
            <div className={styles.idPerson}>
              <span className={styles.idInitials} aria-hidden="true">
                {photo && photo !== failedPhoto ? (
                  <img key={photo} src={photo} alt="" width="34" height="34" onError={() => setFailedPhoto(photo)} />
                ) : initials}
              </span>
              <div className={styles.idDetails}>
                <strong>{name}</strong>
                <span>{roleLabel}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      {motionAllowed && (
        <Suspense fallback={null}>
          <div className={styles.idScene} data-ready={showScene} aria-hidden="true">
            <WorkspaceLanyard name={name} initials={initials} roleLabel={roleLabel} photo={photo} onReady={setSceneReady} />
          </div>
        </Suspense>
      )}
    </aside>
  )
}

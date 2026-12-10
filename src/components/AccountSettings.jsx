// Account Settings page (UI component): the signed-in person's profile card, profile photo
// (prepared by lib/profilePhotoImage.js, saved in this browser by the Dashboard), and the
// change-password form (firebase/auth.js changePassword). Exports the AccountSettings component.
import { useId, useRef, useState } from 'react'
import { Eye, EyeOff, ImagePlus } from 'lucide-react'
import { PageHeader } from './ui.jsx'
import { changePassword } from '../firebase/auth'
import { prepareProfilePhoto } from '../lib/profilePhotoImage.js'
import styles from './AccountSettings.module.css'

const passwordErrors = {
  'auth/invalid-credential': { field: 'currentPassword', message: 'The current password is incorrect.' },
  'auth/wrong-password': { field: 'currentPassword', message: 'The current password is incorrect.' },
  'auth/weak-password': { field: 'newPassword', message: 'Choose a stronger password that meets your workspace’s password requirements.' },
  'auth/password-does-not-meet-requirements': { field: 'newPassword', message: 'Choose a stronger password that meets your workspace’s password requirements.' },
  'auth/requires-recent-login': { message: 'Sign out and back in, then try changing your password again.' },
  'auth/too-many-requests': { message: 'Too many attempts. Wait a moment before trying again.' },
  'auth/network-request-failed': { message: 'Check your internet connection and try again.' },
}

const passwordFields = [
  { name: 'currentPassword', label: 'Current password', revealLabel: 'current password', autoComplete: 'current-password' },
  { name: 'newPassword', label: 'New password', revealLabel: 'new password', autoComplete: 'new-password' },
  { name: 'confirmPassword', label: 'Confirm new password', revealLabel: 'password confirmation', autoComplete: 'new-password' },
]

/**
 * Profile details, profile photo, and password change for the signed-in user.
 * @param {object} props
 * @param {string} props.displayName  Name shown on the profile card.
 * @param {string} props.email
 * @param {string} props.roleLabel    "Administrator" or "Sales representative".
 * @param {string} [props.photo]      Current photo as a data URL, or '' for initials.
 * @param {(photo: string) => void} props.onPhotoChange  Saves a new photo ('' removes it); may throw if storage is full.
 */
export default function AccountSettings({ displayName, email, roleLabel, photo, onPhotoChange }) {
  const profileTitle = useId()
  const passwordTitle = useId()
  const feedbackId = useId()
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [visiblePasswords, setVisiblePasswords] = useState({})
  const photoInput = useRef(null)
  const [previewPhoto, setPreviewPhoto] = useState('')
  const [preparingPhoto, setPreparingPhoto] = useState(false)
  const [photoFeedback, setPhotoFeedback] = useState(null)
  const name = displayName?.trim() || 'Team member'

  async function previewSelectedPhoto(event) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    input.value = ''
    setPhotoFeedback(null)
    setPreparingPhoto(true)
    try {
      setPreviewPhoto(await prepareProfilePhoto(file))
    } catch (error) {
      setPhotoFeedback({ type: 'error', message: error.message })
    } finally {
      setPreparingPhoto(false)
    }
  }

  function savePhoto(nextPhoto) {
    try {
      onPhotoChange(nextPhoto)
      setPreviewPhoto('')
      setPhotoFeedback({ type: 'success', message: nextPhoto ? 'Profile photo saved.' : 'Profile photo removed.' })
    } catch {
      setPhotoFeedback({ type: 'error', message: 'Could not save the photo in this browser.' })
    }
  }


  async function submitPassword(event) {
    event.preventDefault()
    if (submitting.current) return
    const form = event.currentTarget
    const data = new FormData(form)
    const current = data.get('currentPassword')
    const next = data.get('newPassword')
    if (next !== data.get('confirmPassword')) {
      setFeedback({ type: 'error', field: 'confirmPassword', message: 'The new passwords do not match.' })
      form.elements.namedItem('confirmPassword').focus()
      return
    }

    submitting.current = true
    setBusy(true)
    setFeedback(null)
    setVisiblePasswords({})
    try {
      await changePassword(current, next)
      form.reset()
      setFeedback({ type: 'success', message: 'Your password was changed.' })
    } catch (error) {
      const details = passwordErrors[error?.code] ?? { message: 'Your password could not be changed. Try again.' }
      setFeedback({ type: 'error', ...details })
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader title="Account settings" sub="Your profile, photo, and password." />
      <div className={styles.layout}>
        <section className={styles.profile} aria-labelledby={profileTitle}>
          <h2 id={profileTitle}>Profile</h2>
          <figure className={styles.idPreview} data-preview={previewPhoto ? true : undefined}>
            <figcaption className={styles.idCaption}>
              <img src={`${import.meta.env.BASE_URL}eacomm-mark.png`} alt="" width="20" height="20" />
              Overview ID preview
            </figcaption>
            <div className={styles.identity}>
              <span className={styles.portrait} aria-hidden="true">
                {previewPhoto || photo ? <img src={previewPhoto || photo} alt="" /> : Array.from(name)[0].toUpperCase()}
              </span>
              <div className={styles.identityText}>
                <p className={styles.name}>{name}</p>
                <p className={styles.role}>{roleLabel}</p>
              </div>
            </div>
          </figure>
          <div className={styles.photoControls}>
            <p className={styles.photoHelp} role="status">
              {previewPhoto ? 'Save this crop to update your ID.' : 'Photos are saved in this browser.'}
            </p>
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Profile photo"
              onChange={previewSelectedPhoto}
              hidden
            />
            <div className={styles.photoButtons}>
              {previewPhoto ? (
                <>
                  <button className="primary" type="button" onClick={() => savePhoto(previewPhoto)}>Save photo</button>
                  <button className="outline" type="button" onClick={() => { setPreviewPhoto(''); setPhotoFeedback(null) }}>Cancel</button>
                </>
              ) : (
                <>
                  <button className={photo ? 'outline' : 'primary'} type="button" disabled={preparingPhoto} onClick={() => photoInput.current.click()}>
                    <ImagePlus size={16} aria-hidden="true" />
                    {preparingPhoto ? 'Preparing photo…' : photo ? 'Replace photo' : 'Choose photo'}
                  </button>
                  {photo && <button className="outline" type="button" disabled={preparingPhoto} onClick={() => savePhoto('')}>Remove photo</button>}
                </>
              )}
            </div>
            {photoFeedback && (
              <p className={styles.feedback} data-type={photoFeedback.type} role={photoFeedback.type === 'error' ? 'alert' : 'status'}>
                {photoFeedback.message}
              </p>
            )}
          </div>
          <dl className={styles.details}>
            <dt>Work email</dt>
            <dd>{email || 'Unavailable'}</dd>
          </dl>
        </section>
        <section className={styles.security} aria-labelledby={passwordTitle}>
          <h2 id={passwordTitle}>Change password</h2>
          <form className={styles.passwordForm} onSubmit={submitPassword}>
            <fieldset className={styles.fields} disabled={busy} aria-label="Password fields">
              {passwordFields.map(({ name, label, revealLabel, autoComplete }) => {
                const inputId = `${passwordTitle}-${name}`
                const isVisible = visiblePasswords[name]
                const VisibilityIcon = isVisible ? EyeOff : Eye

                return (
                  <div className={`field ${styles.field}`} key={name}>
                    <label htmlFor={inputId}>{label}</label>
                    <div className={styles.inputWrap}>
                      <input
                        id={inputId}
                        name={name}
                        type={isVisible ? 'text' : 'password'}
                        autoComplete={autoComplete}
                        spellCheck={false}
                        autoCapitalize="none"
                        required
                        aria-invalid={feedback?.field === name || undefined}
                        aria-describedby={feedback?.field === name ? feedbackId : undefined}
                      />
                      <button
                        className={styles.reveal}
                        type="button"
                        aria-label={`${isVisible ? 'Hide' : 'Show'} ${revealLabel}`}
                        onClick={() => setVisiblePasswords(previous => ({ ...previous, [name]: !previous[name] }))}
                      >
                        <VisibilityIcon size={17} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )
              })}
              <button className="primary" type="submit">{busy ? 'Changing password…' : 'Change password'}</button>
            </fieldset>
            <div id={feedbackId}>
              {feedback && <p className={styles.feedback} data-type={feedback.type} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.message}</p>}
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}

import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth'

import { auth } from './config'

// Register a new user
export const registerUser = (email, password) => {
  return createUserWithEmailAndPassword(auth, email, password)
}

// Log in an existing user
export const loginUser = (email, password) => {
  return signInWithEmailAndPassword(auth, email, password)
}

// Sign in with a Google account (an administrator must have added the address first)
export const loginWithGoogle = () => {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  return signInWithPopup(auth, provider)
}

/* ---------- Second step: a one-time sign-in link sent to the person's email ---------- */

const VERIFIED_KEY = 'eacomm-crm:verified-uid'
const PENDING_EMAIL_KEY = 'eacomm-crm:verify-email'
const storage = () => { try { return window.localStorage } catch { return null } }

/** True when this browser finished the email step for this account since it last signed out. */
export const isVerified = uid => !!uid && storage()?.getItem(VERIFIED_KEY) === uid
export const VERIFIED_STORAGE_KEY = VERIFIED_KEY

/** Emails a one-time link that completes sign-in. */
export async function sendVerificationLink(email) {
  const url = new URL(window.location.href)
  url.search = '?verify=1'
  url.hash = ''
  await sendSignInLinkToEmail(auth, email, { url: url.toString(), handleCodeInApp: true })
  storage()?.setItem(PENDING_EMAIL_KEY, email)
}

/** True when this page was opened from the emailed link. */
export const openedFromVerificationLink = () => isSignInWithEmailLink(auth, window.location.href)

/** The address the link was sent to from this browser, if known. */
export const pendingVerificationEmail = () => storage()?.getItem(PENDING_EMAIL_KEY) || ''

/** Completes the email step from the link on this page, and marks this browser verified. */
export async function completeVerification(email) {
  const result = await signInWithEmailLink(auth, email, window.location.href)
  storage()?.setItem(VERIFIED_KEY, result.user.uid)
  storage()?.removeItem(PENDING_EMAIL_KEY)
  // Drop the one-time code from the address bar.
  window.history.replaceState(null, '', window.location.pathname)
  return result.user
}

// Log out the current user (the next sign-in needs the email step again)
export const logoutUser = () => {
  storage()?.removeItem(VERIFIED_KEY)
  return signOut(auth)
}

// Send a password reset email
export const resetPassword = email => sendPasswordResetEmail(auth, email)

export async function changePassword(currentPassword, newPassword) {
  const user = auth.currentUser
  const requiresRecentLogin = () => Object.assign(
    new Error('Sign in again to change your password.'),
    { code: 'auth/requires-recent-login' },
  )

  if (!user?.email) throw requiresRecentLogin()

  const credential = EmailAuthProvider.credential(user.email, currentPassword)
  await reauthenticateWithCredential(user, credential)

  if (auth.currentUser !== user) throw requiresRecentLogin()

  return updatePassword(user, newPassword)
}

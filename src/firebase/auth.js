import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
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

/* ---------- Second step: a 6-digit code emailed by the sign-in code server ---------- */
// The server (server/ in this repository, hosted on Render) creates, emails, and checks the
// code. A correct code adds a claim to this sign-in session that the Firestore rules require.

const CODE_SERVER = String(import.meta.env?.VITE_CODE_SERVER_URL ?? '').replace(/\/$/, '')

async function callCodeServer(path, body) {
  if (!CODE_SERVER) throw new Error('The sign-in code service is not set up yet. Ask an administrator.')
  const user = auth.currentUser
  if (!user) throw new Error('Sign in first.')
  let response
  try {
    response = await fetch(`${CODE_SERVER}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    })
  } catch {
    throw new Error('Could not reach the sign-in code service. Check your connection and try again.')
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || 'The sign-in code service had a problem. Try again.')
  return result
}

/** Wakes the code server early: Render's free plan sleeps when idle and takes a while to start. */
export const wakeCodeServer = () => { if (CODE_SERVER) fetch(`${CODE_SERVER}/health`).catch(() => {}) }

/** Emails a new code to the signed-in account. */
export const requestSignInCode = () => callCodeServer('/code/send')

/** Checks the code; when right, refreshes the sign-in so it carries the verified claim. */
export async function confirmSignInCode(code) {
  await callCodeServer('/code/verify', { code })
  await auth.currentUser.getIdToken(true)
}

/** True when this sign-in session has already passed the code step. */
export async function hasVerifiedCode(user) {
  const { claims } = await user.getIdTokenResult()
  return claims.code_auth_time != null && Number(claims.code_auth_time) === Number(claims.auth_time)
}

// Log out the current user (the next sign-in needs a new code)
export const logoutUser = () => signOut(auth)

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

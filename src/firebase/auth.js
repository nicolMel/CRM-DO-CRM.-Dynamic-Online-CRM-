// Thin wrappers around Firebase Authentication used by the sign-in page and account settings:
// email/password and Google sign-in, sign-out, password reset, and password change.
// Exports registerUser, loginUser, loginWithGoogle, logoutUser, resetPassword, changePassword.
// Profiles (role, active flag) live in Firestore users/{uid}; see App.jsx and services/team.js.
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

/**
 * Register a new email/password account (the app itself adds people by invite instead).
 * @param {string} email
 * @param {string} password
 * @returns {Promise<import('firebase/auth').UserCredential>}
 */
export const registerUser = (email, password) => {
  return createUserWithEmailAndPassword(auth, email, password)
}

/**
 * Log in an existing user with email and password.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<import('firebase/auth').UserCredential>}
 */
export const loginUser = (email, password) => {
  return signInWithEmailAndPassword(auth, email, password)
}

/**
 * Sign in with a Google account in a pop-up (an administrator must have added the address first).
 * Always shows the account chooser.
 * @returns {Promise<import('firebase/auth').UserCredential>}
 */
export const loginWithGoogle = () => {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  return signInWithPopup(auth, provider)
}

/** Log out the current user. @returns {Promise<void>} */
export const logoutUser = () => signOut(auth)

/**
 * Send a password reset email.
 * @param {string} email
 * @returns {Promise<void>}
 */
export const resetPassword = email => sendPasswordResetEmail(auth, email)

/**
 * Changes the signed-in user's password. Firebase requires a recent sign-in, so the user is
 * re-authenticated with their current password first; fails with auth/requires-recent-login
 * if there is no email account or the signed-in user changed meanwhile.
 * @param {string} currentPassword
 * @param {string} newPassword
 * @returns {Promise<void>}
 */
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

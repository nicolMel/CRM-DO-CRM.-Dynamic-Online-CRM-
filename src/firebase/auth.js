import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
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

// Log out the current user
export const logoutUser = () => {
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

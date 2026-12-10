// Team accounts. Administrators add people by Gmail address and role (an invite); the person
// then signs in with Google and their profile is created from the invite on first sign-in.
import { collection, deleteDoc, doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { db } from '../firebase/config.js'

/** @typedef {import('../types.js').Role} Role */

/** Roles as [stored value, display name]. */
export const ROLES = [['sales_rep', 'Sales representative'], ['admin', 'Administrator']]
/** Trimmed, lowercase email: the form used as the invites/{email} document ID. @param {string} email @returns {string} */
export const normalizeEmail = email => String(email ?? '').trim().toLowerCase()

/**
 * Adds a person (administrators). They can sign in with Google using this address.
 * @param {{ fullName: string, email: string, role: Role, invitedBy: string, existingEmails: string[] }} input
 */
export async function inviteUser({ fullName, email, role, invitedBy, existingEmails = [] }) {
  const address = normalizeEmail(email)
  const name = String(fullName ?? '').trim()
  if (!name) throw new Error('Enter the person\'s full name.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new Error('Enter a valid email address.')
  if (!ROLES.some(([value]) => value === role)) throw new Error('Choose a role.')
  if (existingEmails.map(normalizeEmail).includes(address)) throw new Error('That email already has an account.')
  await setDoc(doc(db, 'invites', address), { full_name: name, email: address, role, invited_by: invitedBy, created_at: serverTimestamp() })
}

/** Removes an invite that has not been used yet (administrators). */
export const removeInvite = email => deleteDoc(doc(db, 'invites', normalizeEmail(email)))

/** Changes a person's role or switches their account on or off (administrators). */
export const updateMember = (uid, changes) => updateDoc(doc(db, 'users', uid), { ...changes, updated_at: serverTimestamp() })

/** Changes the name shown for a person (administrators). Deals keep the name they were saved with. */
export async function renameMember(uid, fullName) {
  const name = String(fullName ?? '').trim().replace(/\s+/g, ' ')
  if (!name) throw new Error('Enter the person\'s full name.')
  if (name.length > 80) throw new Error('Keep the name under 80 characters.')
  await updateMember(uid, { full_name: name })
  return name
}

/**
 * Removes a person from the CRM (administrators). Their profile is deleted, so they cannot sign
 * in; the clients, deals, and billing statements they worked on stay. To let them back in later,
 * add them again.
 */
export const removeMember = uid => deleteDoc(doc(db, 'users', uid))

/** Live list of invites still waiting to be used (administrators). */
export function watchInvites(onInvites, onError) {
  return onSnapshot(collection(db, 'invites'), snapshot => onInvites(snapshot.docs.map(invite => ({ ...invite.data(), id: invite.id }))), onError)
}

/**
 * First Google sign-in of an invited person: creates users/{uid} from the invite and uses the
 * invite up, in one batch. Returns the new profile, or null when there is no invite.
 * @param {{ uid: string, email: string }} user
 */
export async function acceptInvite(user) {
  const address = normalizeEmail(user.email)
  if (!address) return null
  const invite = await getDoc(doc(db, 'invites', address))
  if (!invite.exists()) return null
  const { full_name, role, invited_by } = invite.data()
  const profile = { full_name, email: address, role, is_active: true, invited_by: invited_by ?? '', created_at: serverTimestamp() }
  const batch = writeBatch(db)
  batch.set(doc(db, 'users', user.uid), profile)
  batch.delete(invite.ref)
  await batch.commit()
  return profile
}

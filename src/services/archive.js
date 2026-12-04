// Archiving hides a record from the app without deleting it from the database. Only
// administrators can archive or restore (the security rules enforce this).
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase/config.js'

/** Collections that can be archived: deals, milestones, and billing statements (invoices). */
export const ARCHIVABLE = ['deals', 'milestones', 'invoices']

/** Archives (archived = true) or restores (false) one record. */
export async function setArchived(collectionName, id, archived) {
  if (!ARCHIVABLE.includes(collectionName)) throw new Error(`${collectionName} cannot be archived.`)
  await updateDoc(doc(db, collectionName, id), { archived, updated_at: serverTimestamp() })
}

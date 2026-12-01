// Client directory writes.
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase/config.js'
import { addressText } from '../lib/address.js'

/** @typedef {import('../types.js').Client} Client */
/** @typedef {import('../types.js').Contact} Contact */

const trimmed = object => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]))

/**
 * Creates or updates a client. The primary contact is also copied into the older
 * primary_contact / email / phone fields so existing screens and records keep working, and the
 * four address lines are joined into `address` for search and older screens.
 * @param {{ id?: string, fields: Pick<Client, 'company_name' | 'industry' | 'tin' | 'address_street' | 'address_barangay' | 'address_city' | 'address_country'>,
 *           contacts: Contact[], ownerUid: string }} input
 */
export async function saveClient({ id, fields, contacts, ownerUid }) {
  const primary = contacts.find(contact => contact.is_primary)
  const data = trimmed({
    ...fields,
    address: addressText(fields),
    contacts,
    primary_contact: primary?.name || '',
    email: primary?.email || '',
    phone: primary?.phone || '',
    updated_at: serverTimestamp(),
  })
  if (id) {
    await updateDoc(doc(db, 'clients', id), data)
    return id
  }
  const ref = await addDoc(collection(db, 'clients'), {
    ...data,
    owner_uid: ownerUid,
    archived: false,
    total_billed_php: 0,
    created_at: serverTimestamp(),
  })
  return ref.id
}

/** Brings an archived client back into the directory (admins only); used by Undo. */
export async function restoreClient(id) {
  await updateDoc(doc(db, 'clients', id), { archived: false, updated_at: serverTimestamp() })
}

/** Hides a client from the directory and deal form without deleting its history (admins only). */
export async function archiveClient(id) {
  await updateDoc(doc(db, 'clients', id), { archived: true, updated_at: serverTimestamp() })
}

// Live workspace data: one Firestore listener per collection, scoped to what the signed-in
// user may read (admins see everything; sales reps see records assigned to them).
import { Timestamp, collection, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../firebase/config.js'

const OPEN_STAGES = ['Lead', 'Qualified', 'Proposal Sent']
/** Closed deals older than this are left out of the live board, to keep daily reads low. */
export const CLOSED_DEAL_DAYS = 60

/**
 * Starts the live listeners and returns a function that stops them all.
 * @param {{ isAdmin: boolean, uid: string,
 *           onRecords: (name: string, records: Array<Object>) => void,
 *           onError: (name: string, error: Error) => void }} options
 * @returns {() => void}
 */
export function subscribeToWorkspace({ isAdmin, uid, onRecords, onError }) {
  const scoped = (name, ...filters) => {
    const ref = collection(db, name)
    return query(ref, ...(isAdmin ? [] : [where('assigned_to', '==', uid)]), ...filters)
  }
  const fromSnapshot = snapshot => snapshot.docs.map(record => ({ ...record.data(), id: record.id }))
  const unsubscribers = []

  // Clients: the shared directory.
  const clients = collection(db, 'clients')
  let unsubscribeOwnedClients
  unsubscribers.push(onSnapshot(clients, snapshot => onRecords('clients', fromSnapshot(snapshot)), error => {
    // Older published rules still limit reps to the clients they created.
    if (!isAdmin && error.code === 'permission-denied') {
      unsubscribeOwnedClients = onSnapshot(query(clients, where('owner_uid', '==', uid)),
        snapshot => onRecords('clients', fromSnapshot(snapshot)), failure => onError('clients', failure))
    } else {
      onError('clients', error)
    }
  }))

  // Deals: every open deal, plus deals closed in the last 60 days (the blueprint's Kanban cap).
  // Two listeners, merged, so neither half waits on the other.
  const cutoff = Timestamp.fromMillis(Date.now() - CLOSED_DEAL_DAYS * 24 * 60 * 60 * 1000)
  const dealParts = { open: null, closed: null }
  const emitDeals = () => {
    if (!dealParts.open || !dealParts.closed) return
    const merged = new Map([...dealParts.open, ...dealParts.closed].map(deal => [deal.id, deal]))
    onRecords('deals', [...merged.values()])
  }
  unsubscribers.push(onSnapshot(scoped('deals', where('stage', 'in', OPEN_STAGES)),
    snapshot => { dealParts.open = fromSnapshot(snapshot); emitDeals() }, error => onError('deals', error)))
  unsubscribers.push(onSnapshot(scoped('deals', where('closed_at', '>=', cutoff)),
    snapshot => { dealParts.closed = fromSnapshot(snapshot); emitDeals() }, error => onError('deals', error)))

  // Milestones and invoices: everything the user may read (billing history must stay complete).
  for (const name of ['milestones', 'invoices']) {
    unsubscribers.push(onSnapshot(scoped(name), snapshot => onRecords(name, fromSnapshot(snapshot)), error => onError(name, error)))
  }
  if (isAdmin) {
    unsubscribers.push(onSnapshot(collection(db, 'users'), snapshot => onRecords('users', fromSnapshot(snapshot)), error => onError('users', error)))
  }

  return () => {
    unsubscribers.forEach(unsubscribe => unsubscribe())
    unsubscribeOwnedClients?.()
  }
}

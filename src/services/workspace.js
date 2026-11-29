// Live workspace data: one Firestore listener per collection, scoped to what the signed-in
// user may read (admins see everything; sales reps see records assigned to them).
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../firebase/config.js'

/**
 * Starts the live listeners and returns a function that stops them all.
 * @param {{ isAdmin: boolean, uid: string,
 *           onRecords: (name: string, records: Array<Object>) => void,
 *           onError: (name: string, error: Error) => void }} options
 * @returns {() => void}
 */
export function subscribeToWorkspace({ isAdmin, uid, onRecords, onError }) {
  const assignedRecords = name => {
    const ref = collection(db, name)
    return isAdmin ? ref : query(ref, where('assigned_to', '==', uid))
  }
  const sources = [
    ['clients', collection(db, 'clients')],
    ['deals', assignedRecords('deals')],
    ['milestones', assignedRecords('milestones')],
    ['invoices', assignedRecords('invoices')],
  ]
  if (isAdmin) sources.push(['users', collection(db, 'users')])

  let unsubscribeOwnedClients
  const unsubscribers = sources.map(([name, ref]) => {
    const receive = snapshot => onRecords(name, snapshot.docs.map(record => ({ ...record.data(), id: record.id })))
    const fail = error => onError(name, error)
    return onSnapshot(ref, receive, error => {
      // Older published rules still limit reps to the clients they created.
      if (name === 'clients' && !isAdmin && error.code === 'permission-denied') {
        unsubscribeOwnedClients = onSnapshot(query(ref, where('owner_uid', '==', uid)), receive, fail)
      } else {
        fail(error)
      }
    })
  })

  return () => {
    unsubscribers.forEach(unsubscribe => unsubscribe())
    unsubscribeOwnedClients?.()
  }
}

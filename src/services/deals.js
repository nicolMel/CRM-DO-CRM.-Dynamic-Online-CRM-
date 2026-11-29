// Sales pipeline writes.
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase/config.js'

/** @typedef {import('../types.js').Deal} Deal */
/** @typedef {import('../types.js').DealStage} DealStage */

export const STAGES = ['Lead', 'Qualified', 'Proposal Sent', 'Closed Won', 'Closed Lost']
const CLOSED = ['Closed Won', 'Closed Lost']

/**
 * closed_at for a deal entering `stage`: stamped the first time it closes, kept while it
 * stays in that closed stage, and cleared when it is reopened.
 * @param {DealStage} stage
 * @param {Deal} [existing]
 */
export function stageClosedAt(stage, existing) {
  if (!CLOSED.includes(stage)) return null
  return existing?.stage === stage && existing?.closed_at ? existing.closed_at : serverTimestamp()
}

/**
 * Creates or updates a deal from form values (validation happens in the form).
 * @param {{ id?: string, existing?: Deal, data: Omit<Deal, 'closed_at' | 'created_at' | 'updated_at'> }} input
 */
export async function saveDeal({ id, existing, data }) {
  const record = { ...data, closed_at: stageClosedAt(data.stage, existing), updated_at: serverTimestamp() }
  if (id) {
    await updateDoc(doc(db, 'deals', id), record)
    return id
  }
  const ref = await addDoc(collection(db, 'deals'), { ...record, created_at: serverTimestamp() })
  return ref.id
}

/**
 * Puts a deal back to the stage, probability, and closed date it had before a move (Undo).
 * @param {Deal & { id: string }} previous  the deal as it was before the move
 */
export async function restoreStage(previous) {
  await updateDoc(doc(db, 'deals', previous.id), {
    stage: previous.stage,
    probability: previous.probability ?? 20,
    closed_at: previous.closed_at ?? null,
    updated_at: serverTimestamp(),
  })
}

/**
 * Moves a deal to another stage, as when it is dragged on the board. Closing sets the
 * probability to 100% (won) or 0% (lost); other stages keep the deal's probability.
 * @param {Deal & { id: string }} deal
 * @param {DealStage} stage
 */
export async function moveDeal(deal, stage) {
  const probability = stage === 'Closed Won' ? 100 : stage === 'Closed Lost' ? 0 : (deal.probability ?? 20)
  await updateDoc(doc(db, 'deals', deal.id), {
    stage,
    probability,
    closed_at: stageClosedAt(stage, deal),
    updated_at: serverTimestamp(),
  })
}

// Milestone schedule writes. Invoiced and Paid are set by the billing service, not here.
import { collection, doc, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase/config.js'
import { currencyOf } from '../lib/currency.js'

/** @typedef {import('../types.js').Deal} Deal */
/** @typedef {import('../types.js').Milestone} Milestone */
/** @typedef {import('../types.js').MilestoneStatus} MilestoneStatus */

/** Statuses a person can switch between before a milestone is invoiced. */
export const EDITABLE_STATUSES = ['Pending', 'Ready to Invoice']

/**
 * Saves a deal's whole schedule in one batch, so either every milestone is created or none
 * are. Fixed-scope rows are already checked to total exactly 100% (see lib/milestoneSchedule.js).
 * For recurring and variable itemized payments, contractValue is the deal's new value, worked
 * out from the payment amounts; it is written in the same batch.
 * @param {Deal & { id: string }} deal
 * @param {Array<Pick<Milestone, 'name' | 'description' | 'percentage' | 'amount' | 'due_date' | 'status'> & { line_items?: Array<{ name: string, amount: number }> }>} rows
 * @param {number | null} [contractValue]
 */
export async function createSchedule(deal, rows, contractValue = null) {
  const batch = writeBatch(db)
  if (contractValue != null && Math.abs(contractValue - (Number(deal.value) || 0)) >= 0.005) {
    batch.update(doc(db, 'deals', deal.id), { value: contractValue, updated_at: serverTimestamp() })
  }
  for (const row of rows) {
    batch.set(doc(collection(db, 'milestones')), {
      deal_id: deal.id,
      deal_title: deal.title,
      client_id: deal.client_id,
      client_name: deal.client_name,
      assigned_to: deal.assigned_to,
      name: row.name,
      description: row.description ?? '',
      percentage: row.percentage,
      amount: row.amount,
      currency: currencyOf(deal),
      due_date: row.due_date,
      status: row.status,
      // Itemized one-time payments keep their items, which print on the billing statement.
      ...(row.line_items?.length ? { line_items: row.line_items.map(item => ({ name: item.name, amount: item.amount })) } : {}),
      invoice_id: null,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    })
  }
  await batch.commit()
}

/**
 * Switches a milestone between Pending and Ready to Invoice. Re-reads it in a transaction
 * so a milestone invoiced a moment ago by someone else is never changed back.
 * @param {string} id
 * @param {MilestoneStatus} status
 */
export async function changeMilestoneStatus(id, status) {
  if (!EDITABLE_STATUSES.includes(status)) throw new Error('That status is set by billing, not here.')
  await runTransaction(db, async transaction => {
    const ref = doc(db, 'milestones', id)
    const record = (await transaction.get(ref)).data()
    if (!record || record.invoice_id || !EDITABLE_STATUSES.includes(record.status)) {
      throw new Error('This milestone is already on a billing statement or is closed.')
    }
    transaction.update(ref, { status, updated_at: serverTimestamp() })
  })
}

import {
  collection, doc, runTransaction, writeBatch, updateDoc, increment, serverTimestamp
} from 'firebase/firestore'
import { db } from '../firebase/config'
import { manilaToday } from '../lib/format'

// false = one sequence per year (counters/invoices_2026), numbers look like 2026-11-014.
// true  = sequence restarts every month (counters/invoices_2026-11), 2026-11-001.
const MONTHLY_RESET = false

// Creates a Draft invoice from a "Ready to Invoice" milestone in ONE transaction:
// reads the milestone/deal/client/counter, bumps the counter, writes the invoice with a
// frozen client snapshot, and flips the milestone to Invoiced. Two people clicking at the
// same time cannot create two invoices for one milestone or reuse a number.
export async function createInvoice({ milestoneId, dueDate, user }) {
  const today = manilaToday()
  if (!dueDate || dueDate < today) throw new Error('Due date cannot be before the issue date.')
  const [year, month] = today.split('-')
  const counterKey = MONTHLY_RESET ? `invoices_${year}-${month}` : `invoices_${year}`

  return runTransaction(db, async tx => {
    const msRef = doc(db, 'milestones', milestoneId)
    const msSnap = await tx.get(msRef)
    if (!msSnap.exists()) throw new Error('Milestone not found.')
    const m = msSnap.data()
    if (m.status !== 'Ready to Invoice' || m.invoice_id) {
      throw new Error('This milestone is no longer ready to invoice.')
    }
    const dealSnap = await tx.get(doc(db, 'deals', m.deal_id))
    if (!dealSnap.exists()) throw new Error('Deal not found.')
    const deal = dealSnap.data()
    const clientSnap = await tx.get(doc(db, 'clients', deal.client_id))
    if (!clientSnap.exists()) throw new Error('Client not found.')
    const client = clientSnap.data()
    const counterRef = doc(db, 'counters', counterKey)
    const counterSnap = await tx.get(counterRef)

    const seq = (counterSnap.exists() ? Number(counterSnap.data().last_sequence) : 0) + 1
    const prefix = `${year}-${month}-`
    const invoiceNumber = `${prefix}${String(seq).padStart(3, '0')}`
    const invRef = doc(collection(db, 'invoices'))

    tx.set(counterRef, { prefix, last_sequence: seq, updated_at: serverTimestamp() })
    tx.set(invRef, {
      invoice_number: invoiceNumber,
      milestone_id: milestoneId,
      milestone_title: m.name,
      deal_id: m.deal_id,
      deal_title: deal.title,
      // Frozen snapshot: later edits to the client never change an issued invoice.
      client_id: deal.client_id,
      client_name: client.company_name,
      client_tin: client.tin || '',
      client_address: client.address || '',
      assigned_to: deal.assigned_to,
      amount: m.amount,
      currency: 'PHP',
      issue_date: today,
      due_date: dueDate,
      status: 'Draft',
      payment_reference: null,
      issued_by_uid: user.uid,
      paid_at: null,
      paid_marked_by_uid: null,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp()
    })
    tx.update(msRef, {
      status: 'Invoiced',
      invoice_id: invRef.id,
      invoice_number: invoiceNumber,
      updated_at: serverTimestamp()
    })
    return { id: invRef.id, number: invoiceNumber }
  })
}

export const markSent = invoice =>
  updateDoc(doc(db, 'invoices', invoice.id), { status: 'Sent', updated_at: serverTimestamp() })

// Admin only (enforced in firestore.rules). One atomic batch: invoice -> Paid,
// milestone -> Paid, client total_billed_php += amount. All succeed or none do.
// The rules reject a second "Paid" write, so double clicks cannot double count.
export async function markPaid({ invoice, paymentReference, user }) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'invoices', invoice.id), {
    status: 'Paid',
    paid_at: serverTimestamp(),
    paid_marked_by_uid: user.uid,
    payment_reference: paymentReference,
    updated_at: serverTimestamp()
  })
  batch.update(doc(db, 'milestones', invoice.milestone_id), {
    status: 'Paid',
    updated_at: serverTimestamp()
  })
  batch.update(doc(db, 'clients', invoice.client_id), {
    total_billed_php: increment(Number(invoice.amount || 0)),
    updated_at: serverTimestamp()
  })
  await batch.commit()
}

// Admin only. The invoice number stays used (normal for accounting); the milestone
// goes back to "Ready to Invoice" so a corrected invoice can be issued.
export async function voidInvoice({ invoice }) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'invoices', invoice.id), { status: 'Void', updated_at: serverTimestamp() })
  batch.update(doc(db, 'milestones', invoice.milestone_id), {
    status: 'Ready to Invoice',
    invoice_id: null,
    invoice_number: null,
    updated_at: serverTimestamp()
  })
  await batch.commit()
}

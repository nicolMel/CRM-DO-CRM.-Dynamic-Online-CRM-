import { collection, doc, increment, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase/config.js'
import { invoiceAmount, isDateOnly, manilaToday } from '../lib/format.js'

async function readDocument(transaction, collectionName, id, label) {
  if (!id) throw new Error(`${label} not found.`)

  const ref = doc(db, collectionName, id)
  const snapshot = await transaction.get(ref)
  if (!snapshot.exists()) throw new Error(`${label} not found.`)
  return { ref, data: snapshot.data() }
}

async function readLinkedMilestone(transaction, invoiceId, invoice) {
  const milestone = await readDocument(transaction, 'milestones', invoice.milestone_id, 'Milestone')
  if (milestone.data.invoice_id !== invoiceId || milestone.data.deal_id !== invoice.deal_id) {
    throw new Error('The milestone is no longer linked to this invoice.')
  }
  return milestone
}

export async function createInvoice({ milestoneId, dueDate, user }) {
  if (!user?.uid) throw new Error('Sign in to create an invoice.')

  const issueDate = manilaToday()
  if (!isDateOnly(dueDate)) throw new Error('Enter a valid invoice due date.')
  if (dueDate < issueDate) throw new Error('Due date cannot be before the issue date.')

  const [year, month] = issueDate.split('-')
  // The sequence continues across months within the Manila calendar year.
  const prefix = `${year}-${month}-`

  return runTransaction(db, async transaction => {
    const { ref: milestoneRef, data: milestone } = await readDocument(transaction, 'milestones', milestoneId, 'Milestone')
    if (milestone.status !== 'Ready to Invoice' || milestone.invoice_id) {
      throw new Error('This milestone is no longer ready to invoice.')
    }
    if (!Number.isFinite(milestone.amount) || milestone.amount < 0) {
      throw new Error('The milestone amount is invalid.')
    }

    const { data: deal } = await readDocument(transaction, 'deals', milestone.deal_id, 'Deal')
    if (!deal.assigned_to) throw new Error('Assign the deal before creating an invoice.')
    if (milestone.assigned_to && milestone.assigned_to !== deal.assigned_to) {
      throw new Error('The milestone and deal have different assignees.')
    }

    const { data: client } = await readDocument(transaction, 'clients', deal.client_id, 'Client')
    const counterRef = doc(db, 'counters', `invoices_${year}`)
    const counter = await transaction.get(counterRef)
    const previousSequence = counter.exists() ? counter.data().last_sequence : 0
    const sequence = previousSequence + 1
    if (!Number.isSafeInteger(previousSequence) || previousSequence < 0 || !Number.isSafeInteger(sequence)) {
      throw new Error('The invoice number counter is invalid.')
    }

    const number = `${prefix}${String(sequence).padStart(3, '0')}`
    const invoiceRef = doc(collection(db, 'invoices'))
    transaction.set(counterRef, { prefix, last_sequence: sequence, updated_at: serverTimestamp() })
    transaction.set(invoiceRef, {
      invoice_number: number,
      milestone_id: milestoneId,
      milestone_title: milestone.name ?? '',
      deal_id: milestone.deal_id,
      deal_title: deal.title ?? '',
      client_id: deal.client_id,
      client_name: client.company_name ?? '',
      client_tin: client.tin ?? '',
      client_address: client.address ?? '',
      assigned_to: deal.assigned_to,
      amount: milestone.amount,
      currency: 'PHP',
      issue_date: issueDate,
      due_date: dueDate,
      status: 'Draft',
      payment_reference: null,
      issued_by_uid: user.uid,
      paid_at: null,
      paid_marked_by_uid: null,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    })
    transaction.update(milestoneRef, {
      status: 'Invoiced',
      invoice_id: invoiceRef.id,
      invoice_number: number,
      ...(!milestone.assigned_to && { assigned_to: deal.assigned_to }),
      updated_at: serverTimestamp(),
    })
    return { id: invoiceRef.id, number }
  })
}

export async function markSent(invoice) {
  return runTransaction(db, async transaction => {
    const { ref, data } = await readDocument(transaction, 'invoices', invoice.id, 'Invoice')
    if (data.status !== 'Draft') throw new Error('Only draft invoices can be marked sent.')
    transaction.update(ref, { status: 'Sent', updated_at: serverTimestamp() })
  })
}

export async function markPaid({ invoice, paymentReference, user }) {
  const reference = paymentReference?.trim()
  if (!reference) throw new Error('Payment reference is required.')
  if (!user?.uid) throw new Error('Sign in to record payment.')

  return runTransaction(db, async transaction => {
    const { ref, data } = await readDocument(transaction, 'invoices', invoice.id, 'Invoice')
    if (data.status !== 'Sent') throw new Error('Only sent invoices can be marked paid.')

    const milestone = await readLinkedMilestone(transaction, invoice.id, data)
    let clientId = data.client_id || milestone.data.client_id
    if (!clientId) {
      const { data: deal } = await readDocument(transaction, 'deals', data.deal_id, 'Deal')
      clientId = deal.client_id
    }
    if (!clientId) throw new Error('The invoice is missing its client.')

    const amount = invoiceAmount(data)
    const storedAmount = data.amount ?? data.total
    const numericAmount = typeof storedAmount === 'number'
      || (typeof storedAmount === 'string' && storedAmount.trim() !== '')
    if (!numericAmount || !Number.isFinite(Number(storedAmount)) || !Number.isFinite(amount) || amount < 0) {
      throw new Error('The invoice amount is invalid.')
    }

    transaction.update(ref, {
      status: 'Paid',
      paid_at: serverTimestamp(),
      paid_marked_by_uid: user.uid,
      payment_reference: reference,
      updated_at: serverTimestamp(),
    })
    transaction.update(milestone.ref, { status: 'Paid', updated_at: serverTimestamp() })
    transaction.update(doc(db, 'clients', clientId), {
      total_billed_php: increment(amount),
      updated_at: serverTimestamp(),
    })
  })
}

export async function voidInvoice({ invoice }) {
  return runTransaction(db, async transaction => {
    const { ref, data } = await readDocument(transaction, 'invoices', invoice.id, 'Invoice')
    if (!['Draft', 'Sent'].includes(data.status)) throw new Error('Only draft or sent invoices can be voided.')

    const milestone = await readLinkedMilestone(transaction, invoice.id, data)
    transaction.update(ref, { status: 'Void', updated_at: serverTimestamp() })
    transaction.update(milestone.ref, {
      status: 'Ready to Invoice',
      invoice_id: null,
      invoice_number: null,
      updated_at: serverTimestamp(),
    })
  })
}

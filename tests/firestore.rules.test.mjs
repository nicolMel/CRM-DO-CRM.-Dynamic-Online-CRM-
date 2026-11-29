// Security rules tests. Run with `npm run test:rules`, which starts the Auth and Firestore
// emulators, runs this file, and shuts them down. Nothing here touches the live database.

import { test, before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { collection, addDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore'
import { resetEmulators, createUser, clientFor, closeClients, seed } from './emulator.mjs'

const allowed = async promise => { await promise }
const denied = async promise => {
  await assert.rejects(promise, error => error?.code === 'permission-denied', 'expected the rules to deny this')
}

let ids
let admin, rep, otherRep

before(async () => { await resetEmulators() })
after(async () => { await closeClients(); await resetEmulators() })

beforeEach(async () => {
  await closeClients()
  await resetEmulators()
  ids = {
    admin: await createUser('admin@eacomm.test', { role: 'admin', name: 'Admin' }),
    rep: await createUser('rep@eacomm.test', { name: 'Rep One' }),
    otherRep: await createUser('rep2@eacomm.test', { name: 'Rep Two' }),
    inactive: await createUser('former@eacomm.test', { active: false }),
  }
  await seed('clients/acme', { company_name: 'Acme Corp', owner_uid: ids.rep, archived: false, total_billed_php: 0 })
  await seed('deals/rep-deal', { title: 'Website', client_id: 'acme', stage: 'Qualified', value: 100000, assigned_to: ids.rep })
  await seed('deals/won-deal', { title: 'ERP', client_id: 'acme', stage: 'Closed Won', value: 200000, assigned_to: ids.rep })
  await seed('deals/other-deal', { title: 'Other rep deal', client_id: 'acme', stage: 'Lead', value: 5000, assigned_to: ids.otherRep })
  admin = await clientFor('admin@eacomm.test')
  rep = await clientFor('rep@eacomm.test')
  otherRep = await clientFor('rep2@eacomm.test')
})

/* ---------- Sign-in and access ---------- */

test('signed-out visitors cannot read anything', async () => {
  const anonymous = await clientFor(null)
  await denied(getDoc(doc(anonymous, 'clients/acme')))
  await denied(getDoc(doc(anonymous, 'deals/rep-deal')))
})

test('inactive accounts are locked out', async () => {
  const former = await clientFor('former@eacomm.test')
  await denied(getDoc(doc(former, 'clients/acme')))
})

test('users can update their own last sign-in time but not their role', async () => {
  await allowed(updateDoc(doc(rep, `users/${ids.rep}`), { last_login_at: new Date() }))
  await denied(updateDoc(doc(rep, `users/${ids.rep}`), { role: 'admin' }))
  await denied(getDoc(doc(rep, `users/${ids.otherRep}`)))
  await allowed(getDoc(doc(admin, `users/${ids.rep}`)))
})

/* ---------- Clients and contacts ---------- */

test('any active user can add a client with a list of contacts', async () => {
  await allowed(addDoc(collection(rep, 'clients'), {
    company_name: 'Beta Inc', owner_uid: ids.rep, archived: false, total_billed_php: 0,
    contacts: [{ id: 'c1', name: 'Ana', email: 'ana@beta.test', phone: '', position: 'CFO', is_primary: true }],
  }))
})

test('contacts must be a list of at most 50 entries', async () => {
  const base = { company_name: 'Gamma', owner_uid: ids.rep, archived: false, total_billed_php: 0 }
  await denied(addDoc(collection(rep, 'clients'), { ...base, contacts: 'Ana, Ben' }))
  const many = Array.from({ length: 51 }, (_, i) => ({ id: `c${i}`, name: `Contact ${i}`, is_primary: i === 0 }))
  await denied(addDoc(collection(rep, 'clients'), { ...base, contacts: many }))
  await denied(updateDoc(doc(rep, 'clients/acme'), { contacts: { primary: 'Ana' } }))
})

test('a client cannot be created on behalf of someone else', async () => {
  await denied(addDoc(collection(rep, 'clients'), { company_name: 'Spoof', owner_uid: ids.otherRep, archived: false, total_billed_php: 0 }))
})

test('only admins can archive a client or change its billed total', async () => {
  await denied(updateDoc(doc(rep, 'clients/acme'), { archived: true }))
  await denied(updateDoc(doc(rep, 'clients/acme'), { total_billed_php: 999999 }))
  await allowed(updateDoc(doc(rep, 'clients/acme'), { industry: 'Retail' }))
  await allowed(updateDoc(doc(admin, 'clients/acme'), { archived: true }))
})

/* ---------- Deals ---------- */

test("sales reps only see their own deals; admins see all", async () => {
  await allowed(getDoc(doc(rep, 'deals/rep-deal')))
  await denied(getDoc(doc(rep, 'deals/other-deal')))
  await allowed(getDoc(doc(admin, 'deals/other-deal')))
})

test('sales reps can move their own deals but not reassign or touch others', async () => {
  await allowed(updateDoc(doc(rep, 'deals/rep-deal'), { stage: 'Proposal Sent' }))
  await denied(updateDoc(doc(rep, 'deals/rep-deal'), { assigned_to: ids.otherRep }))
  await denied(updateDoc(doc(rep, 'deals/other-deal'), { stage: 'Qualified' }))
  await denied(updateDoc(doc(rep, 'deals/rep-deal'), { stage: 'Won it' }))
  await allowed(updateDoc(doc(admin, 'deals/rep-deal'), { assigned_to: ids.otherRep }))
})

test('sales reps can only create deals assigned to themselves', async () => {
  await allowed(addDoc(collection(rep, 'deals'), { title: 'Mine', stage: 'Lead', value: 1000, assigned_to: ids.rep }))
  await denied(addDoc(collection(rep, 'deals'), { title: 'Theirs', stage: 'Lead', value: 1000, assigned_to: ids.otherRep }))
  await denied(addDoc(collection(rep, 'deals'), { title: 'Negative', stage: 'Lead', value: -5, assigned_to: ids.rep }))
})

/* ---------- Milestones ---------- */

const milestone = (dealId, overrides = {}) => ({
  deal_id: dealId, name: 'Downpayment', percentage: 30, amount: 60000, due_date: '2026-12-15',
  status: 'Pending', invoice_id: null, assigned_to: ids.rep, ...overrides,
})

test('milestones can only be scheduled on closed-won deals', async () => {
  await allowed(addDoc(collection(rep, 'milestones'), milestone('won-deal')))
  await denied(addDoc(collection(rep, 'milestones'), milestone('rep-deal')))
})

test('a new milestone cannot start as Invoiced or Paid, or exceed 100%', async () => {
  await denied(addDoc(collection(rep, 'milestones'), milestone('won-deal', { status: 'Paid' })))
  await denied(addDoc(collection(rep, 'milestones'), milestone('won-deal', { percentage: 120 })))
})

test('sales reps cannot mark a milestone Paid', async () => {
  await seed('milestones/m1', milestone('won-deal', { status: 'Ready to Invoice' }))
  await allowed(updateDoc(doc(rep, 'milestones/m1'), { status: 'Pending' }))
  await denied(updateDoc(doc(rep, 'milestones/m1'), { status: 'Paid' }))
})

/* ---------- Invoices ---------- */

const invoice = (status, overrides = {}) => ({
  invoice_number: '2026-11-001', amount: 60000, status, deal_id: 'won-deal', milestone_id: 'm1',
  assigned_to: ids.rep, issued_by_uid: ids.rep, ...overrides,
})

test('sales reps cannot mark an invoice Paid; admins can', async () => {
  await seed('invoices/inv1', invoice('Sent'))
  await denied(updateDoc(doc(rep, 'invoices/inv1'), { status: 'Paid' }))
  await allowed(updateDoc(doc(admin, 'invoices/inv1'), { status: 'Paid', payment_reference: 'OR-1182' }))
})

test('sales reps can mark their own draft as sent, and nothing else', async () => {
  await seed('invoices/draft', invoice('Draft'))
  await denied(updateDoc(doc(rep, 'invoices/draft'), { status: 'Sent', amount: 1 }))
  await allowed(updateDoc(doc(rep, 'invoices/draft'), { status: 'Sent' }))
})

test('paid invoices are locked, even for admins', async () => {
  await seed('invoices/paid', invoice('Paid'))
  await denied(updateDoc(doc(admin, 'invoices/paid'), { status: 'Void' }))
})

test("sales reps cannot see another rep's invoices", async () => {
  await seed('invoices/theirs', invoice('Sent', { assigned_to: ids.otherRep }))
  await denied(getDoc(doc(rep, 'invoices/theirs')))
  await allowed(getDoc(doc(otherRep, 'invoices/theirs')))
})

/* ---------- Invoice number counter ---------- */

test('the invoice counter can only go up by exactly one', async () => {
  await allowed(setDoc(doc(rep, 'counters/invoices_2026'), { prefix: '2026-11-', last_sequence: 1 }))
  await denied(setDoc(doc(rep, 'counters/invoices_2026'), { prefix: '2026-11-', last_sequence: 5 }))
  await allowed(setDoc(doc(rep, 'counters/invoices_2026'), { prefix: '2026-11-', last_sequence: 2 }))
  await denied(setDoc(doc(rep, 'counters/invoices_2026'), { prefix: '2026-11-', last_sequence: 1 }))
})

/* ---------- Everything else ---------- */

test('collections outside the CRM are closed', async () => {
  await denied(getDocs(collection(admin, 'secrets')))
  await denied(setDoc(doc(admin, 'secrets/x'), { value: 1 }))
})

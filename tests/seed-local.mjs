// Fills the local emulators with test accounts and sample records, for `npm run dev:local`.
// Run it while the emulators are running: `npm run seed:local`. Local test data only.

import { createUser, seed, PASSWORD } from './emulator.mjs'

const adminId = await createUser('admin@eacomm.test', { role: 'admin', name: 'Admin' })
const repId = await createUser('rep@eacomm.test', { name: 'Test Rep' })

await seed('clients/test-company', {
  company_name: 'Test Company Inc.', industry: 'Software', tin: '123-456-789-000',
  address: '12F Ayala Tower, 6750 Ayala Ave., San Lorenzo, Makati City, Philippines',
  address_street: '12F Ayala Tower, 6750 Ayala Ave.', address_barangay: 'San Lorenzo', address_city: 'Makati City', address_country: 'Philippines',
  owner_uid: adminId, archived: false, total_billed_php: 40000,
  contacts: [
    { id: 'c1', name: 'Maria Santos', position: 'IT Manager', email: 'maria@testco.test', phone: '+63 917 000 0001', is_primary: true },
    { id: 'c2', name: 'Paolo Reyes', position: 'Finance Officer', email: 'paolo@testco.test', phone: '', is_primary: false },
  ],
  primary_contact: 'Maria Santos', email: 'maria@testco.test', phone: '+63 917 000 0001',
})
await seed('deals/website', { title: 'Website Development', client_id: 'test-company', client_name: 'Test Company Inc.', value: 100000, stage: 'Closed Won', probability: 100, expected_close: '2026-12-31', closed_at: new Date(), assigned_to: repId, assignee_name: 'Test Rep' })
await seed('deals/erp', { title: 'ERP Integration', client_id: 'test-company', client_name: 'Test Company Inc.', value: 240000, stage: 'Proposal Sent', probability: 60, expected_close: '2027-01-15', assigned_to: repId, assignee_name: 'Test Rep' })
await seed('deals/export', { title: 'Export Portal (USD)', client_id: 'test-company', client_name: 'Test Company Inc.', value: 50000, currency: 'USD', stage: 'Closed Won', probability: 100, expected_close: '2026-11-28', closed_at: new Date(), assigned_to: adminId, assignee_name: 'Admin' })
await seed('milestones/export-dp', { deal_id: 'export', deal_title: 'Export Portal (USD)', client_id: 'test-company', client_name: 'Test Company Inc.', assigned_to: adminId, name: 'Downpayment', description: 'Upon signing of the contract', percentage: 30, amount: 15000, currency: 'USD', due_date: '2026-12-05', status: 'Ready to Invoice', invoice_id: null })
await seed('milestones/export-mid', { deal_id: 'export', deal_title: 'Export Portal (USD)', client_id: 'test-company', client_name: 'Test Company Inc.', assigned_to: adminId, name: 'User acceptance testing', description: 'After the client signs off on UAT', percentage: 40, amount: 20000, currency: 'USD', due_date: '2026-12-20', status: 'Ready to Invoice', invoice_id: null })
await seed('milestones/export-end', { deal_id: 'export', deal_title: 'Export Portal (USD)', client_id: 'test-company', client_name: 'Test Company Inc.', assigned_to: adminId, name: 'Turnover', description: 'Go-live and handover', percentage: 30, amount: 15000, currency: 'USD', due_date: '2027-01-15', status: 'Pending', invoice_id: null })
await seed('invites/new.rep@gmail.com', { email: 'new.rep@gmail.com', full_name: 'New Rep', role: 'sales_rep', invited_by: adminId, created_at: new Date() })
await seed('deals/support', { title: 'Support Retainer', client_id: 'test-company', client_name: 'Test Company Inc.', value: 50000, stage: 'Qualified', probability: 20, expected_close: '2026-12-10', assigned_to: adminId, assignee_name: 'Admin' })

console.log(`Seeded the local emulators. Sign in at the dev:local URL with:
  admin@eacomm.test  (administrator)
  rep@eacomm.test    (sales representative)
  password for both: ${PASSWORD}
After the password, open the sign-in link: the Auth emulator prints it in the emulator log
(or see http://127.0.0.1:4000/auth), since local mode sends no real email.`)

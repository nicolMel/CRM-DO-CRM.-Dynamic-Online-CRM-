// Fills the local emulators with test accounts and sample records, for `npm run dev:local`.
// Run it while the emulators are running: `npm run seed:local`. Local test data only.

import { createUser, seed, PASSWORD } from './emulator.mjs'

const adminId = await createUser('admin@eacomm.test', { role: 'admin', name: 'Admin' })
const repId = await createUser('rep@eacomm.test', { name: 'Test Rep' })

await seed('clients/test-company', {
  company_name: 'Test Company Inc.', industry: 'Software', address: 'Makati City', tin: '123-456-789-000',
  owner_uid: adminId, archived: false, total_billed_php: 40000,
  contacts: [
    { id: 'c1', name: 'Maria Santos', position: 'IT Manager', email: 'maria@testco.test', phone: '+63 917 000 0001', is_primary: true },
    { id: 'c2', name: 'Paolo Reyes', position: 'Finance Officer', email: 'paolo@testco.test', phone: '', is_primary: false },
  ],
  primary_contact: 'Maria Santos', email: 'maria@testco.test', phone: '+63 917 000 0001',
})
await seed('deals/website', { title: 'Website Development', client_id: 'test-company', client_name: 'Test Company Inc.', value: 100000, stage: 'Closed Won', probability: 100, expected_close: '2026-12-31', closed_at: new Date(), assigned_to: repId, assignee_name: 'Test Rep' })
await seed('deals/erp', { title: 'ERP Integration', client_id: 'test-company', client_name: 'Test Company Inc.', value: 240000, stage: 'Proposal Sent', probability: 60, expected_close: '2027-01-15', assigned_to: repId, assignee_name: 'Test Rep' })
await seed('deals/support', { title: 'Support Retainer', client_id: 'test-company', client_name: 'Test Company Inc.', value: 50000, stage: 'Qualified', probability: 20, expected_close: '2026-12-10', assigned_to: adminId, assignee_name: 'Admin' })

console.log(`Seeded the local emulators. Sign in at the dev:local URL with:
  admin@eacomm.test  (administrator)
  rep@eacomm.test    (sales representative)
  password for both: ${PASSWORD}`)

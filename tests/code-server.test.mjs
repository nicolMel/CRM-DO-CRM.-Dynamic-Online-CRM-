// Tests for the sign-in code server's logic (server/codes.mjs) against the local emulators.
// Run with `npm run test:rules`, which sets the emulator addresses for Firebase's admin library.
// Needs the server's packages: `npm install --prefix server`.

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { doc, getDoc } from 'firebase/firestore'
import { getAuth as clientAuth } from 'firebase/auth'
import { resetEmulators, createUser, clientFor, closeClients, seed, PROJECT } from './emulator.mjs'
import { createCodeService, CODE_TTL_MS, MAX_ATTEMPTS } from '../server/codes.mjs'

// firebase-admin is installed for the server only, so load it from there.
const fromServer = createRequire(new URL('../server/package.json', import.meta.url))
const load = name => import(pathToFileURL(fromServer.resolve(name)).href)
const { initializeApp, deleteApp } = await load('firebase-admin/app')
const { getAuth } = await load('firebase-admin/auth')
const { getFirestore } = await load('firebase-admin/firestore')

const admin = initializeApp({ projectId: PROJECT }, 'code-server-test')
const sent = []
let clock = Date.now()
const codes = createCodeService({
  auth: getAuth(admin), db: getFirestore(admin), secret: 'test-secret-for-codes-123',
  sendMail: async message => { sent.push(message) }, now: () => clock,
})
const lastCode = () => sent.at(-1).code
const expectError = async (promise, status, pattern) => {
  await assert.rejects(promise, error => error.status === status && pattern.test(error.message), `expected ${status} ${pattern}`)
}

let rep
before(async () => {
  await resetEmulators()
  rep = await createUser('rep@eacomm.test', { name: 'Rep One' })
  await createUser('former@eacomm.test', { active: false })
  await seed('clients/acme', { company_name: 'Acme Corp', owner_uid: rep, archived: false, total_billed_php: 0 })
})
after(async () => { await closeClients(); await deleteApp(admin); await resetEmulators() })

test('a code is emailed, stored only as a hash, and a wrong code counts down the tries', async () => {
  const session = { uid: rep, email: 'rep@eacomm.test', auth_time: 1000 }
  await codes.send(session)
  assert.match(lastCode(), /^\d{6}$/)
  assert.equal(sent.at(-1).to, 'rep@eacomm.test')
  const stored = (await getFirestore(admin).doc(`email_codes/${rep}`).get()).data()
  assert.ok(!JSON.stringify(stored).includes(lastCode()), 'the plain code must not be stored')

  const wrong = lastCode() === '000000' ? '111111' : '000000'
  await expectError(codes.verify(session, wrong), 400, new RegExp(`${MAX_ATTEMPTS - 1} tries left`))
  await expectError(codes.verify(session, '12ab'), 400, /6-digit/)
  await expectError(codes.send(session), 429, /just sent/)
})

test('the right code marks only that sign-in session as verified', async () => {
  clock += 60_000
  const session = { uid: rep, email: 'rep@eacomm.test', auth_time: 2000 }
  await codes.send(session)
  await expectError(codes.verify({ ...session, auth_time: 1999 }, lastCode()), 400, /earlier sign-in/)
  assert.deepEqual(await codes.verify(session, lastCode()), { verified: true })
  assert.equal((await getAuth(admin).getUser(rep)).customClaims.code_auth_time, 2000)
  await expectError(codes.verify(session, lastCode()), 400, /no active code/)
})

test('codes expire, and too many wrong tries end the code', async () => {
  clock += 60_000
  const session = { uid: rep, email: 'rep@eacomm.test', auth_time: 3000 }
  await codes.send(session)
  clock += CODE_TTL_MS + 1
  await expectError(codes.verify(session, lastCode()), 400, /expired/)

  clock += 60_000
  await codes.send(session)
  const wrong = lastCode() === '000000' ? '111111' : '000000'
  for (let i = 0; i < MAX_ATTEMPTS - 1; i++) await expectError(codes.verify(session, wrong), 400, /Wrong code/)
  await expectError(codes.verify(session, wrong), 400, /Ask for a new one/)
  await expectError(codes.verify(session, lastCode()), 400, /no active code/)
})

test('inactive or unknown accounts get no code', async () => {
  const former = (await getAuth(admin).getUserByEmail('former@eacomm.test')).uid
  await expectError(codes.send({ uid: former, email: 'former@eacomm.test', auth_time: 1 }), 403, /cannot sign in/)
  await expectError(codes.send({ uid: 'nobody', email: 'nobody@eacomm.test', auth_time: 1 }), 403, /cannot sign in/)
})

test('a real sign-in can read CRM data only after its own code is confirmed', async () => {
  clock += 60_000
  const db = await clientFor('rep@eacomm.test', { codeVerified: false })
  const user = clientAuth(db.app).currentUser
  await assert.rejects(getDoc(doc(db, 'clients/acme')), error => error.code === 'permission-denied')

  const decoded = await getAuth(admin).verifyIdToken(await user.getIdToken())
  await codes.send(decoded)
  await codes.verify(decoded, lastCode())
  await user.getIdToken(true)
  assert.equal((await getDoc(doc(db, 'clients/acme'))).data().company_name, 'Acme Corp')
})

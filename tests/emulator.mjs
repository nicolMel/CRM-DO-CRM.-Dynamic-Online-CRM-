// Helpers for talking to the local Firebase emulators (Auth on 9099, Firestore on 8085).
// Everything runs under the demo-crm project, which Firebase never connects to a real database.

import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, setLogLevel } from 'firebase/firestore'

// Denied writes are expected in the rules tests; keep the SDK from logging each one.
setLogLevel('silent')

export const PROJECT = 'demo-crm'
const FIRESTORE = `http://127.0.0.1:8085`
const AUTH = `http://127.0.0.1:9099`
const DOCS = `${FIRESTORE}/v1/projects/${PROJECT}/databases/(default)/documents`
export const PASSWORD = 'test-password-123'

/* ---------- Firestore REST encoding, for seeding data as an admin would ---------- */

function toValue(value) {
  if (value === null || value === undefined) return { nullValue: null }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value }
  if (typeof value === 'string') return { stringValue: value }
  if (value instanceof Date) return { timestampValue: value.toISOString() }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } }
  return { mapValue: { fields: toFields(value) } }
}
const toFields = object => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, toValue(value)]))

/** Writes a document directly, bypassing security rules ("owner" access in the emulator). */
export async function seed(path, data) {
  const response = await fetch(`${DOCS}/${path}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFields(data) }),
  })
  if (!response.ok) throw new Error(`Seeding ${path} failed: ${response.status} ${await response.text()}`)
}

/** Removes every document and every account, so each test starts clean. */
export async function resetEmulators() {
  await fetch(`${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' })
}

/** Creates an Auth account and returns its uid. `verified` marks the email as confirmed (as Google does). */
export async function createAccount(email, { verified = false } = {}) {
  const response = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(`Creating ${email} failed: ${JSON.stringify(body)}`)
  if (verified) {
    const update = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
      method: 'POST',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ localId: body.localId, emailVerified: true }),
    })
    if (!update.ok) throw new Error(`Verifying ${email} failed: ${await update.text()}`)
  }
  return body.localId
}

/* ---------- Signed-in clients ---------- */

const apps = []
let count = 0

/**
 * Marks the current sign-in session as having passed the emailed-code step, the way the code
 * server does (custom claim code_auth_time = the session's auth_time), then refreshes the token.
 */
export async function passCodeStep(auth) {
  const user = auth.currentUser
  const { claims } = await user.getIdTokenResult()
  const response = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ localId: user.uid, customAttributes: JSON.stringify({ code_auth_time: Number(claims.auth_time) }) }),
  })
  if (!response.ok) throw new Error(`Marking the code step failed: ${await response.text()}`)
  await user.getIdToken(true)
}

/**
 * A Firestore client signed in as `email` (or signed out when email is null). By default the
 * session has passed the code step; pass { codeVerified: false } for one that has not.
 */
export async function clientFor(email, { codeVerified = true } = {}) {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo-key', authDomain: `${PROJECT}.firebaseapp.com` }, `test-${++count}`)
  apps.push(app)
  const auth = getAuth(app)
  connectAuthEmulator(auth, AUTH, { disableWarnings: true })
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 8085)
  if (email) {
    await signInWithEmailAndPassword(auth, email, PASSWORD)
    if (codeVerified) await passCodeStep(auth)
  }
  return db
}

export async function closeClients() {
  await Promise.all(apps.splice(0).map(app => deleteApp(app)))
}

/** Creates an account plus its users/{uid} profile, the way an administrator sets people up. */
export async function createUser(email, { role = 'sales_rep', active = true, name = email.split('@')[0] } = {}) {
  const uid = await createAccount(email)
  await seed(`users/${uid}`, { full_name: name, email, role, is_active: active })
  return uid
}

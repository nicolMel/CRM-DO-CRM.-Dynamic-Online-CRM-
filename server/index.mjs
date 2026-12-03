// EACOMM CRM sign-in code server, for Render (or any Node host).
//
//   GET  /health        wakes the server (Render's free plan sleeps when idle)
//   POST /code/send     emails a new 6-digit code          (Authorization: Bearer <Firebase ID token>)
//   POST /code/verify   { "code": "123456" } checks it     (Authorization: Bearer <Firebase ID token>)
//
// Settings (Render → Environment). Never commit these values.
//   FIREBASE_SERVICE_ACCOUNT  the Firebase service account JSON (the whole file's contents)
//   CODE_SECRET               a long random string used to hash codes
//   GMAIL_USER                the Gmail address that sends the codes
//   GMAIL_CLIENT_ID           Google Cloud OAuth client (Desktop app) for the Gmail API
//   GMAIL_CLIENT_SECRET       that client's secret
//   GMAIL_REFRESH_TOKEN       made once with `npm run gmail-token` in this folder
//                             The Gmail API works over HTTPS, which Render's free plan allows.
//   GMAIL_APP_PASSWORD        instead of the three above, on hosts that allow outgoing SMTP.
//                             Render's free plan blocks SMTP ports, so this times out there.
//   ALLOWED_ORIGINS           comma-separated sites allowed to call this server
//                             e.g. https://crm-eacomm.web.app,https://crm-eacomm.firebaseapp.com
//
// Local mode: with FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST set (see
// `npm run code-server:local` in the main app), it uses the emulators and, unless Gmail settings
// are given, prints each code here instead of emailing it.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { initializeApp, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import nodemailer from 'nodemailer'
import { CodeError, codeEmail, createCodeService } from './codes.mjs'
import { createGmailApiSender } from './gmail.mjs'

const env = process.env
const local = Boolean(env.FIRESTORE_EMULATOR_HOST && env.FIREBASE_AUTH_EMULATOR_HOST)

const app = local
  ? initializeApp({ projectId: env.GCLOUD_PROJECT || 'demo-crm' })
  : initializeApp({ credential: cert(JSON.parse(required('FIREBASE_SERVICE_ACCOUNT'))) })

const secret = env.CODE_SECRET || (local ? randomBytes(24).toString('hex') : required('CODE_SECRET'))
const allowed = new Set((env.ALLOWED_ORIGINS || (local ? 'http://localhost:5173,http://localhost:5174' : required('ALLOWED_ORIGINS')))
  .split(',').map(origin => origin.trim().replace(/\/$/, '')).filter(Boolean))

let sendMail
if (env.GMAIL_REFRESH_TOKEN) {
  const send = createGmailApiSender({
    user: required('GMAIL_USER'),
    clientId: required('GMAIL_CLIENT_ID'),
    clientSecret: required('GMAIL_CLIENT_SECRET'),
    refreshToken: env.GMAIL_REFRESH_TOKEN,
  })
  sendMail = async ({ to, code, name }) => send({ to, ...codeEmail({ code, name }) })
} else if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) {
  // Gmail SMTP: only for hosts that allow outgoing SMTP (Render's free plan does not).
  const transport = nodemailer.createTransport({ service: 'gmail', auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD } })
  sendMail = async ({ to, code, name }) => {
    const message = codeEmail({ code, name })
    await transport.sendMail({ from: `"EACOMM CRM" <${env.GMAIL_USER}>`, to, ...message })
  }
} else if (local) {
  sendMail = async ({ to, code }) => console.log(`[local] sign-in code for ${to}: ${code}`)
} else {
  required('GMAIL_REFRESH_TOKEN')
}

const codes = createCodeService({ auth: getAuth(app), db: getFirestore(app), sendMail, secret })

// A small per-address limit on top of the per-account limits in codes.mjs.
const hits = new Map()
function tooMany(ip) {
  const minute = Math.floor(Date.now() / 60000)
  const key = `${ip}:${minute}`
  const count = (hits.get(key) ?? 0) + 1
  hits.set(key, count)
  if (hits.size > 5000) hits.clear()
  return count > 20
}

function required(name) {
  if (!env[name]) {
    console.error(`Missing the ${name} setting. See the comment at the top of server/index.mjs.`)
    process.exit(1)
  }
  return env[name]
}

function reply(response, status, body, origin) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  if (origin && allowed.has(origin)) {
    Object.assign(headers, {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    })
  }
  response.writeHead(status, headers)
  response.end(body === null ? '' : JSON.stringify(body))
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    request.on('data', chunk => {
      size += chunk.length
      if (size > 2048) { reject(new CodeError(413, 'Request too large.')); request.destroy() }
      else chunks.push(chunk)
    })
    request.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}) }
      catch { reject(new CodeError(400, 'Invalid request.')) }
    })
    request.on('error', reject)
  })
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin?.replace(/\/$/, '')
  const path = new URL(request.url, 'http://localhost').pathname
  try {
    if (request.method === 'OPTIONS') return reply(response, 204, null, origin)
    if (request.method === 'GET' && (path === '/health' || path === '/')) return reply(response, 200, { ok: true }, origin)
    if (request.method !== 'POST' || !['/code/send', '/code/verify'].includes(path)) throw new CodeError(404, 'Not found.')
    if (origin && !allowed.has(origin)) throw new CodeError(403, 'This site is not allowed to use the sign-in code service.')
    const ip = request.headers['x-forwarded-for']?.split(',')[0].trim() || request.socket.remoteAddress
    if (tooMany(ip)) throw new CodeError(429, 'Too many requests. Wait a minute and try again.')

    const token = request.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
    if (!token) throw new CodeError(401, 'Sign in first.')
    let decoded
    try { decoded = await getAuth(app).verifyIdToken(token) }
    catch { throw new CodeError(401, 'Your sign-in has expired. Sign in again.') }

    const body = await readBody(request)
    const result = path === '/code/send' ? await codes.send(decoded) : await codes.verify(decoded, body.code)
    return reply(response, 200, result, origin)
  } catch (error) {
    const status = error instanceof CodeError ? error.status : 500
    if (status === 500) console.error(error)
    return reply(response, status, { error: status === 500 ? 'Something went wrong. Try again.' : error.message }, origin)
  }
})

const port = Number(env.PORT) || 8787
server.listen(port, () => console.log(`Sign-in code server on port ${port}${local ? ' (local emulators)' : ''}`))

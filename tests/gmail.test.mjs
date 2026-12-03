// Tests for server/gmail.mjs (sending codes through the Gmail API) with a fake Google, so no
// network or emulator is needed. Needs the server's packages: `npm install --prefix server`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGmailApiSender } from '../server/gmail.mjs'

function fakeGoogle({ tokenError } = {}) {
  const calls = []
  const fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    if (String(url).includes('oauth2.googleapis.com/token')) {
      if (tokenError) return Response.json({ error: tokenError }, { status: 400 })
      return Response.json({ access_token: `token-${calls.length}`, expires_in: 3600 })
    }
    return Response.json({ id: 'sent-1' })
  }
  return { calls, fetch }
}

const settings = { user: 'crm@eacomm.test', clientId: 'client-id', clientSecret: 'client-secret', refreshToken: 'refresh-1' }
const message = { to: 'rep@eacomm.test', subject: '123 456 is your EACOMM CRM sign-in code', text: 'Your code is 123 456.', html: '<p>123 456</p>' }

test('a code email goes to the Gmail API as a full message from the CRM account', async () => {
  const google = fakeGoogle()
  const send = createGmailApiSender({ ...settings, fetch: google.fetch })
  await send(message)

  const [token, sent] = google.calls
  const form = new URLSearchParams(token.init.body)
  assert.equal(form.get('grant_type'), 'refresh_token')
  assert.equal(form.get('refresh_token'), 'refresh-1')
  assert.match(sent.url, /gmail\/v1\/users\/me\/messages\/send$/)
  assert.equal(sent.init.headers.Authorization, 'Bearer token-1')

  const raw = Buffer.from(JSON.parse(sent.init.body).raw, 'base64url').toString()
  assert.match(raw, /^From: EACOMM CRM <crm@eacomm\.test>/m)
  assert.match(raw, /^To: rep@eacomm\.test/m)
  assert.match(raw, /^Subject: 123 456 is your EACOMM CRM sign-in code/m)
  assert.match(raw, /multipart\/alternative/)
  assert.match(raw, /Your code is 123 456\./)
})

test('the access token is reused until it nearly expires', async () => {
  let clock = 0
  const google = fakeGoogle()
  const send = createGmailApiSender({ ...settings, fetch: google.fetch, now: () => clock })
  await send(message)
  await send(message)
  assert.equal(google.calls.filter(call => call.url.includes('/token')).length, 1)
  clock += 3600 * 1000
  await send(message)
  assert.equal(google.calls.filter(call => call.url.includes('/token')).length, 2)
})

test('a revoked refresh token gives a clear error and sends nothing', async () => {
  const google = fakeGoogle({ tokenError: 'invalid_grant' })
  const send = createGmailApiSender({ ...settings, fetch: google.fetch })
  await assert.rejects(send(message), /invalid_grant.*GMAIL_REFRESH_TOKEN/)
  assert.equal(google.calls.some(call => call.url.includes('/send')), false)
})

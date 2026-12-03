// Sends email through the Gmail API over HTTPS. Render's free plan blocks the SMTP ports Gmail
// normally uses, but allows HTTPS, so the codes still come straight from the CRM's Gmail.
//
// Needs an OAuth client (Google Cloud console) and a refresh token for the Gmail account, made
// once with `npm run gmail-token` in this folder (see gmail-token.mjs).
import nodemailer from 'nodemailer'

export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send'

/**
 * @param {{ user: string, clientId: string, clientSecret: string, refreshToken: string,
 *           fetch?: typeof fetch, now?: () => number }} options
 * @returns {(message: { to: string, subject: string, text: string, html: string }) => Promise<void>}
 */
export function createGmailApiSender({ user, clientId, clientSecret, refreshToken, fetch = globalThis.fetch, now = () => Date.now() }) {
  // Builds the raw email (headers, plain text and HTML parts) without sending it.
  const composer = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'windows' })
  let cached = { token: '', expiresAt: 0 }

  async function accessToken() {
    if (cached.token && now() < cached.expiresAt - 60_000) return cached.token
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }),
      signal: AbortSignal.timeout(15000),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !result.access_token) {
      // invalid_grant: the refresh token was revoked or expired (an OAuth app left in "Testing"
      // loses its tokens after 7 days). Run `npm run gmail-token` again.
      throw new Error(`Google refused the Gmail sign-in (${result.error || response.status}). Make a new GMAIL_REFRESH_TOKEN.`)
    }
    cached = { token: result.access_token, expiresAt: now() + Number(result.expires_in || 3600) * 1000 }
    return cached.token
  }

  return async function send({ to, subject, text, html }) {
    const { message } = await composer.sendMail({ from: `"EACOMM CRM" <${user}>`, to, subject, text, html })
    const response = await fetch(SEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: message.toString('base64url') }),
      signal: AbortSignal.timeout(15000),
    })
    if (response.status === 401) cached = { token: '', expiresAt: 0 }
    if (!response.ok) throw new Error(`Gmail answered ${response.status}: ${(await response.text()).slice(0, 300)}`)
  }
}

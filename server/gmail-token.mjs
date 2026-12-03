// One-time setup: makes the GMAIL_REFRESH_TOKEN that lets the code server send email as the
// CRM's Gmail account through the Gmail API. Run it on your own computer, in this folder:
//
//   npm run gmail-token
//
// It asks for the OAuth client ID and secret (Google Cloud console → APIs & Services →
// Credentials → your "Desktop app" client), opens Google's sign-in page, and after you sign in
// with the CRM's Gmail and click Allow, prints the refresh token. Paste it into Render
// (GMAIL_REFRESH_TOKEN) and nowhere else. Never commit it.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { exec } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { GMAIL_SEND_SCOPE } from './gmail.mjs'

const ask = createInterface({ input: process.stdin, output: process.stdout })
const clientId = (process.env.GMAIL_CLIENT_ID || await ask.question('OAuth client ID: ')).trim()
const clientSecret = (process.env.GMAIL_CLIENT_SECRET || await ask.question('OAuth client secret: ')).trim()
ask.close()
if (!clientId || !clientSecret) {
  console.error('Both the client ID and the client secret are needed.')
  process.exit(1)
}

const state = randomBytes(16).toString('hex')
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1')
  if (url.pathname !== '/') { response.writeHead(404).end(); return }
  const finish = (status, text) => {
    response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text)
    server.close()
  }
  if (url.searchParams.get('state') !== state) return finish(400, 'This sign-in did not come from the setup script. Run it again.')
  if (url.searchParams.get('error')) {
    console.error(`\nGoogle said: ${url.searchParams.get('error')}. Run the script again.`)
    return finish(400, 'Sign-in was cancelled. You can close this tab.')
  }

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: url.searchParams.get('code') ?? '', client_id: clientId, client_secret: clientSecret,
      redirect_uri: redirectUri, grant_type: 'authorization_code',
    }),
  })
  const result = await tokenResponse.json().catch(() => ({}))
  if (!result.refresh_token) {
    console.error('\nGoogle did not return a refresh token:', result.error_description || result.error || tokenResponse.status)
    return finish(500, 'Something went wrong. Look at the terminal.')
  }
  console.log('\nDone. Put this in Render as GMAIL_REFRESH_TOKEN (and nowhere else):\n')
  console.log(result.refresh_token)
  console.log('\nAlso set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, and GMAIL_USER (the Gmail you just signed in with).')
  finish(200, 'Done. Go back to the terminal and copy the token. You can close this tab.')
})

let redirectUri = ''
server.listen(0, '127.0.0.1', () => {
  redirectUri = `http://127.0.0.1:${server.address().port}`
  const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: GMAIL_SEND_SCOPE,
    access_type: 'offline', prompt: 'consent', state,
  })
  console.log('\nSign in with the CRM\'s Gmail account in the browser and click Allow.')
  console.log('If the browser does not open, copy this address into it:\n')
  console.log(authUrl + '\n')
  const opener = process.platform === 'win32' ? `start "" "${authUrl}"` : process.platform === 'darwin' ? `open "${authUrl}"` : `xdg-open "${authUrl}"`
  exec(opener, () => {})
})

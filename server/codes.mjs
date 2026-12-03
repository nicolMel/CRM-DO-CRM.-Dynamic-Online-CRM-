// Sign-in codes: the second step after a password or Google sign-in.
//
// A 6-digit code is created here (never in the browser), stored only as a keyed hash, emailed
// to the account's address, and checked here. A correct code marks the sign-in session as
// verified with a custom claim, `code_auth_time`, equal to the session's `auth_time`. The
// Firestore rules accept only tokens whose claim matches their own auth_time, so every new
// sign-in needs a new code and skipping the screen gets nobody in.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'

export const CODE_TTL_MS = 10 * 60 * 1000
export const RESEND_WAIT_MS = 30 * 1000
export const MAX_ATTEMPTS = 5

export class CodeError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/**
 * @param {{ auth: import('firebase-admin/auth').Auth, db: import('firebase-admin/firestore').Firestore,
 *           sendMail: (message: { to: string, code: string, name: string }) => Promise<void>,
 *           secret: string, now?: () => number }} options
 */
export function createCodeService({ auth, db, sendMail, secret, now = () => Date.now() }) {
  if (!secret || secret.length < 16) throw new Error('CODE_SECRET must be at least 16 characters.')
  const digest = (uid, code) => createHmac('sha256', secret).update(`${uid}:${code}`).digest()
  const codeRef = uid => db.doc(`email_codes/${uid}`)

  /** Creates a code for this sign-in session and emails it. `decoded` is the verified ID token. */
  async function send(decoded) {
    const { uid, email, auth_time: authTime } = decoded
    if (!email) throw new CodeError(400, 'This account has no email address to send a code to.')
    const profile = await db.doc(`users/${uid}`).get()
    if (!profile.exists || profile.get('is_active') !== true) throw new CodeError(403, 'This account cannot sign in to the CRM.')

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    await db.runTransaction(async transaction => {
      const existing = await transaction.get(codeRef(uid))
      if (existing.exists && now() - existing.get('sent_at') < RESEND_WAIT_MS) {
        throw new CodeError(429, 'A code was just sent. Wait a few seconds before asking for another.')
      }
      transaction.set(codeRef(uid), {
        hash: digest(uid, code).toString('hex'),
        auth_time: authTime,
        sent_at: now(),
        expires_at: now() + CODE_TTL_MS,
        attempts: 0,
      })
    })
    try {
      await sendMail({ to: email, code, name: profile.get('full_name') || '' })
    } catch (error) {
      await codeRef(uid).delete().catch(() => {})
      console.error('Sending the code email failed:', error.message)
      throw new CodeError(502, 'The code email could not be sent. Try again in a moment.')
    }
    return { sentTo: email }
  }

  /** Checks a code for this sign-in session; when right, marks the session verified. */
  async function verify(decoded, rawCode) {
    const { uid, auth_time: authTime } = decoded
    const code = String(rawCode ?? '').replace(/\s/g, '')
    if (!/^\d{6}$/.test(code)) throw new CodeError(400, 'Enter the 6-digit code from the email.')

    // The transaction returns a problem instead of throwing it: throwing would roll back the
    // writes that must stick (counting a wrong try, clearing a used-up or expired code).
    const problem = await db.runTransaction(async transaction => {
      const snapshot = await transaction.get(codeRef(uid))
      if (!snapshot.exists) return [400, 'There is no active code. Ask for a new one.']
      const record = snapshot.data()
      if (record.auth_time !== authTime) return [400, 'That code was for an earlier sign-in. Ask for a new one.']
      if (record.expires_at < now()) {
        transaction.delete(snapshot.ref)
        return [400, 'That code has expired. Ask for a new one.']
      }
      if (record.attempts >= MAX_ATTEMPTS) {
        transaction.delete(snapshot.ref)
        return [429, 'Too many wrong tries. Ask for a new code.']
      }
      const expected = Buffer.from(record.hash, 'hex')
      const given = digest(uid, code)
      if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
        const left = MAX_ATTEMPTS - record.attempts - 1
        if (left <= 0) transaction.delete(snapshot.ref)
        else transaction.update(snapshot.ref, { attempts: record.attempts + 1 })
        return [400, left <= 0 ? 'Wrong code. Ask for a new one.' : `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.`]
      }
      transaction.delete(snapshot.ref)
      return null
    })
    if (problem) throw new CodeError(...problem)

    const user = await auth.getUser(uid)
    await auth.setCustomUserClaims(uid, { ...(user.customClaims ?? {}), code_auth_time: authTime })
    return { verified: true }
  }

  return { send, verify }
}

/** The plain-text and HTML email for a code. */
export function codeEmail({ code, name }) {
  const greeting = name ? `Hi ${name.split(/\s+/)[0]},` : 'Hi,'
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`
  return {
    subject: `${spaced} is your EACOMM CRM sign-in code`,
    text: `${greeting}\n\nYour EACOMM CRM sign-in code is ${spaced}.\nIt works once and expires in 10 minutes.\n\nIf you did not try to sign in, someone may know your password or have access to your Google account. Change your password and tell your CRM administrator.\n\nEACOMM CRM`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;color:#16231c;max-width:460px">
  <p>${greeting.replace(/[<>&]/g, '')}</p>
  <p>Your EACOMM CRM sign-in code is:</p>
  <p style="font-size:30px;font-weight:700;letter-spacing:6px;margin:14px 0;color:#1f3d1b">${spaced}</p>
  <p>It works once and expires in 10 minutes.</p>
  <p style="color:#5b6b61;font-size:13px">If you did not try to sign in, someone may know your password or have access to your Google account. Change your password and tell your CRM administrator.</p>
  <p style="color:#5b6b61;font-size:13px">EACOMM CRM</p>
</div>`,
  }
}

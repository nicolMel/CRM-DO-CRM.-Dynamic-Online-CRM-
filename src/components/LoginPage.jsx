import { useEffect, useRef, useState } from 'react'
import '../login.css'

const MODULES = [
  { name: 'Clients & Contacts', line: 'Find companies and their primary contacts.', icon: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></> },
  { name: 'Sales Pipeline', line: 'Move deals through each sales stage.', icon: <><path d="M6 5v11" /><path d="M12 5v6" /><path d="M18 5v14" /></> },
  { name: 'Billing Statements', line: 'Issue billing statements and track payments.', icon: <><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" /><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" /><path d="M12 17.5v-11" /></> },
]

const Svg = ({ children, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)

/* Rings in the three colours of the EACOMM globe. The green arcs turn to the selected module. */
function Emblem({ index }) {
  const bars = [14, 26, 18, 34, 22, 40, 20, 30, 16]
  return (
    <svg className="em" viewBox="0 0 400 400" role="img" aria-label="EACOMM emblem">
      <defs><clipPath id="disc"><circle cx="200" cy="200" r="84" /></clipPath></defs>
      <ellipse cx="200" cy="372" rx="120" ry="12" fill="#111111" opacity=".08" />
      <g className="spin-a"><circle cx="200" cy="200" r="158" fill="none" stroke="#d80000" strokeWidth="16" strokeLinecap="round" strokeDasharray="780 213" /></g>
      <circle cx="200" cy="200" r="175" fill="none" stroke="#d80000" strokeOpacity=".35" strokeWidth="2" />
      <g className="spin-b"><circle cx="200" cy="200" r="126" fill="none" stroke="#111111" strokeWidth="12" strokeLinecap="round" strokeDasharray="320 472" /><circle cx="200" cy="200" r="104" fill="none" stroke="#111111" strokeWidth="5" strokeLinecap="round" strokeDasharray="150 503" /></g>
      <g className="turn" style={{ transform: `rotate(${index * 120}deg)` }}>
        <circle cx="200" cy="200" r="142" fill="none" stroke="#40a028" strokeWidth="14" strokeLinecap="round" strokeDasharray="190 702" />
        <circle cx="200" cy="200" r="115" fill="none" stroke="#40a028" strokeWidth="8" strokeLinecap="round" strokeDasharray="110 612" strokeDashoffset="-300" />
      </g>
      <circle cx="200" cy="200" r="84" fill="#f2f4ef" stroke="#dfe3dc" strokeWidth="2" />
      <g clipPath="url(#disc)">
        {[-60, -30, 0, 30, 60].map((v) => <line key={v} x1="110" x2="290" y1={200 + v} y2={200 + v} stroke="#e1e5de" />)}
        {bars.map((h, i) => <rect key={i} x={122 + i * 19} y={282 - h * 1.7} width="13" height={h * 1.7} rx="2" fill={i % 3 === 0 ? '#40a028' : i % 3 === 1 ? '#b8c2b6' : '#111111'} opacity={i % 3 === 1 ? 0.8 : 0.9} />)}
      </g>
    </svg>
  )
}

const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
)

/* Second sign-in step: the 6-digit code emailed to the account. */
function VerifyCard({ step, error, info, busy }) {
  const [code, setCode] = useState('')
  const [wait, setWait] = useState(30)
  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait(seconds => seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])
  const complete = code.length === 6
  function change(value) {
    const digits = value.replace(/\D/g, '').slice(0, 6)
    setCode(digits)
    // Pasting or typing the last digit submits straight away.
    if (digits.length === 6 && !busy) step.onConfirm(digits)
  }
  function resend() {
    setWait(30)
    setCode('')
    step.onResend()
  }
  return (
    <form className="lp-card lp-card-fit" aria-labelledby="verify-title" onSubmit={event => { event.preventDefault(); if (complete) step.onConfirm(code) }}>
      <p className="lp-eyebrow">Step 2 of 2</p>
      <h2 id="verify-title">Enter your code</h2>
      <p className="lp-sub">
        {step.sent ? 'We emailed a 6-digit code to ' : 'Get a 6-digit code sent to '}<b>{step.email}</b>.
        {step.sent && ' It expires in 10 minutes.'}
      </p>
      {step.sending && (
        <p className="lp-sending" role="status">
          <span className="lp-spinner" aria-hidden="true" />
          <span><b>Sending your code…</b> The first one can take up to a minute while the code service wakes up.</span>
        </p>
      )}
      {step.sent ? (
        <>
          <label>Sign-in code
            <span className="lp-field">
              <input className="lp-code" value={code} onChange={event => change(event.target.value)} inputMode="numeric" autoComplete="one-time-code"
                pattern="[0-9]{6}" maxLength={7} placeholder="000000" autoFocus aria-describedby="code-help" disabled={busy} />
            </span>
          </label>
          {error && <p className="lp-error" role="alert">{error}</p>}
          {info && <p className="lp-hint" role="status">{info}</p>}
          <button className="lp-submit" disabled={busy || !complete}>{step.sending ? 'Sending…' : busy ? 'Checking…' : 'Verify and sign in'}</button>
          <p className="lp-help" id="code-help">
            Didn't get it? Check your spam folder, or{' '}
            <button type="button" className="lp-link" onClick={resend} disabled={busy || wait > 0}>{wait > 0 ? `send a new code in ${wait}s` : 'send a new code'}</button>.
          </p>
        </>
      ) : (
        <>
          {error && <p className="lp-error" role="alert">{error}</p>}
          {info && <p className="lp-hint" role="status">{info}</p>}
          <button type="button" className="lp-submit" disabled={busy || step.sending} onClick={resend}>{busy || step.sending ? 'Sending…' : 'Send code'}</button>
        </>
      )}
      <p className="lp-help"><button type="button" className="lp-link" onClick={step.onCancel} disabled={busy}>Use a different account</button></p>
    </form>
  )
}

export default function LoginPage({ email, setEmail, password, setPassword, error, info, busy, onSubmit, onForgot, onGoogle, verifyStep }) {
  const root = useRef(null)
  const [mod, setMod] = useState(0)
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const valid = /^\S+@\S+\.\S+$/.test(email)

  /* The page leans a little toward the cursor. No re-render: only CSS variables change. */
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = root.current
    const onMove = (e) => {
      el.style.setProperty('--px', ((e.clientX / innerWidth) * 2 - 1).toFixed(3))
      el.style.setProperty('--py', ((e.clientY / innerHeight) * 2 - 1).toFixed(3))
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  return (
    <div className="lp" ref={root}>
      <svg className="lp-waves" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M-80 ${620 + i * 22} C 240 ${430 + i * 30}, 560 ${760 - i * 18}, 860 ${560 + i * 14} S 1320 ${300 + i * 26}, 1540 ${420 + i * 20}`} fill="none" stroke="#c9cfc7" strokeOpacity={0.55 - i * 0.07} strokeWidth="1.4" />
        ))}
      </svg>

      <header className="lp-head">
        <div className="lp-brand"><img className="lp-logo" src={`${import.meta.env.BASE_URL}eacomm-mark.png`} alt="" width="40" height="40" />EACOMM<span>.</span><b>CRM</b></div>
      </header>

      <main className="lp-main">
        <section className="lp-left">
          <div className="lp-emblem"><Emblem index={mod} /></div>
          <h1>From first contact to final payment.</h1>
          <p className="lp-lede">Manage client relationships, sales deals, and project billing in one workspace.</p>
          <div className="lp-mods" role="tablist" aria-label="Open after sign-in">
            <small>Open after sign-in</small>
            {MODULES.map((m, i) => (
              <button key={m.name} type="button" role="tab" aria-selected={i === mod} className={i === mod ? 'on' : ''} onClick={() => setMod(i)} onPointerEnter={() => setMod(i)}>
                <Svg>{m.icon}</Svg>
                <span><b>{m.name}</b><em>{m.line}</em></span>
              </button>
            ))}
          </div>
        </section>

        {verifyStep ? <VerifyCard step={verifyStep} error={error} info={info} busy={busy} /> : <form className="lp-card" onSubmit={onSubmit}>
          <p className="lp-eyebrow">Team workspace</p>
          <h2>Welcome back</h2>
          <p className="lp-sub">Sign in with your EACOMM team account.</p>
          <label>Email address
            <span className="lp-field">
              <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" />
              {valid && <i className="ok" aria-label="Looks like a valid email"><Svg size={16}><path d="m5 12 5 5 9-10" /></Svg></i>}
            </span>
          </label>
          <label>Password
            <span className="lp-field">
              <input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyUp={(e) => setCaps(e.getModifierState?.('CapsLock') || false)} onBlur={() => setCaps(false)} required placeholder="Enter your password" />
              <button type="button" className="eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                <Svg>{show ? <><path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c6.5 0 10 8 10 8a13.2 13.2 0 0 1-1.67 2.68" /><path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3.5 8 10 8a9.7 9.7 0 0 0 5.39-1.61" /><path d="M2 2l20 20" /></> : <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>}</Svg>
              </button>
            </span>
          </label>
          {caps && <p className="lp-hint">Caps Lock is on.</p>}
          {error && <p className="lp-error" role="alert">{error}</p>}
          {info && <p className="lp-hint" role="status">{info}</p>}
          <button className="lp-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          {onForgot && <p className="lp-help"><button type="button" className="lp-link" onClick={onForgot} disabled={busy}>Forgot password?</button></p>}
          {onGoogle && (
            <>
              <div className="lp-or" role="separator"><span>or</span></div>
              <button type="button" className="lp-google" onClick={onGoogle} disabled={busy}><GoogleMark /> Sign in with Google</button>
            </>
          )}
          <p className="lp-help">Need access? Contact your CRM administrator.</p>
        </form>}
      </main>

      <footer className="lp-foot">
        <span>© EACOMM Corporation</span>
      </footer>
    </div>
  )
}

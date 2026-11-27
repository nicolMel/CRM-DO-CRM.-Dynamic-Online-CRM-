import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import CrmWelcomeSection from './CrmWelcomeSection.jsx'
import styles from './CrmWelcomeSection.module.css'

export default function WelcomePage({
  email,
  password,
  error,
  busy,
  destination,
  onDestinationChange,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}) {
  const [showPassword, setShowPassword] = useState(false)
  const appearance = new URLSearchParams(window.location.search).get('design') === 'light' ? 'light' : 'forest'
  const PasswordIcon = showPassword ? EyeOff : Eye

  return (
    <main>
      <CrmWelcomeSection
        appearance={appearance}
        destination={destination}
        onDestinationChange={onDestinationChange}
      >
        <form className={styles.form} onSubmit={onSubmit} aria-labelledby="crm-sign-in-title" aria-busy={busy}>
          <div className={styles.formIntro}>
            <span className={styles.formContext}>Team workspace</span>
            <h2 id="crm-sign-in-title">Welcome back.</h2>
            <p>Sign in with your EACOMM team account.</p>
          </div>

          <div className={styles.field}>
            <label htmlFor="crm-email">Email address</label>
            <input
              id="crm-email"
              name="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={event => onEmailChange(event.target.value)}
              required
              placeholder="you@example.com"
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="crm-password">Password</label>
            <div className={styles.passwordField}>
              <input
                id="crm-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={event => onPasswordChange(event.target.value)}
                required
                placeholder="Enter your password"
              />
              <button
                className={styles.passwordToggle}
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(current => !current)}
              >
                <PasswordIcon size={18} aria-hidden="true" />
              </button>
            </div>
          </div>

          {error && <p className={styles.formError} role="alert">{error}</p>}
          <button className={styles.submit} type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <p className={styles.formHelp}>Need access? Contact your CRM administrator.</p>
        </form>
      </CrmWelcomeSection>
      {/* Add subsequent welcome sections here in the order they are received. */}
    </main>
  )
}

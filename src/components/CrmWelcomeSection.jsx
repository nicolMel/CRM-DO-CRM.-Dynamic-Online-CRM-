// Welcome screen layout (UI component): brand header, headline, and shortcut buttons for the
// section to open after sign-in, with the sign-in form passed in as children.
// Exports the CrmWelcomeSection component; used by WelcomePage.jsx.
import { Check } from 'lucide-react'
import { crmNavigation } from './crmNavigation.js'
import styles from './CrmWelcomeSection.module.css'

const shortcuts = crmNavigation.filter(([, , description]) => description)

/**
 * Welcome hero with "open after sign-in" shortcuts beside the sign-in form.
 * @param {object} props
 * @param {'forest'|'light'} props.appearance  Colour scheme (set as data-design).
 * @param {string|null} props.destination      Section label currently chosen, or null.
 * @param {(label: string|null) => void} props.onDestinationChange  Called when a shortcut is toggled.
 * @param {import('react').ReactNode} props.children  The sign-in form.
 */
export default function CrmWelcomeSection({ appearance, destination, onDestinationChange, children }) {
  return (
    <section className={styles.welcome} data-design={appearance} aria-labelledby="crm-welcome-title">
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandName}>EACOMM<span>.</span></span>
          <span className={styles.brandProduct}>CRM</span>
        </div>
        <a className={styles.jumpLink} href="#crm-email">Go to sign in</a>
      </header>

      <div className={styles.layout}>
        <div className={styles.hero}>
          <div className={styles.intro}>
            <h1 id="crm-welcome-title">From first contact to final payment.</h1>
            <p>Manage client relationships, sales deals, and project billing in one workspace.</p>
          </div>

          <div className={styles.shortcuts} role="group" aria-labelledby="crm-shortcut-title">
            <h2 id="crm-shortcut-title">Open after sign-in</h2>
            {shortcuts.map(([label, Icon, description]) => {
              const selected = destination === label
              return (
                <button
                  key={label}
                  className={styles.shortcut}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onDestinationChange(selected ? null : label)}
                >
                  <Icon size={20} aria-hidden="true" />
                  <span className={styles.shortcutCopy}>
                    <strong>{label}</strong>
                    <span>{description}</span>
                  </span>
                  {selected && <Check size={18} aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>

        <div className={styles.signIn} id="sign-in">{children}</div>
      </div>
    </section>
  )
}

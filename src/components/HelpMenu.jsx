// Help menu in the top bar (UI component): links to the User Manual and, for administrators,
// the Admin Manual (PDFs served by the site under /help/), plus a few quick tips.
// Exports the HelpMenu component.
import { useEffect, useId, useRef, useState } from 'react'
import { BookOpen, CircleHelp, ExternalLink, Lightbulb, ShieldCheck } from 'lucide-react'

const TIPS = [
  'Drag a deal card to another column on the Sales Pipeline to change its stage.',
  'A billing statement shows as Delayed when it is still unpaid 30 days after it was issued.',
  'Old records are never deleted. Use the Archived button on a page to see or restore them.',
]

/**
 * The "?" button beside the calendar.
 * @param {object} props
 * @param {boolean} props.admin  Administrators also get the Admin Manual.
 */
export default function HelpMenu({ admin }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return undefined
    const close = event => { if (!root.current?.contains(event.target)) setOpen(false) }
    const escape = event => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const guides = [
    { href: '/help/EACOMM-CRM-User-Manual.pdf', icon: BookOpen, title: 'User Manual', detail: 'How to use every page' },
    admin && { href: '/help/EACOMM-CRM-Admin-Manual.pdf', icon: ShieldCheck, title: 'Admin Manual', detail: 'Team, collections, records and the system' },
  ].filter(Boolean)

  return (
    <div className="topbar-pop" ref={root}>
      <button type="button" className="icon-btn topbar-round" aria-haspopup="true" aria-expanded={open} aria-controls={panelId}
        aria-label="Help" title="Help" onClick={() => setOpen(value => !value)}>
        <CircleHelp size={19} aria-hidden="true" />
      </button>
      {open && (
        <section className="notify-panel help-panel" id={panelId} aria-label="Help">
          <header>
            <div>
              <h2>Help</h2>
              <small>Guides open as PDFs in a new tab</small>
            </div>
          </header>
          <ul>
            {guides.map(({ href, icon: Icon, title, detail }) => (
              <li key={href}>
                <a className="notify-item help-link" href={href} target="_blank" rel="noopener" onClick={() => setOpen(false)}>
                  <span className="notify-icon" aria-hidden="true"><Icon size={15} /></span>
                  <span className="notify-copy">
                    <strong>{title}</strong>
                    <span>{detail}</span>
                  </span>
                  <ExternalLink size={14} aria-hidden="true" className="help-external" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
          <div className="help-tips">
            <h3><Lightbulb size={14} aria-hidden="true" /> Quick tips</h3>
            <ul>{TIPS.map(tip => <li key={tip}>{tip}</li>)}</ul>
          </div>
          <p className="help-foot">Need access or found a problem? Contact your CRM administrator.</p>
        </section>
      )}
    </div>
  )
}

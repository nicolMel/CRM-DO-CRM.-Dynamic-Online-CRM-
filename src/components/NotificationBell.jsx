// Notification bell in the top bar (UI component): a dropdown of attention items with an
// unread count. Read/unread state is kept in this browser's localStorage, not Firestore.
// Exports the NotificationBell component; items come from attention.js.
import { useEffect, useId, useRef, useState } from 'react'
import { Bell, BriefcaseBusiness, CheckCheck, Clock3, Receipt } from 'lucide-react'

const KIND_ICONS = { Billing: Receipt, Milestone: Clock3, Deal: BriefcaseBusiness }

/** The set of item keys already marked read, from localStorage (empty if missing or unreadable). */
function readSeen(storageKey) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) || '[]')
    return new Set(Array.isArray(saved) ? saved : [])
  } catch {
    return new Set()
  }
}

/**
 * The bell beside the account button. Lists what needs attention (see attention.js);
 * which ones were read is kept on this device only.
 * @param {object} props
 * @param {Array<{ key: string, kind: string, title: string, detail: string, tone?: string, deal?: object }>} props.items
 *        Attention items from attentionItems().
 * @param {string} props.storageKey   localStorage key for read items (one per user).
 * @param {(item: object) => void} props.onOpen  Called when an item is clicked.
 */
export default function NotificationBell({ items, storageKey, onOpen }) {
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(() => readSeen(storageKey))
  const root = useRef(null)
  const panelId = useId()
  const unread = items.filter(item => !seen.has(item.key))

  function remember(next) {
    // Keep only keys still in the list, so the saved set never grows.
    const live = new Set(items.map(item => item.key))
    const kept = [...next].filter(key => live.has(key))
    setSeen(new Set(kept))
    try { window.localStorage.setItem(storageKey, JSON.stringify(kept)) } catch { /* storage unavailable */ }
  }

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

  function choose(item) {
    remember(new Set([...seen, item.key]))
    setOpen(false)
    onOpen(item)
  }

  const badge = unread.length > 9 ? '9+' : String(unread.length)
  return (
    <div className="notify" ref={root}>
      <button type="button" className="icon-btn notify-button" aria-haspopup="true" aria-expanded={open} aria-controls={panelId}
        aria-label={unread.length ? `Notifications, ${unread.length} unread` : 'Notifications'} title="Notifications"
        onClick={() => setOpen(value => !value)}>
        <Bell size={19} aria-hidden="true" />
        {unread.length > 0 && <span className="notify-badge" aria-hidden="true">{badge}</span>}
      </button>
      {open && (
        <section className="notify-panel" id={panelId} aria-label="Notifications">
          <header>
            <div>
              <h2>Notifications</h2>
              <small>{items.length ? `${unread.length} unread of ${items.length}` : 'Nothing waiting'}</small>
            </div>
            {unread.length > 0 && (
              <button type="button" className="notify-read-all" onClick={() => remember(new Set(items.map(item => item.key)))}>
                <CheckCheck size={14} aria-hidden="true" /> Mark all as read
              </button>
            )}
          </header>
          {items.length === 0 ? (
            <p className="notify-empty">You are all caught up. Delayed statements, milestones to bill or past their target date, and deals near or past their close date show here.</p>
          ) : (
            <ul>
              {items.map(item => {
                const Icon = KIND_ICONS[item.kind] || Bell
                const isUnread = !seen.has(item.key)
                return (
                  <li key={item.key}>
                    <button type="button" className="notify-item" data-tone={item.tone} data-unread={isUnread || undefined} onClick={() => choose(item)}>
                      <span className="notify-icon" aria-hidden="true"><Icon size={15} /></span>
                      <span className="notify-copy">
                        <small>{item.kind}</small>
                        <strong>{item.title}</strong>
                        <span>{item.detail}</span>
                      </span>
                      {isUnread && <span className="notify-dot"><span className="sr-only">Unread</span></span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

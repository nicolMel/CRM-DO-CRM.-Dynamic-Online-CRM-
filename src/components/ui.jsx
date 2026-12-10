// Small shared building blocks for the dashboard pages (presentational UI components, no
// Firestore access): sortable table headers, page header, badges, due-date chips, bars,
// confirmation dialog, loading skeletons, empty states, pager, money, copy button, status pill.
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Copy, Plus } from 'lucide-react'
import { calendarDay } from './workspaceDates.js'
import { useRate } from './exchangeRate.js'
import { currencyOf, formatAmount, toPhp } from '../lib/currency.js'
import { milestoneLabel } from '../lib/statements.js'

/**
 * A table header that sorts its column when clicked (see useSort).
 * @param {object} props
 * @param {{ key: string, dir: 'asc'|'desc', toggle: (key: string) => void }} props.sort  From useSort.
 * @param {string} props.column    Column key passed to sort.toggle.
 * @param {import('react').ReactNode} props.children  Header text.
 * @param {string} [props.className]
 */
export function SortTh({ sort, column, children, className }) {
  const active = sort.key === column
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <th className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="th-sort" data-active={active || undefined} onClick={() => sort.toggle(column)}>
        {children}<Icon size={12} aria-hidden="true" />
      </button>
    </th>
  )
}

/**
 * Page header: title, one-line description, optional action, and live figures shown as summary cards.
 * @param {object} props
 * @param {string} props.title
 * @param {string} props.sub    One-line description.
 * @param {Array<{ label: string, value: import('react').ReactNode, icon?: Function, tone?: string }>} [props.figures]
 * @param {() => void} [props.action]  Shows the primary button when given.
 * @param {string} [props.actionLabel]
 */
export function PageHeader({ title, sub, figures = [], action, actionLabel = 'Add new' }) {
  return (
    <header className="page-header">
      <div className="page-header-main">
        <div className="page-header-copy">
          <h1>{title}</h1>
          <p>{sub}</p>
        </div>
        {action && <button className="primary" type="button" onClick={action}><Plus size={16} aria-hidden="true" /> {actionLabel}</button>}
      </div>
      {figures.length > 0 && (
        <div className="stats page-figures">
          {figures.map(({ label, value, icon: Icon, tone }) => (
            <section key={label} className="stat" data-tone={tone}>
              <div className="stat-top"><span>{label}</span>{Icon && <i aria-hidden="true"><Icon /></i>}</div>
              <b>{value}</b>
            </section>
          ))}
        </div>
      )}
    </header>
  )
}

/* Coloured initials for a company or person. The colour comes from the name, so it stays the same everywhere. */
const BADGE_TONES = [
  ['#e7efe5', '#2f6529'], ['#f4ece2', '#7d5420'], ['#e8edf3', '#3a5677'],
  ['#f2e8ec', '#7f3a52'], ['#e6efec', '#33665a'], ['#eeebe3', '#62563a'],
]
/**
 * Up to two initials on a tinted square (or circle); decorative, hidden from screen readers.
 * @param {object} props
 * @param {string} props.name
 * @param {number} [props.size]   Width and height in pixels.
 * @param {boolean} [props.round]
 */
export function InitialsBadge({ name, size = 34, round = false }) {
  const text = String(name || '?').trim()
  const initials = text.split(/\s+/).filter(Boolean).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase() || '?'
  let hash = 0
  for (const ch of text) hash = (hash * 31 + ch.codePointAt(0)) >>> 0
  const [bg, fg] = BADGE_TONES[hash % BADGE_TONES.length]
  return (
    <span className="initials-badge" aria-hidden="true"
      style={{ width: size, height: size, background: bg, color: fg, borderRadius: round ? '50%' : Math.round(size * 0.3), fontSize: Math.round(size * 0.38) }}>
      {initials}
    </span>
  )
}

/**
 * "Due in 5 days" / "12 days overdue": amber within a week, red once past.
 * @param {object} props
 * @param {string|Date|object} props.value  The due date ('YYYY-MM-DD' or a timestamp).
 * @param {number} props.today              Today as a calendar day number (see workspaceDates.js).
 * @param {string} [props.label]            Word before the date ("Due", "Closes").
 * @param {string} [props.lateLabel]        Word after a past date ("overdue").
 */
export function DueChip({ value, today, label = 'Due', lateLabel = 'overdue' }) {
  const day = calendarDay(value)
  if (day === null || !Number.isFinite(today)) return null
  const diff = Math.round(day - today)
  const tone = diff < 0 ? 'late' : diff <= 7 ? 'soon' : 'later'
  const text = diff < 0 ? `${-diff} ${-diff === 1 ? 'day' : 'days'} ${lateLabel}`
    : diff === 0 ? `${label} today`
    : diff === 1 ? `${label} tomorrow`
    : `${label} in ${diff} days`
  return <span className="due-chip" data-tone={tone}>{text}</span>
}

/**
 * Stacked bar with a legend, for shares of a whole (collected vs outstanding, paid vs scheduled).
 * @param {object} props
 * @param {Array<{ label: string, value: number, color: string }>} props.segments
 * @param {(value: number) => string} [props.format]  Formats legend values.
 * @param {string} [props.label]  Accessible description; built from the segments when omitted.
 */
export function SplitBar({ segments, format = v => v, label }) {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0)
  return (
    <div className="split-bar">
      <div className="split-track" role="img" aria-label={label ?? segments.map(s => `${s.label} ${format(s.value)}`).join(', ')}>
        {total > 0 && segments.map(s => s.value > 0 && <span key={s.label} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} />)}
      </div>
      <ul className="split-legend">
        {segments.map(s => (
          <li key={s.label}><i style={{ background: s.color }} aria-hidden="true" />{s.label}<b>{format(s.value)}</b></li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Styled confirmation, replacing the browser's plain confirm() pop-up.
 * @param {object} props
 * @param {string} props.title
 * @param {import('react').ReactNode} props.body
 * @param {string} [props.confirmLabel]
 * @param {string} [props.cancelLabel]
 * @param {boolean} [props.danger]  Red confirm button for destructive actions.
 * @param {(ok: boolean) => void} props.onAnswer  true on confirm; false on cancel, Escape or backdrop click.
 */
export function ConfirmDialog({ title, body, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, onAnswer }) {
  return (
    <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onAnswer(false)}
      onKeyDown={event => event.key === 'Escape' && onAnswer(false)}>
      <section className="modal confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body">
        <h3 id="confirm-title">{title}</h3>
        <p id="confirm-body">{body}</p>
        <div className="form-actions">
          <button type="button" className="outline" onClick={() => onAnswer(false)}>{cancelLabel}</button>
          <button type="button" className={danger ? 'primary danger' : 'primary'} autoFocus onClick={() => onAnswer(true)}>{confirmLabel}</button>
        </div>
      </section>
    </div>
  )
}

/**
 * Grey placeholder rows while records load, instead of "Loading…" text.
 * @param {{ rows?: number, columns?: number }} props  Table rows and cells to draw.
 */
export function SkeletonRows({ rows = 4, columns = 6 }) {
  return Array.from({ length: rows }, (_, r) => (
    <tr key={r} className="skeleton-row" aria-hidden="true">
      {Array.from({ length: columns }, (_, c) => <td key={c}><span className="skeleton" style={{ width: `${c === 0 ? 70 : 40 + ((r + c) % 3) * 15}%` }} /></td>)}
    </tr>
  ))
}
/** A grey placeholder block (for a chart or card) while data loads. @param {{ height?: number }} props */
export function SkeletonBlock({ height = 120 }) {
  return <div className="skeleton skeleton-block" style={{ height }} aria-hidden="true" />
}

/**
 * Empty state: a quiet line illustration in brand colours, a message, and the next step.
 * @param {object} props
 * @param {Function} [props.icon]   Lucide icon component.
 * @param {string} props.title
 * @param {string} [props.text]
 * @param {string} [props.actionLabel]  Button text; the button shows only with onAction.
 * @param {() => void} [props.onAction]
 */
export function EmptyState({ icon: Icon, title, text, actionLabel, onAction }) {
  return (
    <div className="empty-state">
      <svg className="empty-art" viewBox="0 0 160 110" aria-hidden="true">
        <ellipse cx="80" cy="98" rx="46" ry="6" fill="#1f3d1b" opacity=".06" />
        <circle cx="80" cy="52" r="40" fill="none" stroke="#2f6529" strokeOpacity=".14" strokeWidth="1.5" strokeDasharray="190 62" />
        <circle cx="80" cy="52" r="31" fill="#edf3eb" />
        <path d="M30 70 C 48 30, 110 22, 132 40" fill="none" stroke="#40a028" strokeOpacity=".35" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M34 80 C 60 50, 112 46, 128 58" fill="none" stroke="#d80000" strokeOpacity=".22" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="122" cy="24" r="3" fill="#d80000" opacity=".5" />
        <circle cx="36" cy="40" r="2.5" fill="#40a028" opacity=".6" />
      </svg>
      {Icon && <span className="empty-icon" aria-hidden="true"><Icon size={22} /></span>}
      <b>{title}</b>
      {text && <p>{text}</p>}
      {actionLabel && onAction && <button className="primary" type="button" onClick={onAction}><Plus size={15} aria-hidden="true" /> {actionLabel}</button>}
    </div>
  )
}

/* ---------- Pagination ---------- */

/**
 * "Showing 1–15 of 40" with Previous / Next; hidden when everything fits on one page.
 * @param {object} props
 * @param {ReturnType<typeof import('./usePagination.js').default>} props.pager  From usePagination.
 * @param {string} [props.label]  Plural noun for the records ("clients").
 */
export function Pager({ pager, label = 'records' }) {
  if (pager.pages <= 1) return null
  const from = pager.page * pager.size + 1
  const to = Math.min(pager.total, from + pager.size - 1)
  return (
    <nav className="pager" aria-label={`${label} pages`}>
      <span>Showing {from}–{to} of {pager.total} {label}</span>
      <div>
        <button type="button" className="outline" disabled={pager.page === 0} onClick={() => pager.setPage(pager.page - 1)}>Previous</button>
        <span className="pager-count">Page {pager.page + 1} of {pager.pages}</span>
        <button type="button" className="outline" disabled={pager.page === pager.pages - 1} onClick={() => pager.setPage(pager.page + 1)}>Next</button>
      </div>
    </nav>
  )
}

/**
 * An amount in its own currency; USD amounts also show the current PHP equivalent underneath.
 * @param {object} props
 * @param {number} props.value
 * @param {'PHP'|'USD'} [props.currency]  Defaults to the currency of `record`.
 * @param {{ currency?: string }} [props.record]  Deal, milestone or statement the amount belongs to.
 * @param {boolean} [props.inline]  PHP equivalent on the same line.
 */
export function Money({ value, currency, record, inline = false }) {
  const { rate } = useRate()
  const code = currency ?? currencyOf(record)
  if (code !== 'USD') return <span className="money">{formatAmount(value, 'PHP')}</span>
  return (
    <span className="money money-fx" data-inline={inline || undefined}>
      <span>{formatAmount(value, 'USD')}</span>
      <small title={`At ₱${rate.toFixed(2)} per US$1`}>({formatAmount(toPhp(value, 'USD', rate), 'PHP')})</small>
    </span>
  )
}

/**
 * Copies a value (an email, a phone number) and confirms with a check mark for a moment.
 * Falls back to execCommand('copy') or a prompt when the clipboard API is blocked.
 * @param {{ value: string, label: string }} props  `label` is the button's accessible name.
 */
export function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])
  if (!value) return null
  async function copy(event) {
    event.stopPropagation()
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      return
    } catch { /* clipboard API blocked: try the older way */ }
    const field = document.createElement('textarea')
    field.value = value
    field.setAttribute('readonly', '')
    field.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
    document.body.append(field)
    field.select()
    const done = document.execCommand('copy')
    field.remove()
    if (done) setCopied(true)
    else window.prompt('Copy this:', value)
  }
  return (
    <button type="button" className="copy-btn" onClick={copy} aria-label={copied ? 'Copied' : label} title={copied ? 'Copied' : label} data-copied={copied || undefined}>
      {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
    </button>
  )
}

/**
 * Billing statement and milestone status pill, coloured by tone (stored milestone statuses
 * are shown with their display names, e.g. "Ready to bill").
 * @param {{ value: string }} props
 */
export function StatusPill({ value }) {
  const label = milestoneLabel(value || 'Pending')
  const tone = label === 'Paid' ? 'complete'
    : ['Active', 'Ready to bill', 'Issued', 'Billed'].includes(label) ? 'positive'
      : ['Cancelled', 'Delayed'].includes(label) ? 'alert' : 'neutral'
  return <span className="pill" data-tone={tone}>{label}</span>
}

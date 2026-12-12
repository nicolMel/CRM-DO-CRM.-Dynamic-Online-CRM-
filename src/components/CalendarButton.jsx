// Calendar in the top bar (UI component): a month view of everything scheduled, with the
// selected day's list below it. Events come from calendarEvents.js; nothing is stored.
// Exports the CalendarButton component.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { BriefcaseBusiness, CalendarDays, ChevronLeft, ChevronRight, Clock3, Receipt } from 'lucide-react'
import { EVENT_KINDS, firstOfMonth, formatDay, monthGrid, monthOf } from './calendarEvents.js'

const KIND_ICONS = { 'Statement due': Receipt, Payment: Clock3, 'Deal close': BriefcaseBusiness }
const KIND_LABELS = { 'Statement due': 'Statement due', Payment: 'Payment target', 'Deal close': 'Deal close' }
const KIND_CLASS = { 'Statement due': 'statement', Payment: 'payment', 'Deal close': 'deal' }
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const KEY_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

/**
 * The calendar button beside the bell.
 * @param {object} props
 * @param {ReturnType<import('./calendarEvents.js').calendarEvents>} props.events  Scheduled items.
 * @param {number} props.today                   Today's calendar day number (Manila).
 * @param {(event: object) => void} props.onOpen  Called when an item is clicked.
 */
export default function CalendarButton({ events, today, onOpen }) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState(today)
  const [view, setView] = useState(() => monthOf(today))
  const root = useRef(null)
  const grid = useRef(null)
  const movedByKey = useRef(false)
  const panelId = useId()

  const byDay = useMemo(() => {
    const map = new Map()
    for (const event of events) map.set(event.day, [...(map.get(event.day) || []), event])
    return map
  }, [events])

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

  // After moving with the arrow keys, keep focus on the newly selected day.
  useEffect(() => {
    if (!movedByKey.current) return
    movedByKey.current = false
    grid.current?.querySelector('[aria-selected="true"]')?.focus()
  }, [selected])

  function toggle() {
    if (!open) {
      setSelected(today)
      setView(monthOf(today))
    }
    setOpen(value => !value)
  }

  function select(day) {
    setSelected(day)
    setView(monthOf(day))
  }

  function shiftMonth(step) {
    const first = firstOfMonth(view.year, view.month + step)
    setView(monthOf(first))
    setSelected(first)
  }

  function handleGridKeys(event) {
    const step = KEY_STEPS[event.key]
    if (!step) return
    event.preventDefault()
    movedByKey.current = true
    select(selected + step)
  }

  const days = monthGrid(view.year, view.month)
  const monthStart = firstOfMonth(view.year, view.month)
  const monthEnd = firstOfMonth(view.year, view.month + 1)
  const inMonth = events.filter(event => event.day >= monthStart && event.day < monthEnd).length
  const dayEvents = byDay.get(selected) || []
  const next = dayEvents.length ? null : events.find(event => event.day > selected)

  return (
    <div className="topbar-pop" ref={root}>
      <button type="button" className="icon-btn topbar-round" aria-haspopup="true" aria-expanded={open} aria-controls={panelId}
        aria-label="Calendar" title="Calendar" onClick={toggle}>
        <CalendarDays size={19} aria-hidden="true" />
      </button>
      {open && (
        <section className="notify-panel cal-panel" id={panelId} aria-label="Calendar">
          <header>
            <div>
              <h2>{formatDay(monthStart, { month: 'long', year: 'numeric' })}</h2>
              <small>{inMonth ? `${inMonth} scheduled this month` : 'Nothing scheduled this month'}</small>
            </div>
            <div className="cal-nav">
              <button type="button" className="cal-today" onClick={() => select(today)}>Today</button>
              <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft size={17} aria-hidden="true" /></button>
              <button type="button" className="icon-btn" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight size={17} aria-hidden="true" /></button>
            </div>
          </header>

          <div className="cal-body">
            <div className="cal-grid" role="grid" aria-label={formatDay(monthStart, { month: 'long', year: 'numeric' })} ref={grid} onKeyDown={handleGridKeys}>
              <div className="cal-row" role="row">
                {WEEKDAYS.map(name => <span key={name} className="cal-weekday" role="columnheader">{name}</span>)}
              </div>
              {Array.from({ length: 6 }, (_, week) => (
                <div className="cal-row" role="row" key={week}>
                  {days.slice(week * 7, week * 7 + 7).map(day => {
                    const items = byDay.get(day) || []
                    const kinds = EVENT_KINDS.filter(kind => items.some(item => item.kind === kind))
                    const label = `${formatDay(day, { weekday: 'long', month: 'long', day: 'numeric' })}${items.length ? `, ${items.length} scheduled` : ''}`
                    return (
                      <button key={day} type="button" role="gridcell" className="cal-day"
                        data-outside={day < monthStart || day >= monthEnd || undefined}
                        aria-selected={day === selected} aria-current={day === today ? 'date' : undefined}
                        aria-label={label} tabIndex={day === selected ? 0 : -1} onClick={() => select(day)}>
                        <span>{formatDay(day, { day: 'numeric' })}</span>
                        {kinds.length > 0 && (
                          <span className="cal-dots" aria-hidden="true">
                            {kinds.map(kind => <i key={kind} className={`cal-dot ${KIND_CLASS[kind]}`} />)}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>

            <ul className="cal-legend" aria-label="Legend">
              {EVENT_KINDS.map(kind => <li key={kind}><i className={`cal-dot ${KIND_CLASS[kind]}`} aria-hidden="true" />{KIND_LABELS[kind]}</li>)}
            </ul>

            <div className="cal-day-list">
              <h3>{selected === today ? 'Today, ' : ''}{formatDay(selected, { weekday: selected === today ? undefined : 'long', month: 'long', day: 'numeric' })}</h3>
              {dayEvents.length === 0 ? (
                <p className="cal-empty">
                  Nothing scheduled on this day.
                  {next && <> <button type="button" className="cal-next" onClick={() => select(next.day)}>Next: {formatDay(next.day, { month: 'short', day: 'numeric' })}, {next.title}</button></>}
                </p>
              ) : (
                <ul>
                  {dayEvents.map(event => {
                    const Icon = KIND_ICONS[event.kind]
                    return (
                      <li key={event.key}>
                        <button type="button" className="notify-item cal-item" data-tone={event.tone} disabled={!event.deal}
                          onClick={() => { setOpen(false); onOpen(event) }}>
                          <span className={`notify-icon cal-icon ${KIND_CLASS[event.kind]}`} aria-hidden="true"><Icon size={15} /></span>
                          <span className="notify-copy">
                            <small>{KIND_LABELS[event.kind]}</small>
                            <strong>{event.title}</strong>
                            <span>{event.detail}</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

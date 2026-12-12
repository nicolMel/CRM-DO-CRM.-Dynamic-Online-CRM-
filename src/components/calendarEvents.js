// What is scheduled, for the calendar in the top bar: deals' expected close dates, payment
// (milestone) target dates, and billing statement due dates. Built from the records on
// screen, so nothing extra is stored. Exports calendarEvents and the month helpers.
import { calendarDay } from './workspaceDates.js'
import { statementStatus } from '../lib/statements.js'
import { invoiceAmount } from '../lib/format.js'

const DAY_MS = 24 * 60 * 60 * 1000
const OPEN_STAGES = ['Lead', 'Qualified', 'Proposal Sent']
const UNBILLED = ['Pending', 'Ready to Invoice']

/** The kinds of events, in the order they are listed within a day. */
export const EVENT_KINDS = ['Statement due', 'Payment', 'Deal close']

/**
 * Every scheduled date the person can see, sorted by day then kind.
 * Closed deals, billed or paid payments, and paid or cancelled statements are left out,
 * since nothing is waiting on them.
 * @param {{ deals: object[], milestones: object[], invoices: object[], today: number, formatMoney: (value: number) => string }} input
 *        Amounts in PHP; archived records already removed; `today` is a calendar day number.
 * @returns {Array<{ key: string, day: number, kind: string, tone?: 'warn'|'alert', deal?: object, title: string, detail: string }>}
 */
export function calendarEvents({ deals, milestones, invoices, today, formatMoney }) {
  const dealById = Object.fromEntries(deals.map(deal => [deal.id, deal]))
  const events = []

  for (const invoice of invoices) {
    const status = statementStatus(invoice, today)
    const day = calendarDay(invoice.due_date)
    if (day === null || (status !== 'Issued' && status !== 'Delayed')) continue
    events.push({
      key: 'i' + invoice.id, day, kind: 'Statement due', deal: dealById[invoice.deal_id],
      tone: status === 'Delayed' ? 'alert' : day < today ? 'warn' : undefined,
      title: invoice.invoice_number ? `Billing statement ${invoice.invoice_number} due` : 'Billing statement due',
      detail: [invoice.client_name, formatMoney(invoiceAmount(invoice)), status === 'Delayed' ? 'delayed' : null].filter(Boolean).join(' · '),
    })
  }

  for (const milestone of milestones) {
    const day = calendarDay(milestone.due_date)
    if (day === null || !UNBILLED.includes(milestone.status)) continue
    events.push({
      key: 'm' + milestone.id, day, kind: 'Payment', deal: dealById[milestone.deal_id],
      tone: day < today && milestone.status === 'Pending' ? 'warn' : undefined,
      title: `${milestone.name} (target date)`,
      detail: [milestone.deal_title, milestone.client_name, formatMoney(milestone.amount), milestone.status === 'Ready to Invoice' ? 'ready to bill' : null].filter(Boolean).join(' · '),
    })
  }

  for (const deal of deals) {
    const day = calendarDay(deal.expected_close)
    if (day === null || !OPEN_STAGES.includes(deal.stage)) continue
    events.push({
      key: 'd' + deal.id, day, kind: 'Deal close', deal,
      tone: day < today ? 'warn' : undefined,
      title: `${deal.title} expected to close`,
      detail: [deal.client_name, deal.stage, formatMoney(Number(deal.value) || 0)].filter(Boolean).join(' · '),
    })
  }

  return events.sort((a, b) => a.day - b.day || EVENT_KINDS.indexOf(a.kind) - EVENT_KINDS.indexOf(b.kind))
}

/** Year and month (0–11) of a calendar day number. */
export function monthOf(day) {
  const date = new Date(day * DAY_MS)
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() }
}

/** Calendar day number of the first day of a month; months outside 0–11 roll over. */
export const firstOfMonth = (year, month) => Date.UTC(year, month, 1) / DAY_MS

/**
 * The 42 day numbers (6 weeks, Sunday first) shown for a month, including the days from the
 * months before and after that fill the first and last weeks.
 */
export function monthGrid(year, month) {
  const first = firstOfMonth(year, month)
  const start = first - new Date(first * DAY_MS).getUTCDay()
  return Array.from({ length: 42 }, (_, index) => start + index)
}

/** Formats a calendar day number, e.g. { weekday: 'long', month: 'long', day: 'numeric' }. */
export const formatDay = (day, options) => new Date(day * DAY_MS).toLocaleDateString('en-PH', { timeZone: 'UTC', ...options })

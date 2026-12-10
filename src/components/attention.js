// What needs someone's attention: shown in "Needs attention" on the Overview and in the
// notification bell. Built from the records on screen, so nothing extra is stored.
import { calendarDay, isDelayedStatement } from './workspaceDates.js'
import { daysSinceIssue } from '../lib/statements.js'
import { invoiceAmount } from '../lib/format.js'

const numeric = value => (Number.isFinite(Number(value)) ? Number(value) : 0)
const OPEN = ['Lead', 'Qualified', 'Proposal Sent']
/** "1 day" / "3 days". @param {number} n @param {string} word @returns {string} */
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * Everything waiting on someone, most urgent first: delayed payments, milestones to bill, deals closing.
 * @param {{ deals: object[], invoices: object[], milestones: object[], today: number, formatMoney: (value: number) => string }} input
 *        Amounts in PHP; `today` is a calendar day number (see workspaceDates.js).
 * @returns {Array<{ key: string, rank: number, kind: 'Billing'|'Milestone'|'Deal', tone?: string, deal?: object, title: string, detail: string }>}
 */
export function attentionItems({ deals, invoices, milestones, today, formatMoney }) {
  const dealById = Object.fromEntries(deals.map(deal => [deal.id, deal]))
  const items = []
  for (const invoice of invoices) {
    const deal = dealById[invoice.deal_id]
    if (isDelayedStatement(invoice, today)) {
      const days = daysSinceIssue(invoice, today)
      items.push({ key: 'o' + invoice.id, rank: 0, kind: 'Billing', tone: 'alert', deal, title: `Billing statement ${invoice.invoice_number} is delayed (${plural(days, 'day')} since issued)`, detail: `${invoice.client_name || ''} · ${formatMoney(invoiceAmount(invoice))}` })
    }
  }
  for (const milestone of milestones) {
    if (milestone.status === 'Ready to Invoice' && !milestone.invoice_id) {
      items.push({ key: 'm' + milestone.id, rank: 2, kind: 'Milestone', deal: dealById[milestone.deal_id], title: `Bill this milestone: ${milestone.name}`, detail: `${milestone.deal_title || ''} · ${formatMoney(milestone.amount)}` })
    } else if (milestone.status === 'Pending') {
      // The target date is tentative, so a passed one only asks someone to check on the work.
      const day = calendarDay(milestone.due_date)
      const days = day === null ? null : Math.round(today - day)
      if (days !== null && days >= 0) items.push({ key: 't' + milestone.id, rank: 1, kind: 'Milestone', tone: 'warn', deal: dealById[milestone.deal_id], title: `${milestone.name} is ${days === 0 ? 'due today' : `${plural(days, 'day')} past its target date`}`, detail: `${milestone.client_name || ''} · ${milestone.deal_title || ''} · still pending` })
    }
  }
  for (const deal of deals) {
    const day = calendarDay(deal.expected_close)
    if (!OPEN.includes(deal.stage) || day === null) continue
    const days = Math.round(day - today)
    if (days < 0) items.push({ key: 'p' + deal.id, rank: 3, kind: 'Deal', tone: 'warn', deal, title: `${deal.title} is ${plural(-days, 'day')} past its close date`, detail: `${deal.client_name || ''} · ${deal.stage}` })
    else if (days <= 7) items.push({ key: 'c' + deal.id, rank: 4, kind: 'Deal', deal, title: `${deal.title} closes ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`, detail: `${deal.client_name || ''} · ${formatMoney(numeric(deal.value))}` })
  }
  return items.sort((a, b) => a.rank - b.rank)
}


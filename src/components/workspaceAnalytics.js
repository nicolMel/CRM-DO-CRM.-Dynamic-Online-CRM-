// Pure calculations behind the Overview and Reports figures: pipeline value, win rate, money
// outstanding and overdue, and follow-ups. Computed from records already loaded; nothing stored.
// Exports formatWinRate, recordsStatus and buildWorkspaceAnalytics.
import { calendarDay, isDelayedStatement } from './workspaceDates.js'
import { isOpenStatement } from '../lib/statements.js'
import { invoiceAmount } from '../lib/format.js'

const DAYS_TO_REVIEW = 7
const percent = new Intl.NumberFormat('en-PH', { style: 'percent', maximumFractionDigits: 1 })

/**
 * "62.5%", or "No closed deals" when the win rate is null.
 * @param {number|null} rate  A fraction from 0 to 1.
 * @returns {string}
 */
export function formatWinRate(rate) {
  return rate === null ? 'No closed deals' : percent.format(rate)
}

/**
 * Combined loading state of several Firestore listeners: 'error' if any failed, 'ready' when
 * all have loaded, otherwise 'loading'.
 * @param {string[]} collections  Collection names to check.
 * @param {Record<string, 'loading'|'ready'|'error'>} states  Per-collection state from the Dashboard.
 * @returns {'loading'|'ready'|'error'}
 */
export function recordsStatus(collections, states) {
  if (collections.some(name => states[name] === 'error')) return 'error'
  return collections.every(name => states[name] === 'ready') ? 'ready' : 'loading'
}

function amount(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return 0
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : 0
}

/**
 * Workspace figures for the Overview cards and the Reports page.
 * Amounts must already be in PHP (see the Dashboard's PHP view of deals and statements).
 * @param {{ deals: object[], invoices: object[], milestones: object[], today: number }} input
 *        `today` is a calendar day number (see workspaceDates.js).
 * @returns {{
 *   pipeline: { openCount: number, openValue: number, weightedValue: number, wonCount: number, lostCount: number, winRate: number|null },
 *   billing: { outstanding: number, overdueCount: number, overdueValue: number, paidValue: number },
 *   followUps: { closingSoon: number, readyMilestones: number }
 * }}  weightedValue is open value times each deal's probability; closingSoon counts the next 7 days.
 */
export function buildWorkspaceAnalytics({ deals, invoices, milestones, today }) {
  const pipeline = { openCount: 0, openValue: 0, weightedValue: 0, wonCount: 0, lostCount: 0, winRate: null }
  const billing = { outstanding: 0, overdueCount: 0, overdueValue: 0, paidValue: 0 }
  const followUps = {
    closingSoon: 0,
    readyMilestones: milestones.filter(milestone => milestone.status === 'Ready to Invoice').length,
  }
  const hasWorkspaceDay = Number.isFinite(today)

  for (const deal of deals) {
    if (deal.stage === 'Closed Won') {
      pipeline.wonCount += 1
      continue
    }
    if (deal.stage === 'Closed Lost') {
      pipeline.lostCount += 1
      continue
    }

    pipeline.openCount += 1
    pipeline.openValue += amount(deal.value)
    pipeline.weightedValue += amount(deal.value) * Math.min(100, Math.max(0, amount(deal.probability))) / 100

    const closeDay = calendarDay(deal.expected_close)
    if (hasWorkspaceDay && closeDay !== null && closeDay >= today && closeDay < today + DAYS_TO_REVIEW) {
      followUps.closingSoon += 1
    }
  }

  const closedCount = pipeline.wonCount + pipeline.lostCount
  if (closedCount > 0) pipeline.winRate = pipeline.wonCount / closedCount

  for (const invoice of invoices) {
    const total = invoiceAmount(invoice)

    if (invoice.status === 'Paid') {
      billing.paidValue += total
      continue
    }
    if (!isOpenStatement(invoice)) continue

    billing.outstanding += total
    if (hasWorkspaceDay && isDelayedStatement(invoice, today)) {
      billing.overdueCount += 1
      billing.overdueValue += total
    }
  }

  return { pipeline, billing, followUps }
}

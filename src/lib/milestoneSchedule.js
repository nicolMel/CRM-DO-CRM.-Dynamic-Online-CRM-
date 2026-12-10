// Milestone schedule rules. Two kinds of schedule:
// - Fixed scope (percentage milestones, or itemized with "fixed scope" on): the parts share the
//   deal value and must total exactly 100% of it.
// - Amount-driven (recurring, or itemized as variable): each payment's amount is the input and
//   the contract value is worked out from them: saved amounts plus the new payments.
// A milestone's share is always its amount over the contract value (see shareOf), so shares
// stay right when the contract value changes later (an upgrade, a renewal, a pause). The
// `percentage` saved on a milestone is only its share at creation and may be out of date.
// Pure functions (no Firestore access) used by MilestoneScheduleForm and the drawers; the
// schedule itself is saved by services/milestones.js createSchedule.

/** Ready-made percentage splits offered in the schedule form: rows are [name, percent]. */
export const PRESETS = [
  { label: '30 / 40 / 30', rows: [['Downpayment', 30], ['Mid-point delivery', 40], ['Turnover', 30]] },
  { label: '50 / 50', rows: [['Downpayment', 50], ['Turnover', 50]] },
  { label: '100%', rows: [['Full payment', 100]] },
]

const EPSILON = 0.001
const cents = value => Math.round(value * 100) / 100
let rowCounter = 0
/** A new, unsaved schedule row for the form (status Pending). `key` is a React key only. */
export const newRow = (name = '', percentage = '') => ({ key: `row-${++rowCounter}`, name, description: '', percentage: String(percentage), due_date: '', status: 'Pending' })

/** Amount already scheduled on a deal by saved milestones, in the deal's currency. */
export const scheduledAmount = existing => cents(existing.reduce((sum, m) => sum + (Number(m.amount) || 0), 0))

/**
 * A milestone's share of the contract value, from its amount. Falls back to the saved
 * percentage only when the deal has no value.
 */
export function shareOf(milestone, dealValue) {
  const value = Number(dealValue) || 0
  const amount = Number(milestone?.amount)
  if (value > 0 && Number.isFinite(amount)) return cents(amount / value * 100)
  return Number(milestone?.percentage) || 0
}

/** Combined share of several milestones: their amounts added up first, so rounding never shows 100.04%. */
export const shareOfList = (list, dealValue) => scheduledPercent(list, dealValue)

/** Percent of the contract value already scheduled by saved milestones. */
export function scheduledPercent(existing, dealValue) {
  const value = Number(dealValue) || 0
  if (value > 0) return cents(scheduledAmount(existing) / value * 100)
  return cents(existing.reduce((sum, m) => sum + (Number(m.percentage) || 0), 0))
}

/**
 * Amount-driven payments: the new contract value (saved amounts plus the new payments) and
 * each new payment's share of it. A share never rounds down to 0%.
 */
export function contractFromAmounts(existing, amounts) {
  const value = cents(scheduledAmount(existing) + amounts.reduce((sum, a) => sum + (Number(a) || 0), 0))
  const shares = amounts.map(a => (value > 0 ? Math.max(0.01, cents((Number(a) || 0) / value * 100)) : 0))
  return { value, shares }
}

/**
 * Peso amount for each new row. Every row gets its share rounded to the centavo, and the
 * last row takes up the rounding so saved plus new amounts equal the deal value exactly
 * once the schedule reaches 100%.
 */
export function rowAmounts(dealValue, existing, rows) {
  const value = Number(dealValue) || 0
  const amounts = rows.map(row => cents(value * (Number(row.percentage) || 0) / 100))
  const total = scheduledPercent(existing, value) + rows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0)
  if (rows.length && Math.abs(total - 100) < EPSILON) {
    const existingAmount = existing.reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
    const others = amounts.slice(0, -1).reduce((sum, a) => sum + a, 0)
    amounts[amounts.length - 1] = cents(value - existingAmount - others)
  }
  return amounts
}

/** Problems that block saving a fixed-scope (percentage) schedule. Empty means ready. */
export function scheduleProblems(existing, rows, dealValue) {
  const problems = []
  if (scheduledPercent(existing, dealValue) >= 100 - EPSILON) return ['This deal is fully scheduled. To add payments, use Recurring or Itemized (variable); they raise the contract value.']
  if (!rows.length) problems.push('Add at least one milestone.')
  rows.forEach((row, i) => {
    const pct = Number(row.percentage)
    if (!row.name.trim()) problems.push(`Milestone ${i + 1} needs a name.`)
    if (!(pct > 0)) problems.push(`Milestone ${i + 1} needs a percentage above 0.`)
    if (!row.due_date) problems.push(`Milestone ${i + 1} needs a target date (it can change later).`)
  })
  const total = scheduledPercent(existing, dealValue) + rows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0)
  if (total > 100 + EPSILON) problems.push(`The schedule is ${cents(total)}%. Remove ${cents(total - 100)}% to reach exactly 100%.`)
  else if (total < 100 - EPSILON) problems.push(`The schedule is ${cents(total)}%. Add ${cents(100 - total)}% to reach exactly 100%.`)
  return problems
}

/** Fills a preset into the percentage still free on the deal (all of it for a new deal). */
export function presetRows(preset, existing, dealValue) {
  const free = cents(100 - scheduledPercent(existing, dealValue))
  if (free <= 0) return []
  if (free === 100) return preset.rows.map(([name, pct]) => newRow(name, pct))
  // Scale the preset to the remaining share, keeping the total exact on the last row.
  const scaled = preset.rows.map(([name, pct]) => newRow(name, cents(free * pct / 100)))
  const others = scaled.slice(0, -1).reduce((sum, r) => sum + Number(r.percentage), 0)
  scaled[scaled.length - 1].percentage = String(cents(free - others))
  return scaled
}

/* ---------- Recurring schemes: monthly, quarterly, semiannual ---------- */

/** Recurring payment frequencies: form value, label, months per period, and default row name. */
export const FREQUENCIES = [
  { value: 'monthly', label: 'Monthly', months: 1, noun: 'Monthly payment' },
  { value: 'quarterly', label: 'Quarterly', months: 3, noun: 'Quarterly payment' },
  { value: 'semiannual', label: 'Semiannual', months: 6, noun: 'Semiannual payment' },
]
/** Most recurring payments one schedule may create (ten years of monthly payments). */
export const MAX_RECURRING = 120

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const pad = n => String(n).padStart(2, '0')
const toIso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`

/** Adds whole months to a 'YYYY-MM-DD' day, keeping the day of month where it exists (Jan 31 + 1 month = Feb 28). */
export function addMonths(day, months) {
  const [y, m, d] = day.split('-').map(Number)
  const index = (m - 1) + months
  const year = y + Math.floor(index / 12)
  const month = ((index % 12) + 12) % 12 + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return toIso(year, month, Math.min(d, last))
}

const dayBefore = day => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

/** Payment periods from start up to end: [{ start, end }], at most MAX_RECURRING. */
export function recurringPeriods(frequency, start, end) {
  const step = FREQUENCIES.find(f => f.value === frequency)?.months
  if (!step || !ISO_DAY.test(start) || !ISO_DAY.test(end) || end < start) return []
  const periods = []
  for (let k = 0; periods.length < MAX_RECURRING + 1; k++) {
    const from = addMonths(start, k * step)
    if (k > 0 && from >= end) break // a payment starting on the end date would cover nothing
    const next = addMonths(start, (k + 1) * step)
    periods.push({ start: from, end: next >= end ? end : dayBefore(next) })
  }
  return periods
}

/** Problems with the recurring settings themselves (shown before any rows exist). */
export function recurringProblems(frequency, start, end, amount) {
  if (!(Number(amount) > 0)) return ['Enter the amount per payment.']
  if (!start || !end) return ['Pick a start date and an end date.']
  if (end < start) return ['The end date must be on or after the start date.']
  const count = recurringPeriods(frequency, start, end).length
  if (count > MAX_RECURRING) return [`That makes more than ${MAX_RECURRING} payments. Shorten the dates or pick a longer interval.`]
  return []
}

/**
 * One row per period, each for the fixed amount per payment (any row can be changed later,
 * for an upgrade or a pause). Each row's target date is the start of its period.
 */
export function recurringRows(frequency, start, end, amount, formatDay = d => d) {
  const scheme = FREQUENCIES.find(f => f.value === frequency)
  const periods = recurringPeriods(frequency, start, end)
  if (!scheme || !periods.length || periods.length > MAX_RECURRING) return []
  const each = Number(amount) > 0 ? String(cents(Number(amount))) : ''
  return periods.map((period, k) => {
    const row = newRow(`${scheme.noun} ${k + 1} of ${periods.length}`)
    row.amount = each
    row.description = `Covers ${formatDay(period.start)} – ${formatDay(period.end)}`
    row.due_date = period.start
    return row
  })
}

/** Problems that block saving amount-driven rows (recurring payments). */
export function amountRowProblems(rows) {
  const problems = []
  if (!rows.length) problems.push('Add at least one payment.')
  rows.forEach((row, i) => {
    if (!row.name.trim()) problems.push(`Payment ${i + 1} needs a name.`)
    if (!(Number(row.amount) > 0)) problems.push(`Payment ${i + 1} needs an amount above 0.`)
    if (!row.due_date) problems.push(`Payment ${i + 1} needs a target date (it can change later).`)
  })
  return problems
}

/* ---------- Itemized one-time payment ---------- */

/** Most items one itemized payment may list. */
export const MAX_LINE_ITEMS = 50
let itemCounter = 0
/** A new item row (name and price) for an itemized payment. `key` is a React key only. */
export const newLineItem = (name = '', price = '') => ({ key: `item-${++itemCounter}`, name, price: String(price) })
/** Sum of the item prices, rounded to the cent. */
export const lineItemsTotal = items => cents(items.reduce((sum, item) => sum + (Number(item.price) || 0), 0))

/** What is left to schedule on the deal, in its currency. */
export const freeAmount = (dealValue, existing) => cents((Number(dealValue) || 0) - existing.reduce((sum, m) => sum + (Number(m.amount) || 0), 0))

/**
 * The share an itemized payment takes: all of the free percentage when its items add up to
 * exactly the amount left on the deal, otherwise its proportion of the deal value.
 */
export function itemizedPercent(dealValue, existing, items) {
  const total = lineItemsTotal(items)
  const value = Number(dealValue) || 0
  if (!value) return 0
  if (Math.abs(total - freeAmount(value, existing)) < 0.005) return cents(100 - scheduledPercent(existing, value))
  return cents(total / value * 100)
}

/**
 * Problems that block saving an itemized payment. Only a fixed-scope payment has to add up
 * to what is left on the deal; a variable one sets the contract value instead.
 */
export function itemizedProblems(dealValue, existing, row, formatMoney = String, { fixedScope = false } = {}) {
  const problems = []
  const items = row.line_items ?? []
  if (!row.name.trim()) problems.push('The payment needs a name.')
  if (!items.length) problems.push('Add at least one item.')
  if (items.length > MAX_LINE_ITEMS) problems.push(`Use at most ${MAX_LINE_ITEMS} items.`)
  items.forEach((item, i) => {
    if (!item.name.trim()) problems.push(`Item ${i + 1} needs a name.`)
    if (!(Number(item.price) > 0)) problems.push(`Item ${i + 1} needs a price above 0.`)
  })
  if (!row.due_date) problems.push('The payment needs a target date (it can change later).')
  const total = lineItemsTotal(items)
  const free = freeAmount(dealValue, existing)
  if (fixedScope && items.length && Math.abs(total - free) >= 0.005) {
    problems.push(`The items add up to ${formatMoney(total)}, but ${formatMoney(free)} of the deal is left to schedule. ${total > free ? 'Lower' : 'Raise'} the prices by ${formatMoney(Math.abs(cents(total - free)))}, or choose "Contract value follows the items".`)
  }
  return problems
}

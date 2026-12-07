// Milestone schedule rules: a closed-won deal is billed in parts whose percentages
// total exactly 100%, and whose amounts (in the deal's currency) total exactly the deal value.

export const PRESETS = [
  { label: '30 / 40 / 30', rows: [['Downpayment', 30], ['Mid-point delivery', 40], ['Turnover', 30]] },
  { label: '50 / 50', rows: [['Downpayment', 50], ['Turnover', 50]] },
  { label: '100%', rows: [['Full payment', 100]] },
]

const EPSILON = 0.001
const cents = value => Math.round(value * 100) / 100
let rowCounter = 0
export const newRow = (name = '', percentage = '') => ({ key: `row-${++rowCounter}`, name, description: '', percentage: String(percentage), due_date: '', status: 'Pending' })

/** Percent already scheduled on a deal by saved milestones. */
export const scheduledPercent = existing => cents(existing.reduce((sum, m) => sum + (Number(m.percentage) || 0), 0))

/**
 * Peso amount for each new row. Every row gets its share rounded to the centavo, and the
 * last row takes up the rounding so saved plus new amounts equal the deal value exactly
 * once the schedule reaches 100%.
 */
export function rowAmounts(dealValue, existing, rows) {
  const value = Number(dealValue) || 0
  const amounts = rows.map(row => cents(value * (Number(row.percentage) || 0) / 100))
  const total = scheduledPercent(existing) + rows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0)
  if (rows.length && Math.abs(total - 100) < EPSILON) {
    const existingAmount = existing.reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
    const others = amounts.slice(0, -1).reduce((sum, a) => sum + a, 0)
    amounts[amounts.length - 1] = cents(value - existingAmount - others)
  }
  return amounts
}

/** Problems that block saving, in the order a person would fix them. Empty means ready. */
export function scheduleProblems(existing, rows) {
  const problems = []
  if (!rows.length) problems.push('Add at least one milestone.')
  rows.forEach((row, i) => {
    const pct = Number(row.percentage)
    if (!row.name.trim()) problems.push(`Milestone ${i + 1} needs a name.`)
    if (!(pct > 0)) problems.push(`Milestone ${i + 1} needs a percentage above 0.`)
    if (!row.due_date) problems.push(`Milestone ${i + 1} needs a target date (it can change later).`)
  })
  const total = scheduledPercent(existing) + rows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0)
  if (total > 100 + EPSILON) problems.push(`The schedule is ${cents(total)}%. Remove ${cents(total - 100)}% to reach exactly 100%.`)
  else if (total < 100 - EPSILON) problems.push(`The schedule is ${cents(total)}%. Add ${cents(100 - total)}% to reach exactly 100%.`)
  return problems
}

/** Fills a preset into the percentage still free on the deal (all of it for a new deal). */
export function presetRows(preset, existing) {
  const free = cents(100 - scheduledPercent(existing))
  if (free <= 0) return []
  if (free === 100) return preset.rows.map(([name, pct]) => newRow(name, pct))
  // Scale the preset to the remaining share, keeping the total exact on the last row.
  const scaled = preset.rows.map(([name, pct]) => newRow(name, cents(free * pct / 100)))
  const others = scaled.slice(0, -1).reduce((sum, r) => sum + Number(r.percentage), 0)
  scaled[scaled.length - 1].percentage = String(cents(free - others))
  return scaled
}

/* ---------- Recurring schemes: monthly, quarterly, semiannual ---------- */

export const FREQUENCIES = [
  { value: 'monthly', label: 'Monthly', months: 1, noun: 'Monthly payment' },
  { value: 'quarterly', label: 'Quarterly', months: 3, noun: 'Quarterly payment' },
  { value: 'semiannual', label: 'Semiannual', months: 6, noun: 'Semiannual payment' },
]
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
export function recurringProblems(frequency, start, end) {
  if (!start || !end) return ['Pick a start date and an end date.']
  if (end < start) return ['The end date must be on or after the start date.']
  const count = recurringPeriods(frequency, start, end).length
  if (count > MAX_RECURRING) return [`That makes more than ${MAX_RECURRING} payments. Shorten the dates or pick a longer interval.`]
  return []
}

/**
 * One row per period, sharing the deal's free percentage evenly (the last row takes up the
 * rounding). Each row's target date is the start of its period.
 */
export function recurringRows(frequency, start, end, existing, formatDay = d => d) {
  const scheme = FREQUENCIES.find(f => f.value === frequency)
  const periods = recurringPeriods(frequency, start, end)
  const free = cents(100 - scheduledPercent(existing))
  if (!scheme || !periods.length || periods.length > MAX_RECURRING || free <= 0) return []
  const share = Math.floor((free / periods.length) * 100) / 100
  return periods.map((period, k) => {
    const row = newRow(`${scheme.noun} ${k + 1} of ${periods.length}`, k === periods.length - 1 ? cents(free - share * (periods.length - 1)) : share)
    row.description = `Covers ${formatDay(period.start)} – ${formatDay(period.end)}`
    row.due_date = period.start
    return row
  })
}

/* ---------- Itemized one-time payment ---------- */

export const MAX_LINE_ITEMS = 50
let itemCounter = 0
export const newLineItem = (name = '', price = '') => ({ key: `item-${++itemCounter}`, name, price: String(price) })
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
  if (Math.abs(total - freeAmount(value, existing)) < 0.005) return cents(100 - scheduledPercent(existing))
  return cents(total / value * 100)
}

/** Problems that block saving an itemized payment. */
export function itemizedProblems(dealValue, existing, row, formatMoney = String) {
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
  if (items.length && Math.abs(total - free) >= 0.005) {
    problems.push(`The items add up to ${formatMoney(total)}, but ${formatMoney(free)} of the deal is left to schedule. ${total > free ? 'Lower' : 'Raise'} the prices by ${formatMoney(Math.abs(cents(total - free)))}, or change the deal value.`)
  }
  return problems
}

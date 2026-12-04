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

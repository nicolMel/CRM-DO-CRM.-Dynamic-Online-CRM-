// Pure formatting helpers for money and dates, used across the UI, PDFs and reports.
// Exports money, isDateOnly, formatDate, manilaToday and invoiceAmount. Calendar days are
// 'YYYY-MM-DD' strings in the Asia/Manila time zone.
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const MANILA = 'Asia/Manila'
const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })
const manilaDate = new Intl.DateTimeFormat('en', {
  timeZone: MANILA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Formats a number as Philippine pesos, e.g. ₱1,250.00. @param {number|string|null|undefined} value @returns {string} */
export const money = value => peso.format(Number(value ?? 0))

/**
 * True when the value is a real calendar day written as 'YYYY-MM-DD' (rejects '2026-02-30').
 * @param {unknown} value
 * @returns {boolean}
 */
export function isDateOnly(value) {
  if (typeof value !== 'string' || !DATE_ONLY.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/**
 * "Nov 29, 2026" for a 'YYYY-MM-DD' day, a Date, or a Firestore Timestamp; "—" when empty or invalid.
 * Timestamps are shown in Manila time; date-only strings are shown as written.
 * @param {string|Date|import('firebase/firestore').Timestamp|null|undefined} value
 * @returns {string}
 */
export function formatDate(value) {
  if (value == null || value === '') return '—'
  const dateOnly = typeof value === 'string' && DATE_ONLY.test(value)
  if (dateOnly && !isDateOnly(value)) return '—'
  const date = value?.toDate?.() ?? new Date(value)
  if (!Number.isFinite(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: dateOnly ? 'UTC' : MANILA })
}

/**
 * Today's date in Manila as 'YYYY-MM-DD', whatever the browser's time zone.
 * @param {Date} [now]
 * @returns {string}
 */
export function manilaToday(now = new Date()) {
  const parts = Object.fromEntries(manilaDate.formatToParts(now).map(part => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

/**
 * A billing statement's amount as a number: `amount`, or `total` on older records, else 0.
 * @param {{ amount?: number, total?: number }} invoice
 * @returns {number}
 */
export function invoiceAmount(invoice) {
  const amount = Number(invoice.amount ?? invoice.total ?? 0)
  return Number.isFinite(amount) ? amount : 0
}

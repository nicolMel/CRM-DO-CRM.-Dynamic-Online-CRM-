const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const MANILA = 'Asia/Manila'
const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })
const manilaDate = new Intl.DateTimeFormat('en', {
  timeZone: MANILA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export const money = value => peso.format(Number(value ?? 0))

export function isDateOnly(value) {
  if (typeof value !== 'string' || !DATE_ONLY.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function formatDate(value) {
  if (value == null || value === '') return '—'
  const dateOnly = typeof value === 'string' && DATE_ONLY.test(value)
  if (dateOnly && !isDateOnly(value)) return '—'
  const date = value?.toDate?.() ?? new Date(value)
  if (!Number.isFinite(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: dateOnly ? 'UTC' : MANILA })
}

export function manilaToday(now = new Date()) {
  const parts = Object.fromEntries(manilaDate.formatToParts(now).map(part => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function invoiceAmount(invoice) {
  const amount = Number(invoice.amount ?? invoice.total ?? 0)
  return Number.isFinite(amount) ? amount : 0
}

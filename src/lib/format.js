// Shared formatting + date helpers.

export const money = n =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(n || 0))

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

// Works for Firestore Timestamps, ISO date strings (YYYY-MM-DD) and Date objects.
// Date-only strings are formatted in UTC so they never shift a day.
export const formatDate = v => {
  if (!v) return '—'
  if (v.toDate) return v.toDate().toLocaleDateString('en-PH')
  if (typeof v === 'string' && DATE_ONLY.test(v)) {
    return new Date(v).toLocaleDateString('en-PH', { timeZone: 'UTC' })
  }
  return new Date(v).toLocaleDateString('en-PH')
}

// Today's calendar date in the Philippines as YYYY-MM-DD.
// (toISOString() is UTC and shows "yesterday" in Manila before 8:00 AM.)
export const manilaToday = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date())

// Overdue is not stored: a Sent invoice past its due date is shown as Overdue.
export const effectiveStatus = inv =>
  inv.status === 'Sent' && inv.due_date && inv.due_date < manilaToday() ? 'Overdue' : inv.status

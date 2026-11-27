import { useEffect, useState } from 'react'
import { isDateOnly, manilaToday } from '../lib/format.js'

const DAY_MS = 24 * 60 * 60 * 1000
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export function calendarDay(value) {
  if (value == null || value === '') return null

  if (typeof value === 'string' && DATE_ONLY.test(value)) {
    return isDateOnly(value) ? Date.parse(value) / DAY_MS : null
  }
  const date = value?.toDate?.() ?? new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  return Date.parse(manilaToday(date)) / DAY_MS
}

export function useWorkspaceDay() {
  const [day, setDay] = useState(() => calendarDay(new Date()))

  useEffect(() => {
    const midnight = Date.parse(`${manilaToday()}T00:00:00+08:00`) + DAY_MS
    const timer = window.setTimeout(() => setDay(calendarDay(new Date())), midnight - Date.now() + 10)
    return () => window.clearTimeout(timer)
  }, [day])

  return day
}

export function isOverdueInvoice(invoice, today) {
  const dueDay = calendarDay(invoice.due_date)
  const status = String(invoice.status ?? '').trim().toLowerCase()
  return dueDay !== null && dueDay < today && status === 'sent'
}

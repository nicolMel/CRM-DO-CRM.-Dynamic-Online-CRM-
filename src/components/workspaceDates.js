// Calendar-day arithmetic for the dashboard, in Manila time. A "calendar day number" is the
// number of whole days since 1970-01-01, so day differences are plain subtraction.
// Exports calendarDay, the useWorkspaceDay hook, and isDelayedStatement. No Firestore access.
import { useEffect, useState } from 'react'
import { isDateOnly, manilaToday } from '../lib/format.js'
import { statementStatus } from '../lib/statements.js'

const DAY_MS = 24 * 60 * 60 * 1000
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/**
 * The calendar day number of a 'YYYY-MM-DD' string, Date, or Firestore Timestamp (timestamps
 * are read as their Manila date). Null when empty or invalid.
 * @param {string|Date|import('firebase/firestore').Timestamp|null|undefined} value
 * @returns {number|null}
 */
export function calendarDay(value) {
  if (value == null || value === '') return null

  if (typeof value === 'string' && DATE_ONLY.test(value)) {
    return isDateOnly(value) ? Date.parse(value) / DAY_MS : null
  }
  const date = value?.toDate?.() ?? new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  return Date.parse(manilaToday(date)) / DAY_MS
}

/**
 * React hook: today's calendar day number in Manila, updated automatically just after midnight
 * so due-date chips and "delayed" flags change without a reload.
 * @returns {number}
 */
export function useWorkspaceDay() {
  const [day, setDay] = useState(() => calendarDay(new Date()))

  useEffect(() => {
    const midnight = Date.parse(`${manilaToday()}T00:00:00+08:00`) + DAY_MS
    const timer = window.setTimeout(() => setDay(calendarDay(new Date())), midnight - Date.now() + 10)
    return () => window.clearTimeout(timer)
  }, [day])

  return day
}

/** An issued billing statement more than 30 days after its issue date, still unpaid. */
export const isDelayedStatement = (statement, today) => statementStatus(statement, today) === 'Delayed'

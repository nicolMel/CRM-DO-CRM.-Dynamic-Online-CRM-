// The current USD → PHP rate, used to show PHP equivalents of USD deals and to total
// everything in PHP. Source: the free open.er-api.com feed (no key, updated daily).
// The last rate is kept in this browser for 12 hours so the feed is called rarely, and is
// used as a fallback if the feed cannot be reached.
import { createContext, useContext, useEffect, useState } from 'react'

const FEED = 'https://open.er-api.com/v6/latest/USD'
const STORAGE_KEY = 'eacomm-crm:usd-php-rate'
const MAX_AGE_MS = 12 * 60 * 60 * 1000
/** Used only when the feed has never been reached from this browser. */
export const FALLBACK_RATE = 58

function readSaved() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null')
    return saved && Number.isFinite(saved.rate) && saved.rate > 0 ? saved : null
  } catch {
    return null
  }
}

/**
 * @returns {{ rate: number, asOf: string, source: 'live' | 'saved' | 'fallback' }}
 */
export function useUsdRate() {
  const [state, setState] = useState(() => {
    const saved = readSaved()
    return saved ? { rate: saved.rate, asOf: saved.asOf, source: 'saved' } : { rate: FALLBACK_RATE, asOf: '', source: 'fallback' }
  })

  useEffect(() => {
    const saved = readSaved()
    if (saved && Date.now() - saved.fetchedAt < MAX_AGE_MS) return
    const controller = new AbortController()
    fetch(FEED, { signal: controller.signal })
      .then(response => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then(body => {
        const rate = Number(body?.rates?.PHP)
        if (!(rate > 0)) return
        const asOf = body.time_last_update_utc ? new Date(body.time_last_update_utc).toISOString().slice(0, 10) : ''
        try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ rate, asOf, fetchedAt: Date.now() })) } catch { /* storage unavailable */ }
        setState({ rate, asOf, source: 'live' })
      })
      .catch(() => { /* keep the saved or fallback rate */ })
    return () => controller.abort()
  }, [])

  return state
}

export const RateContext = createContext({ rate: FALLBACK_RATE, asOf: '', source: 'fallback' })
export const useRate = () => useContext(RateContext)

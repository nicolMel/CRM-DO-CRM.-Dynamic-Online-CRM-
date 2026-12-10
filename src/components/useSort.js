// React hook for sorting table rows by a clicked column header (used with SortTh in ui.jsx).
// Exports useSort (default). No Firestore access.
import { useState } from 'react'

/** Turns a table value into something comparable: dates and Firestore timestamps become numbers. */
function comparable(value) {
  if (value == null || value === '') return null
  if (typeof value?.toMillis === 'function') return value.toMillis()
  if (value instanceof Date) return value.getTime()
  return value
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/**
 * Sorts table rows by a clicked column. `columns` maps a column key to a function that reads the
 * value to sort by. Rows keep their original order until a header is clicked; clicking the same
 * header again flips the direction. Empty values always go last.
 * @template T
 * @param {T[]} items
 * @param {Record<string, (row: T) => any>} columns  Column key to value reader.
 * @param {{ onChange?: () => void }} [options]  onChange runs on every header click (e.g. to reset paging).
 * @returns {{ items: T[], key: string, dir: 'asc'|'desc', toggle: (key: string) => void }}
 */
export default function useSort(items, columns, { onChange } = {}) {
  const [sort, setSort] = useState({ key: '', dir: 'asc' })

  // Tables hold at most a few hundred rows, so sorting on every render is cheap.
  const read = columns[sort.key]
  const factor = sort.dir === 'asc' ? 1 : -1
  const sorted = !read ? items : [...items].sort((a, b) => {
      const x = comparable(read(a))
      const y = comparable(read(b))
      if (x === null && y === null) return 0
      if (x === null) return 1
      if (y === null) return -1
      const order = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
      return order * factor
    })

  function toggle(key) {
    setSort(current => ({ key, dir: current.key === key && current.dir === 'asc' ? 'desc' : 'asc' }))
    onChange?.()
  }

  return { items: sorted, key: sort.key, dir: sort.dir, toggle }
}

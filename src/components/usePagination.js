// React hook for client-side paging of table rows (used with the Pager component in ui.jsx).
// Exports usePagination (default). No Firestore access.
import { useState } from 'react'

/**
 * Splits a list into pages of `size`; jumps back to the first page when the list shrinks past the page.
 * @template T
 * @param {T[]} items
 * @param {number} [size]  Rows per page.
 * @returns {{ page: number, pages: number, total: number, size: number, items: T[], setPage: (next: number) => void }}
 *          `page` is zero-based; `items` is the current page's rows.
 */
export default function usePagination(items, size = 15) {
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(page, pages - 1)
  return {
    page: current,
    pages,
    total: items.length,
    size,
    items: items.slice(current * size, current * size + size),
    setPage: next => setPage(Math.max(0, Math.min(pages - 1, next))),
  }
}

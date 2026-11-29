import { useState } from 'react'

/** Splits a list into pages of `size`; jumps back to the first page when the list shrinks past the page. */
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

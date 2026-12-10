// Search box in the top bar (UI component): a keyboard-friendly combobox over the clients,
// deals and billing statements already loaded in the browser. No extra Firestore reads.
// Exports the GlobalSearch component.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Search, Building2, BriefcaseBusiness, Receipt } from 'lucide-react'
import { invoiceAmount } from '../lib/format.js'
import { currencyOf, formatAmount } from '../lib/currency.js'
import { contactsOf, contactSearchText, primaryContactOf } from '../lib/contacts.js'

const PER_GROUP = 4
const matches = (query, ...fields) => fields.some(field => String(field ?? '').toLowerCase().includes(query))

/**
 * Searches clients, deals and billing statements already loaded in the workspace and jumps to the result.
 * Shows up to four matches per group; arrow keys move, Enter opens, Escape closes.
 * @param {object} props
 * @param {object[]} props.clients
 * @param {object[]} props.deals
 * @param {object[]} props.invoices   Billing statements.
 * @param {(client: object) => void} props.onClient
 * @param {(deal: object) => void} props.onDeal
 * @param {(invoice: object) => void} props.onInvoice
 */
export default function GlobalSearch({ clients, deals, invoices, onClient, onDeal, onInvoice }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const boxRef = useRef(null)
  const listId = useId()

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return [
      ...clients.filter(c => matches(q, c.company_name, c.industry, contactSearchText(c))).slice(0, PER_GROUP)
        .map(c => {
          // Show the contact that matched, so searching a person's name explains why the company appears.
          const contact = contactsOf(c).find(person => matches(q, person.name, person.email, person.phone, person.position)) ?? primaryContactOf(c)
          const meta = contact ? [contact.name, contact.position || contact.email].filter(Boolean).join(' · ') : c.industry || ''
          return { key: 'c' + c.id, group: 'Clients', icon: Building2, title: c.company_name || 'Unnamed client', meta, pick: () => onClient(c) }
        }),
      ...deals.filter(d => matches(q, d.title, d.client_name, d.stage)).slice(0, PER_GROUP)
        .map(d => ({ key: 'd' + d.id, group: 'Deals', icon: BriefcaseBusiness, title: d.title || 'Untitled deal', meta: `${d.client_name || 'No client'} · ${d.stage || 'Lead'} · ${formatAmount(d.value, currencyOf(d))}`, pick: () => onDeal(d) })),
      ...invoices.filter(i => matches(q, i.invoice_number, i.client_name, i.deal_title, i.project)).slice(0, PER_GROUP)
        .map(i => ({ key: 'i' + i.id, group: 'Billing statements', icon: Receipt, title: i.invoice_number || 'Billing statement', meta: `${i.client_name || ''} · ${formatAmount(invoiceAmount(i), currencyOf(i))}`, pick: () => onInvoice(i) })),
    ]
  }, [query, clients, deals, invoices, onClient, onDeal, onInvoice])

  // Ctrl+K (or ⌘K) jumps to the search box from anywhere.
  useEffect(() => {
    const onKey = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    const onPointer = event => { if (!boxRef.current?.contains(event.target)) setOpen(false) }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [])

  function choose(result) {
    result.pick()
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') { setOpen(false); event.currentTarget.blur(); return }
    if (!results.length) return
    if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setActive(i => (i + 1) % results.length) }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive(i => (i - 1 + results.length) % results.length) }
    if (event.key === 'Enter') { event.preventDefault(); choose(results[Math.min(active, results.length - 1)]) }
  }

  const showPanel = open && query.trim() !== ''
  const activeIndex = Math.min(active, Math.max(0, results.length - 1))

  return (
    <div className="global-search" ref={boxRef}>
      <Search size={17} aria-hidden="true" />
      <input ref={inputRef} type="search" value={query} placeholder="Search clients, deals, billing…"
        role="combobox" aria-label="Search the workspace" aria-expanded={showPanel} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={showPanel && results.length ? `${listId}-${activeIndex}` : undefined}
        onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true) }}
        onFocus={() => setOpen(true)} onKeyDown={onKeyDown} />
      <kbd aria-hidden="true">Ctrl K</kbd>
      {showPanel && (
        <div className="search-panel" id={listId} role="listbox" aria-label="Search results">
          {results.length === 0 ? <p className="search-empty">No clients, deals or billing statements match “{query.trim()}”.</p> : results.map((result, index) => {
            const Icon = result.icon
            return (
              <div key={result.key}>
                {(index === 0 || results[index - 1].group !== result.group) && <span className="search-group">{result.group}</span>}
                <button type="button" id={`${listId}-${index}`} role="option" aria-selected={index === activeIndex} tabIndex={-1}
                  onMouseEnter={() => setActive(index)} onClick={() => choose(result)}>
                  <Icon size={16} aria-hidden="true" />
                  <span><b>{result.title}</b><small>{result.meta}</small></span>
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

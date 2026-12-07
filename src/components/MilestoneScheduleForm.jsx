import { useId, useState } from 'react'
import { Plus, Trash2, Lock } from 'lucide-react'
import {
  PRESETS, FREQUENCIES, MAX_LINE_ITEMS, newRow, newLineItem, presetRows, rowAmounts, scheduleProblems, scheduledPercent,
  recurringRows, recurringProblems, itemizedPercent, itemizedProblems, lineItemsTotal, freeAmount,
} from '../lib/milestoneSchedule.js'
import { currencyOf, formatAmount } from '../lib/currency.js'
import { milestoneLabel } from '../lib/statements.js'

const SCHEMES = [
  { value: 'milestones', label: 'Milestones', hint: 'Split by percentage, such as 30 / 40 / 30.' },
  { value: 'recurring', label: 'Recurring', hint: 'Equal monthly, quarterly, or semiannual payments between two dates.' },
  { value: 'itemized', label: 'Itemized one-time', hint: 'One payment made of listed items and prices.' },
]

const itemizedRow = () => ({ ...newRow('One-time payment', ''), line_items: [newLineItem()] })

/*
 * Builds a deal's whole payment schedule at once. Saved milestones stay locked and count
 * toward the total; Save only unlocks when everything adds up to exactly 100%.
 * Three schemes fill the rows: percentage milestones, recurring payments with automatic
 * target dates, or one itemized payment.
 */
export default function MilestoneScheduleForm({ deals, milestonesFor, formatDate, busy, error, onSave, onCancel, initialDealId = '' }) {
  const [dealId, setDealId] = useState(initialDealId)
  const [scheme, setScheme] = useState('milestones')
  const [recurring, setRecurring] = useState({ frequency: 'monthly', start: '', end: '' })
  const [rows, setRows] = useState(() => (initialDealId ? presetRows(PRESETS[0], milestonesFor(initialDealId)) : []))
  const [showProblems, setShowProblems] = useState(false)
  const totalId = useId()

  const deal = deals.find(d => d.id === dealId)
  const formatMoney = value => formatAmount(value, currencyOf(deal))
  const existing = deal ? milestonesFor(deal.id) : []
  const used = scheduledPercent(existing)
  const free = Math.round((100 - used) * 100) / 100

  // An itemized payment's share follows its items.
  const shaped = rows.map(row => (row.line_items ? { ...row, percentage: String(itemizedPercent(deal?.value, existing, row.line_items)) } : row))
  const amounts = deal ? rowAmounts(deal.value, existing, shaped).map((amount, i) => (shaped[i].line_items ? lineItemsTotal(shaped[i].line_items) : amount)) : []
  const total = Math.round((used + shaped.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0)) * 100) / 100
  const problems = !deal ? ['Select a closed-won deal.']
    : scheme === 'itemized' ? (shaped[0] ? itemizedProblems(deal.value, existing, shaped[0], formatMoney) : ['Add the payment.'])
      : scheme === 'recurring' && !rows.length ? recurringProblems(recurring.frequency, recurring.start, recurring.end)
        : scheduleProblems(existing, shaped)
  const ready = problems.length === 0

  function rowsFor(nextScheme, picked, settings = recurring) {
    const saved = picked ? milestonesFor(picked.id) : []
    if (!picked) return []
    if (nextScheme === 'recurring') return recurringRows(settings.frequency, settings.start, settings.end, saved, formatDate)
    if (nextScheme === 'itemized') return scheduledPercent(saved) < 100 ? [itemizedRow()] : []
    return presetRows(PRESETS[0], saved)
  }

  function chooseDeal(id) {
    setDealId(id)
    setShowProblems(false)
    setRows(rowsFor(scheme, deals.find(d => d.id === id)))
  }
  function chooseScheme(value) {
    setScheme(value)
    setShowProblems(false)
    setRows(rowsFor(value, deal))
  }
  function changeRecurring(field, value) {
    const next = { ...recurring, [field]: value }
    setRecurring(next)
    setRows(rowsFor('recurring', deal, next))
  }
  const update = (key, field, value) => setRows(list => list.map(r => (r.key === key ? { ...r, [field]: value } : r)))
  const updateItem = (rowKey, itemKey, field, value) => setRows(list => list.map(r => (r.key === rowKey
    ? { ...r, line_items: r.line_items.map(item => (item.key === itemKey ? { ...item, [field]: value } : item)) } : r)))

  function submit(event) {
    event.preventDefault()
    if (!ready) { setShowProblems(true); return }
    onSave(deal, shaped.map((row, i) => ({
      name: row.name.trim(),
      description: (row.description ?? '').trim(),
      percentage: Number(row.percentage),
      amount: amounts[i],
      due_date: row.due_date,
      status: row.status,
      ...(row.line_items ? { line_items: row.line_items.map(item => ({ name: item.name.trim(), amount: Math.round(Number(item.price) * 100) / 100 })) } : {}),
    })))
  }

  const statusSelect = (row, label) => (
    <select aria-label={label} value={row.status} onChange={e => update(row.key, 'status', e.target.value)}>
      <option value="Pending">Pending</option><option value="Ready to Invoice">Ready to bill</option>
    </select>
  )

  return (
    <form onSubmit={submit} className="schedule-form" noValidate>
      <label className="field">
        <span>Closed-won deal</span>
        <select value={dealId} onChange={e => chooseDeal(e.target.value)} required>
          <option value="">Select a deal to schedule</option>
          {deals.map(d => {
            const left = Math.round((100 - scheduledPercent(milestonesFor(d.id))) * 100) / 100
            return <option key={d.id} value={d.id} disabled={left <= 0}>{d.title} — {d.client_name} ({left <= 0 ? 'fully scheduled' : `${left}% left`})</option>
          })}
        </select>
      </label>

      {deal && (
        <>
          <div className="scheme-switch" role="radiogroup" aria-label="Payment scheme">
            {SCHEMES.map(s => (
              <button key={s.value} type="button" role="radio" aria-checked={scheme === s.value} onClick={() => chooseScheme(s.value)}>
                <b>{s.label}</b><small>{s.hint}</small>
              </button>
            ))}
          </div>

          <div className="schedule-summary">
            <span>Contract value <b>{formatMoney(deal.value)}</b>{used > 0 && <small> · {formatMoney(freeAmount(deal.value, existing))} ({free}%) left to schedule</small>}{currencyOf(deal) === 'USD' && <small> (USD deal: payments are billed in USD)</small>}</span>
            {scheme === 'milestones' && (
              <div className="schedule-presets" role="group" aria-label="Quick splits">
                {PRESETS.map(p => <button key={p.label} type="button" className="small-action" onClick={() => setRows(presetRows(p, existing))}>{p.label}</button>)}
              </div>
            )}
          </div>

          {scheme === 'recurring' && (
            <div className="recurring-settings">
              <label className="field"><span>Every</span>
                <select value={recurring.frequency} onChange={e => changeRecurring('frequency', e.target.value)}>
                  {FREQUENCIES.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
              </label>
              <label className="field"><span>Start date</span><input type="date" value={recurring.start} onChange={e => changeRecurring('start', e.target.value)} aria-invalid={showProblems && !recurring.start} /></label>
              <label className="field"><span>End date</span><input type="date" value={recurring.end} min={recurring.start || undefined} onChange={e => changeRecurring('end', e.target.value)} aria-invalid={showProblems && (!recurring.end || recurring.end < recurring.start)} /></label>
              <p className="recurring-note">{rows.length
                ? `${rows.length} ${rows.length === 1 ? 'payment' : 'payments'} of about ${formatMoney(amounts[0] ?? 0)}, each due at the start of its period. You can still edit any row below.`
                : 'Target dates are set automatically: each payment is due at the start of its period.'}</p>
            </div>
          )}

          {scheme === 'itemized' ? (
            <div className="schedule-table">
              {existing.length > 0 && <LockedRows existing={existing} formatMoney={formatMoney} formatDate={formatDate} />}
              {shaped.map(row => {
                const itemsTotal = lineItemsTotal(row.line_items)
                return (
                  <div key={row.key} className="itemized-payment">
                    <div className="itemized-head">
                      <label className="field"><span>Payment name</span><input value={row.name} onChange={e => update(row.key, 'name', e.target.value)} aria-invalid={showProblems && !row.name.trim()} /></label>
                      <label className="field"><span>Target date</span><input type="date" value={row.due_date} onChange={e => update(row.key, 'due_date', e.target.value)} aria-invalid={showProblems && !row.due_date} /></label>
                      <label className="field"><span>Status</span>{statusSelect(row, 'Payment status')}</label>
                    </div>
                    <label className="field"><span>Description (optional)</span><input value={row.description ?? ''} maxLength={300} onChange={e => update(row.key, 'description', e.target.value)} placeholder="Shown under the payment name on the billing statement" /></label>
                    <div className="line-items" role="table" aria-label="Items">
                      <div className="line-item line-item-head" role="row"><span role="columnheader">Item</span><span role="columnheader">Price ({currencyOf(deal)})</span><span role="columnheader"><span className="sr-only">Remove</span></span></div>
                      {row.line_items.map((item, i) => (
                        <div key={item.key} className="line-item" role="row">
                          <span role="cell"><input aria-label={`Item ${i + 1} name`} value={item.name} onChange={e => updateItem(row.key, item.key, 'name', e.target.value)} placeholder="e.g. Laptop, license, installation" aria-invalid={showProblems && !item.name.trim()} /></span>
                          <span role="cell"><input aria-label={`Item ${i + 1} price`} type="number" min="0.01" step="0.01" inputMode="decimal" value={item.price} onChange={e => updateItem(row.key, item.key, 'price', e.target.value)} aria-invalid={showProblems && !(Number(item.price) > 0)} /></span>
                          <span role="cell"><button type="button" className="icon-btn" disabled={row.line_items.length === 1} onClick={() => update(row.key, 'line_items', row.line_items.filter(x => x.key !== item.key))} aria-label={`Remove item ${i + 1}`} title="Remove"><Trash2 size={15} /></button></span>
                        </div>
                      ))}
                      <div className="line-item line-item-total" role="row"><span role="cell">Total</span><span role="cell" className="num">{formatMoney(itemsTotal)}</span><span role="cell" /></div>
                    </div>
                    {row.line_items.length < MAX_LINE_ITEMS && <button type="button" className="outline schedule-add" onClick={() => update(row.key, 'line_items', [...row.line_items, newLineItem()])}><Plus size={15} aria-hidden="true" /> Add item</button>}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="schedule-table" role="table" aria-label="Payment schedule">
              <div className="schedule-head" role="row">
                <span role="columnheader">{scheme === 'recurring' ? 'Payment' : 'Milestone'}</span><span role="columnheader">Share</span><span role="columnheader">Amount</span>
                <span role="columnheader">Target date</span><span role="columnheader">Status</span><span role="columnheader"><span className="sr-only">Remove</span></span>
              </div>

              <LockedRows existing={existing} formatMoney={formatMoney} formatDate={formatDate} />

              {rows.map((row, i) => (
                <div key={row.key} className="schedule-row" role="row">
                  <span role="cell" className="schedule-name">
                    <input aria-label={`Milestone ${i + 1} name`} value={row.name} onChange={e => update(row.key, 'name', e.target.value)} placeholder="e.g. Downpayment" aria-invalid={showProblems && !row.name.trim()} />
                    <input aria-label={`Milestone ${i + 1} description`} value={row.description ?? ''} maxLength={300} onChange={e => update(row.key, 'description', e.target.value)} placeholder="Description (optional)" title="Shown under the milestone name on the billing statement" className="schedule-desc-input" />
                  </span>
                  <span role="cell" className="pct-input"><input aria-label={`Milestone ${i + 1} percentage`} type="number" min="0.01" max="100" step="0.01" inputMode="decimal" value={row.percentage} onChange={e => update(row.key, 'percentage', e.target.value)} aria-invalid={showProblems && !(Number(row.percentage) > 0)} /><i aria-hidden="true">%</i></span>
                  <span role="cell" className="num">{formatMoney(amounts[i] ?? 0)}</span>
                  <span role="cell"><input aria-label={`Milestone ${i + 1} target date (tentative)`} type="date" value={row.due_date} onChange={e => update(row.key, 'due_date', e.target.value)} aria-invalid={showProblems && !row.due_date} /></span>
                  <span role="cell">{statusSelect(row, `Milestone ${i + 1} status`)}</span>
                  <span role="cell"><button type="button" className="icon-btn" onClick={() => setRows(list => list.filter(r => r.key !== row.key))} aria-label={`Remove milestone ${i + 1}`} title="Remove"><Trash2 size={15} /></button></span>
                </div>
              ))}
            </div>
          )}

          {scheme === 'milestones' && used < 100 && <button type="button" className="outline schedule-add" onClick={() => setRows(list => [...list, newRow()])}><Plus size={15} aria-hidden="true" /> Add milestone</button>}

          {/* Running total: green at exactly 100%, red when over. */}
          <div className="schedule-total" id={totalId} data-state={Math.abs(total - 100) < 0.001 ? 'exact' : total > 100 ? 'over' : 'under'} role="status">
            <div className="schedule-meter" aria-hidden="true"><span style={{ width: `${Math.min(100, used)}%` }} className="is-saved" /><span style={{ width: `${Math.max(0, Math.min(100, total) - Math.min(100, used))}%` }} /></div>
            <b>{total}% of 100%</b>
            <span>{Math.abs(total - 100) < 0.001 ? 'Adds up to 100%' : total > 100 ? `${Math.round((total - 100) * 100) / 100}% over` : `${Math.round((100 - total) * 100) / 100}% left to schedule`}</span>
          </div>
        </>
      )}

      {showProblems && problems.length > 0 && <ul className="schedule-problems" role="alert">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
      {error && <p className="form-note" role="alert">{error}</p>}

      <div className="form-actions">
        <button type="button" className="outline" onClick={onCancel}>Cancel</button>
        <button className="primary" disabled={busy || !deal} aria-describedby={deal ? totalId : undefined}>
          {busy ? 'Saving…' : scheme === 'itemized' ? 'Save payment' : rows.length > 1 ? `Save ${rows.length} ${scheme === 'recurring' ? 'payments' : 'milestones'}` : 'Save milestone'}
        </button>
      </div>
    </form>
  )
}

function LockedRows({ existing, formatMoney, formatDate }) {
  return existing.map(m => (
    <div key={m.id} className="schedule-row is-locked" role="row" title="Already saved. Change it from the Milestones table.">
      <span role="cell"><Lock size={13} aria-hidden="true" /> {m.name}{m.description && <small className="schedule-desc">{m.description}</small>}</span>
      <span role="cell">{Number(m.percentage)}%</span>
      <span role="cell" className="num">{formatMoney(m.amount)}</span>
      <span role="cell">{formatDate(m.due_date)}</span>
      <span role="cell">{milestoneLabel(m.status)}</span>
      <span role="cell" />
    </div>
  ))
}

// "Create milestone payments" form (UI component), shown in a modal. Builds a closed-won deal's
// payment schedule in one of three ways (milestones, recurring, itemized) using the pure rules
// in lib/milestoneSchedule.js; the parent saves it with services/milestones.js createSchedule.
// Exports the MilestoneScheduleForm component.
import { useId, useState } from 'react'
import { Plus, Trash2, Lock, ArrowRight } from 'lucide-react'
import {
  PRESETS, FREQUENCIES, MAX_LINE_ITEMS, newRow, newLineItem, presetRows, rowAmounts, scheduleProblems, scheduledPercent,
  scheduledAmount, shareOf, contractFromAmounts, recurringRows, recurringProblems, amountRowProblems,
  itemizedPercent, itemizedProblems, lineItemsTotal, freeAmount,
} from '../lib/milestoneSchedule.js'
import { currencyOf, formatAmount } from '../lib/currency.js'
import { milestoneLabel } from '../lib/statements.js'

const SCHEMES = [
  { value: 'milestones', label: 'Milestones', hint: 'Fixed scope: split the deal value by percentage, such as 30 / 40 / 30.' },
  { value: 'recurring', label: 'Recurring', hint: 'A fixed amount every month, quarter, or half-year. The contract value follows.' },
  { value: 'itemized', label: 'Itemized one-time', hint: 'One payment made of listed items and prices.' },
]

const cents = value => Math.round(value * 100) / 100
const itemizedRow = () => ({ ...newRow('One-time payment', ''), line_items: [newLineItem()] })

/**
 * Builds a deal's payment schedule. Saved milestones stay locked and count toward the total.
 * - Milestones (fixed scope) split the deal value by percentage and must reach exactly 100%.
 * - Recurring payments take a fixed amount per period; the contract value is worked out from
 *   them (saved amounts plus the new payments), never the other way around.
 * - An itemized payment either sets the contract value (variable work) or, with fixed scope
 *   on, must add up to what is left on the deal.
 * @param {object} props
 * @param {object[]} props.deals        Closed-won deals that can be scheduled.
 * @param {(dealId: string) => object[]} props.milestonesFor  A deal's saved milestones.
 * @param {(value: any) => string} props.formatDate
 * @param {boolean} props.busy          Disables saving while a save is running.
 * @param {string} [props.error]        Save error from the parent.
 * @param {(deal: object, rows: object[], contractValue: number|null) => void} props.onSave
 *        contractValue is the new deal value for amount-driven schedules, else null.
 * @param {() => void} props.onCancel
 * @param {string} [props.initialDealId]  Deal to preselect.
 */
export default function MilestoneScheduleForm({ deals, milestonesFor, formatDate, busy, error, onSave, onCancel, initialDealId = '' }) {
  const [dealId, setDealId] = useState(initialDealId)
  const [scheme, setScheme] = useState('milestones')
  const [recurring, setRecurring] = useState({ frequency: 'monthly', amount: '', start: '', end: '' })
  const [itemizedFixed, setItemizedFixed] = useState(false)
  const [rows, setRows] = useState(() => {
    const first = deals.find(d => d.id === initialDealId)
    return first ? presetRows(PRESETS[0], milestonesFor(first.id), first.value) : []
  })
  const [showProblems, setShowProblems] = useState(false)
  const totalId = useId()

  const deal = deals.find(d => d.id === dealId)
  const currency = currencyOf(deal)
  const formatMoney = value => formatAmount(value, currency)
  const value = Number(deal?.value) || 0
  const existing = deal ? milestonesFor(deal.id) : []
  const used = scheduledPercent(existing, value)
  const free = cents(100 - used)
  // Recurring and variable itemized payments set the contract value from their amounts.
  const amountDriven = scheme === 'recurring' || (scheme === 'itemized' && !itemizedFixed)

  let shaped, amounts, newValue
  if (amountDriven) {
    amounts = rows.map(row => (row.line_items ? lineItemsTotal(row.line_items) : cents(Number(row.amount) || 0)))
    const contract = contractFromAmounts(existing, amounts)
    newValue = contract.value
    shaped = rows.map((row, i) => ({ ...row, percentage: String(contract.shares[i]) }))
  } else {
    // A fixed-scope itemized payment's share follows its items.
    shaped = rows.map(row => (row.line_items ? { ...row, percentage: String(itemizedPercent(value, existing, row.line_items)) } : row))
    amounts = deal ? rowAmounts(value, existing, shaped).map((amount, i) => (shaped[i].line_items ? lineItemsTotal(shaped[i].line_items) : amount)) : []
    newValue = value
  }
  const savedShare = amountDriven ? (newValue > 0 ? cents(scheduledAmount(existing) / newValue * 100) : 0) : used
  const total = amountDriven ? (rows.length && newValue > 0 ? 100 : savedShare) : cents(used + shaped.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0))
  const valueChanges = Boolean(deal) && amountDriven && Math.abs(newValue - value) >= 0.005

  const problems = !deal ? ['Select a closed-won deal.']
    : scheme === 'itemized' ? (shaped[0] ? itemizedProblems(value, existing, shaped[0], formatMoney, { fixedScope: itemizedFixed }) : ['Add the payment.'])
      : scheme === 'recurring' ? (rows.length ? amountRowProblems(rows) : recurringProblems(recurring.frequency, recurring.start, recurring.end, recurring.amount))
        : scheduleProblems(existing, shaped, value)
  const ready = problems.length === 0

  function rowsFor(nextScheme, picked, settings = recurring) {
    if (!picked) return []
    const saved = milestonesFor(picked.id)
    if (nextScheme === 'recurring') return recurringRows(settings.frequency, settings.start, settings.end, settings.amount, formatDate)
    if (nextScheme === 'itemized') return [itemizedRow()]
    return presetRows(PRESETS[0], saved, picked.value)
  }

  function chooseDeal(id) {
    setDealId(id)
    setShowProblems(false)
    setRows(rowsFor(scheme, deals.find(d => d.id === id)))
  }
  function chooseScheme(next) {
    setScheme(next)
    setShowProblems(false)
    setRows(rowsFor(next, deal))
  }
  function changeRecurring(field, next) {
    const settings = { ...recurring, [field]: next }
    setRecurring(settings)
    setRows(rowsFor('recurring', deal, settings))
  }
  const update = (key, field, next) => setRows(list => list.map(r => (r.key === key ? { ...r, [field]: next } : r)))
  const updateItem = (rowKey, itemKey, field, next) => setRows(list => list.map(r => (r.key === rowKey
    ? { ...r, line_items: r.line_items.map(item => (item.key === itemKey ? { ...item, [field]: next } : item)) } : r)))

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
      ...(row.line_items ? { line_items: row.line_items.map(item => ({ name: item.name.trim(), amount: cents(Number(item.price)) })) } : {}),
    })), amountDriven ? newValue : null)
  }

  const statusSelect = (row, label) => (
    <select aria-label={label} value={row.status} onChange={e => update(row.key, 'status', e.target.value)}>
      <option value="Pending">Pending</option><option value="Ready to Invoice">Ready to bill</option>
    </select>
  )
  const recurringTotal = cents(amounts.reduce((sum, a) => sum + a, 0))
  const label = scheme === 'recurring' ? 'Payment' : 'Milestone'

  return (
    <form onSubmit={submit} className="schedule-form" noValidate>
      <label className="field">
        <span>Closed-won deal</span>
        <select value={dealId} onChange={e => chooseDeal(e.target.value)} required>
          <option value="">Select a deal to schedule</option>
          {deals.map(d => {
            const left = cents(100 - scheduledPercent(milestonesFor(d.id), d.value))
            return <option key={d.id} value={d.id}>{d.title} — {d.client_name} ({left <= 0 ? 'fully scheduled' : `${left}% left`})</option>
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
            {valueChanges ? (
              <span className="contract-change">Contract value <s>{formatMoney(value)}</s> <ArrowRight size={14} aria-hidden="true" /> <b>{formatMoney(newValue)}</b>
                <small> · {existing.length ? `${formatMoney(scheduledAmount(existing))} already scheduled + ` : ''}{formatMoney(recurringTotal)} in new payments{currency === 'USD' ? ' (USD deal: billed in USD)' : ''}</small></span>
            ) : (
              <span>Contract value <b>{formatMoney(value)}</b>{used > 0 && !amountDriven && <small> · {formatMoney(freeAmount(value, existing))} ({free}%) left to schedule</small>}{currency === 'USD' && <small> (USD deal: payments are billed in USD)</small>}</span>
            )}
            {scheme === 'milestones' && used < 100 && (
              <div className="schedule-presets" role="group" aria-label="Quick splits">
                {PRESETS.map(p => <button key={p.label} type="button" className="small-action" onClick={() => setRows(presetRows(p, existing, value))}>{p.label}</button>)}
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
              <label className="field"><span>Amount per payment ({currency})</span>
                <input type="number" min="0.01" step="0.01" inputMode="decimal" value={recurring.amount} onChange={e => changeRecurring('amount', e.target.value)} aria-invalid={showProblems && !(Number(recurring.amount) > 0)} placeholder="e.g. 50000" />
              </label>
              <label className="field"><span>Start date</span><input type="date" value={recurring.start} onChange={e => changeRecurring('start', e.target.value)} aria-invalid={showProblems && !recurring.start} /></label>
              <label className="field"><span>End date</span><input type="date" value={recurring.end} min={recurring.start || undefined} onChange={e => changeRecurring('end', e.target.value)} aria-invalid={showProblems && (!recurring.end || recurring.end < recurring.start)} /></label>
              <p className="recurring-note">{rows.length
                ? `${rows.length} ${rows.length === 1 ? 'payment' : 'payments'} × ${formatMoney(Number(recurring.amount) || 0)} = ${formatMoney(recurringTotal)}. Each is due at the start of its period. Change any row below for an upgrade, a discount, or a paused month.`
                : 'Enter the amount per payment and the dates. Target dates are set automatically: each payment is due at the start of its period.'}</p>
            </div>
          )}

          {scheme === 'itemized' ? (
            <div className="schedule-table">
              <div className="itemized-mode" role="radiogroup" aria-label="Contract value">
                <button type="button" role="radio" aria-checked={!itemizedFixed} onClick={() => setItemizedFixed(false)}>
                  <b>Contract value follows the items</b><small>For ongoing or variable work. The contract value becomes what is already scheduled plus these items.</small>
                </button>
                <button type="button" role="radio" aria-checked={itemizedFixed} onClick={() => setItemizedFixed(true)}>
                  <b>Fixed scope</b><small>The items must add up to the {formatMoney(freeAmount(value, existing))} left on the deal.</small>
                </button>
              </div>
              {existing.length > 0 && <LockedRows existing={existing} dealValue={newValue} formatMoney={formatMoney} formatDate={formatDate} />}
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
                      <div className="line-item line-item-head" role="row"><span role="columnheader">Item</span><span role="columnheader">Price ({currency})</span><span role="columnheader"><span className="sr-only">Remove</span></span></div>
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
                <span role="columnheader">{label}</span><span role="columnheader">Share</span><span role="columnheader">Amount</span>
                <span role="columnheader">Target date</span><span role="columnheader">Status</span><span role="columnheader"><span className="sr-only">Remove</span></span>
              </div>

              <LockedRows existing={existing} dealValue={newValue} formatMoney={formatMoney} formatDate={formatDate} />

              {shaped.map((row, i) => (
                <div key={row.key} className="schedule-row" role="row">
                  <span role="cell" className="schedule-name">
                    <input aria-label={`${label} ${i + 1} name`} value={row.name} onChange={e => update(row.key, 'name', e.target.value)} placeholder="e.g. Downpayment" aria-invalid={showProblems && !row.name.trim()} />
                    <input aria-label={`${label} ${i + 1} description`} value={row.description ?? ''} maxLength={300} onChange={e => update(row.key, 'description', e.target.value)} placeholder="Description (optional)" title="Shown under the name on the billing statement" className="schedule-desc-input" />
                  </span>
                  {scheme === 'recurring' ? (
                    <>
                      <span role="cell" className="num schedule-share">{row.percentage}%</span>
                      <span role="cell"><input aria-label={`${label} ${i + 1} amount (${currency})`} type="number" min="0.01" step="0.01" inputMode="decimal" className="amount-input" value={row.amount} onChange={e => update(row.key, 'amount', e.target.value)} aria-invalid={showProblems && !(Number(row.amount) > 0)} /></span>
                    </>
                  ) : (
                    <>
                      <span role="cell" className="pct-input"><input aria-label={`${label} ${i + 1} percentage`} type="number" min="0.01" max="100" step="0.01" inputMode="decimal" value={row.percentage} onChange={e => update(row.key, 'percentage', e.target.value)} aria-invalid={showProblems && !(Number(row.percentage) > 0)} /><i aria-hidden="true">%</i></span>
                      <span role="cell" className="num">{formatMoney(amounts[i] ?? 0)}</span>
                    </>
                  )}
                  <span role="cell"><input aria-label={`${label} ${i + 1} target date (tentative)`} type="date" value={row.due_date} onChange={e => update(row.key, 'due_date', e.target.value)} aria-invalid={showProblems && !row.due_date} /></span>
                  <span role="cell">{statusSelect(row, `${label} ${i + 1} status`)}</span>
                  <span role="cell"><button type="button" className="icon-btn" onClick={() => setRows(list => list.filter(r => r.key !== row.key))} aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} title="Remove"><Trash2 size={15} /></button></span>
                </div>
              ))}
            </div>
          )}

          {scheme === 'milestones' && used < 100 && <button type="button" className="outline schedule-add" onClick={() => setRows(list => [...list, newRow()])}><Plus size={15} aria-hidden="true" /> Add milestone</button>}

          {/* Running total: green at exactly 100%, red when over. Amount-driven schedules always make 100% of the new contract value. */}
          <div className="schedule-total" id={totalId} data-state={Math.abs(total - 100) < 0.001 ? 'exact' : total > 100 ? 'over' : 'under'} role="status">
            <div className="schedule-meter" aria-hidden="true"><span style={{ width: `${Math.min(100, savedShare)}%` }} className="is-saved" /><span style={{ width: `${Math.max(0, Math.min(100, total) - Math.min(100, savedShare))}%` }} /></div>
            <b>{total}% of 100%</b>
            <span>{amountDriven
              ? (rows.length && newValue > 0 ? `Contract value ${valueChanges ? 'becomes' : 'stays'} ${formatMoney(newValue)}` : 'Add payments to work out the contract value')
              : Math.abs(total - 100) < 0.001 ? 'Adds up to 100%' : total > 100 ? `${cents(total - 100)}% over` : `${cents(100 - total)}% left to schedule`}</span>
          </div>
        </>
      )}

      {showProblems && problems.length > 0 && <ul className="schedule-problems" role="alert">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
      {error && <p className="form-note" role="alert">{error}</p>}

      <div className="form-actions">
        <button type="button" className="outline" onClick={onCancel}>Cancel</button>
        <button className="primary" disabled={busy || !deal} aria-describedby={deal ? totalId : undefined}>
          {busy ? 'Saving…' : scheme === 'itemized' ? 'Save payment' : rows.length > 1 ? `Save ${rows.length} ${scheme === 'recurring' ? 'payments' : 'milestones'}` : scheme === 'recurring' ? 'Save payment' : 'Save milestone'}
        </button>
      </div>
    </form>
  )
}

/** Saved milestones, locked. Their share is worked out from the amount and the contract value. */
function LockedRows({ existing, dealValue, formatMoney, formatDate }) {
  return existing.map(m => (
    <div key={m.id} className="schedule-row is-locked" role="row" title="Already saved. Change it from the Milestones table.">
      <span role="cell"><Lock size={13} aria-hidden="true" /> {m.name}{m.description && <small className="schedule-desc">{m.description}</small>}</span>
      <span role="cell">{shareOf(m, dealValue)}%</span>
      <span role="cell" className="num">{formatMoney(m.amount)}</span>
      <span role="cell">{formatDate(m.due_date)}</span>
      <span role="cell">{milestoneLabel(m.status)}</span>
      <span role="cell" />
    </div>
  ))
}

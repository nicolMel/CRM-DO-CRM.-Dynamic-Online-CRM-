import { useId, useState } from 'react'
import { Plus, Trash2, Lock } from 'lucide-react'
import { PRESETS, newRow, presetRows, rowAmounts, scheduleProblems, scheduledPercent } from '../lib/milestoneSchedule.js'
import { currencyOf, formatAmount } from '../lib/currency.js'
import { milestoneLabel } from '../lib/statements.js'

/*
 * Builds a deal's whole payment schedule at once. Saved milestones stay locked and count
 * toward the total; Save only unlocks when everything adds up to exactly 100%.
 */
export default function MilestoneScheduleForm({ deals, milestonesFor, formatDate, busy, error, onSave, onCancel, initialDealId = '' }) {
  const [dealId, setDealId] = useState(initialDealId)
  const [rows, setRows] = useState(() => (initialDealId ? presetRows(PRESETS[0], milestonesFor(initialDealId)) : []))
  const [showProblems, setShowProblems] = useState(false)
  const totalId = useId()

  const deal = deals.find(d => d.id === dealId)
  const formatMoney = value => formatAmount(value, currencyOf(deal))
  const existing = deal ? milestonesFor(deal.id) : []
  const used = scheduledPercent(existing)
  const amounts = deal ? rowAmounts(deal.value, existing, rows) : []
  const total = Math.round((used + rows.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0)) * 100) / 100
  const problems = deal ? scheduleProblems(existing, rows) : ['Select a closed-won deal.']
  const ready = problems.length === 0

  function chooseDeal(id) {
    setDealId(id)
    setShowProblems(false)
    const picked = deals.find(d => d.id === id)
    // A deal with nothing scheduled starts from the common 30 / 40 / 30 split.
    setRows(picked ? presetRows(PRESETS[0], milestonesFor(picked.id)) : [])
  }
  const update = (key, field, value) => setRows(list => list.map(r => (r.key === key ? { ...r, [field]: value } : r)))

  function submit(event) {
    event.preventDefault()
    if (!ready) { setShowProblems(true); return }
    onSave(deal, rows.map((row, i) => ({
      name: row.name.trim(),
      description: (row.description ?? '').trim(),
      percentage: Number(row.percentage),
      amount: amounts[i],
      due_date: row.due_date,
      status: row.status,
    })))
  }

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
          <div className="schedule-summary">
            <span>Contract value <b>{formatMoney(deal.value)}</b>{currencyOf(deal) === 'USD' && <small> (USD deal: milestones are billed in USD)</small>}</span>
            <div className="schedule-presets" role="group" aria-label="Quick splits">
              {PRESETS.map(p => <button key={p.label} type="button" className="small-action" onClick={() => setRows(presetRows(p, existing))}>{p.label}</button>)}
            </div>
          </div>

          <div className="schedule-table" role="table" aria-label="Payment schedule">
            <div className="schedule-head" role="row">
              <span role="columnheader">Milestone</span><span role="columnheader">Share</span><span role="columnheader">Amount</span>
              <span role="columnheader">Target date</span><span role="columnheader">Status</span><span role="columnheader"><span className="sr-only">Remove</span></span>
            </div>

            {existing.map(m => (
              <div key={m.id} className="schedule-row is-locked" role="row" title="Already saved. Change it from the Milestones table.">
                <span role="cell"><Lock size={13} aria-hidden="true" /> {m.name}{m.description && <small className="schedule-desc">{m.description}</small>}</span>
                <span role="cell">{Number(m.percentage)}%</span>
                <span role="cell" className="num">{formatMoney(m.amount)}</span>
                <span role="cell">{formatDate(m.due_date)}</span>
                <span role="cell">{milestoneLabel(m.status)}</span>
                <span role="cell" />
              </div>
            ))}

            {rows.map((row, i) => (
              <div key={row.key} className="schedule-row" role="row">
                <span role="cell" className="schedule-name">
                  <input aria-label={`Milestone ${i + 1} name`} value={row.name} onChange={e => update(row.key, 'name', e.target.value)} placeholder="e.g. Downpayment" aria-invalid={showProblems && !row.name.trim()} />
                  <input aria-label={`Milestone ${i + 1} description`} value={row.description ?? ''} maxLength={300} onChange={e => update(row.key, 'description', e.target.value)} placeholder="Description (optional)" title="Shown under the milestone name on the billing statement" className="schedule-desc-input" />
                </span>
                <span role="cell" className="pct-input"><input aria-label={`Milestone ${i + 1} percentage`} type="number" min="0.01" max="100" step="0.01" inputMode="decimal" value={row.percentage} onChange={e => update(row.key, 'percentage', e.target.value)} aria-invalid={showProblems && !(Number(row.percentage) > 0)} /><i aria-hidden="true">%</i></span>
                <span role="cell" className="num">{formatMoney(amounts[i] ?? 0)}</span>
                <span role="cell"><input aria-label={`Milestone ${i + 1} target date (tentative)`} type="date" value={row.due_date} onChange={e => update(row.key, 'due_date', e.target.value)} aria-invalid={showProblems && !row.due_date} /></span>
                <span role="cell">
                  <select aria-label={`Milestone ${i + 1} status`} value={row.status} onChange={e => update(row.key, 'status', e.target.value)}>
                    <option value="Pending">Pending</option><option value="Ready to Invoice">Ready to bill</option>
                  </select>
                </span>
                <span role="cell"><button type="button" className="icon-btn" onClick={() => setRows(list => list.filter(r => r.key !== row.key))} aria-label={`Remove milestone ${i + 1}`} title="Remove"><Trash2 size={15} /></button></span>
              </div>
            ))}
          </div>

          {used < 100 && <button type="button" className="outline schedule-add" onClick={() => setRows(list => [...list, newRow()])}><Plus size={15} aria-hidden="true" /> Add milestone</button>}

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
          {busy ? 'Saving…' : rows.length > 1 ? `Save ${rows.length} milestones` : 'Save milestone'}
        </button>
      </div>
    </form>
  )
}

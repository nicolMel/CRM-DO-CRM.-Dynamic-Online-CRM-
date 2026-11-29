import { useEffect } from 'react'
import { X, Pencil, ArrowRight, Check, FileDown, Trophy, CircleSlash } from 'lucide-react'
import { InitialsBadge, DueChip } from './ui.jsx'
import { invoiceAmount } from '../lib/format.js'

const OPEN_STAGES = ['Lead', 'Qualified', 'Proposal Sent']
const STEP_LABELS = ['Won', 'Scheduled', 'Invoiced', 'Paid']
const share = list => Math.round(list.reduce((sum, m) => sum + (Number(m.percentage) || 0), 0) * 100) / 100

/**
 * Everything about one deal in one place: its details, how far its billing has come,
 * the single next step with the button that does it, and every milestone with its invoice.
 */
export default function DealDrawer({
  deal, milestones, invoices, ownerName, today, isAdmin, busy, formatMoney, formatDate, statusFor,
  onClose, onEdit, onMoveStage, onSchedule, onMilestoneStatus, onCreateInvoice, onMarkSent, onRecordPayment, onDownload,
}) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const invoiceFor = milestone => invoices.find(invoice => invoice.id === milestone.invoice_id || invoice.milestone_id === milestone.id)
  const ordered = [...milestones].sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))
  const scheduled = share(milestones)
  const invoicedShare = share(milestones.filter(m => ['Invoiced', 'Paid'].includes(m.status)))
  const paidShare = share(milestones.filter(m => m.status === 'Paid'))
  const won = deal.stage === 'Closed Won'
  const lost = deal.stage === 'Closed Lost'
  const reached = [won, won && scheduled >= 100, won && scheduled > 0 && invoicedShare >= 100, won && scheduled > 0 && paidShare >= 100]

  const next = nextStep({ deal, ordered, invoiceFor, scheduled, isAdmin, statusFor })

  return (
    <div className="drawer-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <aside className="deal-drawer" role="dialog" aria-modal="true" aria-labelledby="deal-drawer-title">
        <header className="drawer-head">
          <div>
            <span className="drawer-eyebrow">{deal.client_name || 'No client linked'}</span>
            <h2 id="deal-drawer-title">{deal.title || 'Untitled deal'}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close deal details"><X size={18} /></button>
        </header>

        <dl className="drawer-facts">
          <div><dt>Value</dt><dd className="drawer-value">{formatMoney(deal.value)}</dd></div>
          <div><dt>Stage</dt><dd><span className="pill" data-tone={won ? 'complete' : lost ? 'alert' : 'positive'}>{deal.stage}</span></dd></div>
          <div><dt>Owner</dt><dd className="drawer-owner"><InitialsBadge name={ownerName} size={22} round />{ownerName}</dd></div>
          <div><dt>Expected close</dt><dd>{formatDate(deal.expected_close)}{OPEN_STAGES.includes(deal.stage) && <> <DueChip value={deal.expected_close} today={today} label="Closes" lateLabel="past close date" /></>}</dd></div>
          <div><dt>Probability</dt><dd>{Number(deal.probability) || 0}%</dd></div>
        </dl>
        <button type="button" className="outline drawer-edit" onClick={onEdit}><Pencil size={14} aria-hidden="true" /> Edit deal</button>

        {!lost && (
          <ol className="billing-steps" aria-label="Billing progress">
            {STEP_LABELS.map((label, index) => (
              <li key={label} data-done={reached[index] || undefined}>
                <span className="step-dot" aria-hidden="true">{reached[index] ? <Check size={12} /> : index + 1}</span>
                <span>{label}</span>
              </li>
            ))}
          </ol>
        )}

        {next && (
          <section className="next-step" data-tone={next.tone}>
            <span className="next-label">{next.tone === 'done' ? 'All done' : 'Next step'}</span>
            <p>{next.text}</p>
            {next.actions?.length > 0 && (
              <div className="next-actions">
                {next.actions.map(action => (
                  <button key={action.label} type="button" className={action.secondary ? 'outline' : 'primary'} disabled={busy}
                    onClick={() => runAction(action, { onMoveStage, onSchedule, onMilestoneStatus, onCreateInvoice, onMarkSent, onRecordPayment })}>
                    {action.icon === 'won' && <Trophy size={15} aria-hidden="true" />}
                    {action.icon === 'lost' && <CircleSlash size={15} aria-hidden="true" />}
                    {action.label}
                    {!action.icon && !action.secondary && <ArrowRight size={15} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {won && (
          <section className="drawer-section">
            <header>
              <h3>Payment schedule</h3>
              <span>{scheduled}% scheduled · {paidShare}% paid</span>
            </header>
            {ordered.length === 0 ? (
              <p className="drawer-empty">No milestones yet.</p>
            ) : (
              <ul className="drawer-milestones">
                {ordered.map(milestone => {
                  const invoice = invoiceFor(milestone)
                  const invoiceStatus = invoice ? statusFor(invoice) : null
                  return (
                    <li key={milestone.id}>
                      <div className="ms-main">
                        <b>{milestone.name}</b>
                        <small>{Number(milestone.percentage)}% · due {formatDate(milestone.due_date)}</small>
                      </div>
                      <div className="ms-side">
                        <strong>{formatMoney(milestone.amount)}</strong>
                        <span className="pill" data-tone={milestone.status === 'Paid' ? 'complete' : milestone.status === 'Pending' ? 'neutral' : 'positive'}>{milestone.status}</span>
                      </div>
                      {invoice && (
                        <div className="ms-invoice">
                          <span>Invoice {invoice.invoice_number} · <span className="pill" data-tone={invoiceStatus === 'Paid' ? 'complete' : ['Overdue', 'Void'].includes(invoiceStatus) ? 'alert' : invoiceStatus === 'Sent' ? 'positive' : 'neutral'}>{invoiceStatus}</span></span>
                          {invoiceStatus === 'Sent' || invoiceStatus === 'Overdue' ? <DueChip value={invoice.due_date} today={today} /> : null}
                          <button type="button" className="icon-btn" onClick={() => onDownload(invoice)} aria-label={`Download ${invoice.invoice_number} as PDF`} title="Download PDF"><FileDown size={15} /></button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )}

        {invoices.length > 0 && (
          <p className="drawer-total">
            Invoiced {formatMoney(invoices.filter(i => statusFor(i) !== 'Void').reduce((sum, i) => sum + invoiceAmount(i), 0))}
            {' · '}collected {formatMoney(invoices.filter(i => i.status === 'Paid').reduce((sum, i) => sum + invoiceAmount(i), 0))}
          </p>
        )}
      </aside>
    </div>
  )
}

function runAction(action, handlers) {
  const { kind, payload } = action
  if (kind === 'stage') handlers.onMoveStage(payload)
  else if (kind === 'schedule') handlers.onSchedule()
  else if (kind === 'ready') handlers.onMilestoneStatus(payload, 'Ready to Invoice')
  else if (kind === 'invoice') handlers.onCreateInvoice(payload)
  else if (kind === 'send') handlers.onMarkSent(payload)
  else if (kind === 'pay') handlers.onRecordPayment(payload)
}

/** The one thing to do next for this deal, from closing it through to the last payment. */
function nextStep({ deal, ordered, invoiceFor, scheduled, isAdmin, statusFor }) {
  if (OPEN_STAGES.includes(deal.stage)) {
    return {
      text: 'Close this deal. Once it is won, you can schedule its payments here.',
      actions: [
        { label: 'Mark Closed Won', kind: 'stage', payload: 'Closed Won', icon: 'won' },
        { label: 'Mark Closed Lost', kind: 'stage', payload: 'Closed Lost', icon: 'lost', secondary: true },
      ],
    }
  }
  if (deal.stage === 'Closed Lost') return { tone: 'muted', text: 'This deal was lost, so there is nothing to bill.' }
  if (scheduled < 100) {
    return {
      text: scheduled === 0 ? 'Schedule how this deal will be paid (for example 30 / 40 / 30).' : `Only ${scheduled}% is scheduled. Schedule the remaining ${Math.round((100 - scheduled) * 100) / 100}%.`,
      actions: [{ label: 'Schedule milestones', kind: 'schedule' }],
    }
  }
  for (const milestone of ordered) {
    const invoice = invoiceFor(milestone)
    const status = invoice ? statusFor(invoice) : null
    if (status === 'Draft') return { text: `Send invoice ${invoice.invoice_number} (${milestone.name}) to the client, then mark it sent.`, actions: [{ label: 'Mark sent', kind: 'send', payload: invoice }] }
    if (status === 'Sent' || status === 'Overdue') {
      return isAdmin
        ? { tone: status === 'Overdue' ? 'alert' : undefined, text: `${status === 'Overdue' ? 'Overdue: record' : 'Record'} the payment for invoice ${invoice.invoice_number} (${milestone.name}) when it arrives.`, actions: [{ label: 'Record payment', kind: 'pay', payload: invoice }] }
        : { tone: status === 'Overdue' ? 'alert' : 'muted', text: `Waiting for the client to pay invoice ${invoice.invoice_number}. An administrator records the payment.` }
    }
    if (milestone.status === 'Ready to Invoice' && !milestone.invoice_id) return { text: `Create the invoice for "${milestone.name}".`, actions: [{ label: 'Create invoice', kind: 'invoice', payload: milestone }] }
    if (milestone.status === 'Pending') return { text: `When "${milestone.name}" is due for billing, mark it ready to invoice.`, actions: [{ label: 'Mark ready to invoice', kind: 'ready', payload: milestone }] }
  }
  return { tone: 'done', text: 'Every milestone is invoiced and paid. This deal is fully billed.' }
}

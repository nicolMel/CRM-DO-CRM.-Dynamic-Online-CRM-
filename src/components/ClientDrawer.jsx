// Client details side panel (UI component), opened from the Clients & Contacts page or search.
// Read-only view of one client; every change goes back to the Dashboard through the on* props.
// Exports the ClientDrawer component.
import { useEffect } from 'react'
import { X, Pencil, Mail, Phone, FileDown, Archive, ArchiveRestore, Plus, Landmark, MapPin, Users, BriefcaseBusiness, Receipt } from 'lucide-react'
import { CopyButton, Money, StatusPill } from './ui.jsx'
import { contactsOf } from '../lib/contacts.js'
import { addressText } from '../lib/address.js'
import { invoiceAmount } from '../lib/format.js'

const initials = text => String(text ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0].toUpperCase()).join('') || '?'
const STAGE_TONES = { 'Closed Won': 'won', 'Closed Lost': 'lost' }

/**
 * Client record, opened at the side of the screen: tax and address details, money figures,
 * every contact (copy or email them), the client's deals and billing statements.
 * Sales representatives see only the deals and statements assigned to them. Escape closes it.
 * @param {object} props
 * @param {object} props.client          The client record (see types.js Client).
 * @param {object[]} props.deals         This client's deals.
 * @param {object[]} props.milestones    This client's milestones.
 * @param {object[]} props.statements    This client's billing statements.
 * @param {{ contract: number, collected: number, outstanding: number, wonCount: number, openCount: number }} props.figures  PHP totals.
 * @param {(value: number) => string} props.formatMoney
 * @param {(value: any) => string} props.formatDate
 * @param {(statement: object) => string} props.statusFor  Displayed status (Issued, Delayed, Paid, Cancelled).
 * @param {boolean} props.canArchive     Administrators only.
 * @param {() => void} props.onArchive
 * @param {() => void} props.onRestore
 * @param {() => void} [props.onNewDeal]  Omitted for archived clients.
 * @param {() => void} props.onClose
 * @param {() => void} props.onEdit
 * @param {(deal: object) => void} props.onOpenDeal
 * @param {(statement: object) => void} props.onDownload  Downloads the statement PDF.
 */
export default function ClientDrawer({ client, deals, milestones, statements, figures, formatMoney, formatDate, statusFor, canArchive, onArchive, onRestore, onNewDeal, onClose, onEdit, onOpenDeal, onDownload }) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const contacts = contactsOf(client)
  const address = addressText(client)
  const sortedStatements = [...statements].sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)))
  const collectedShare = figures.contract > 0 ? Math.round((figures.collected / figures.contract) * 1000) / 10 : 0
  const milestonesFor = dealId => milestones.filter(m => m.deal_id === dealId)

  return (
    <div className="drawer-backdrop side-panel-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <aside className="client-panel" role="dialog" aria-modal="true" aria-labelledby="client-panel-title">
        <header className="client-panel-head">
          <span className="client-panel-mark" aria-hidden="true">{initials(client.company_name)}</span>
          <div className="client-panel-name">
            <span className="client-panel-eyebrow">
              Client record
              <span className="client-panel-state" data-archived={client.archived || undefined}>{client.archived ? 'Archived' : 'Active'}</span>
            </span>
            <h2 id="client-panel-title">{client.company_name}</h2>
            <small>{client.industry || 'No industry set'}</small>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close client details" title="Close"><X size={18} /></button>
        </header>

        <div className="client-panel-body">
          <section className="client-id-card">
            <div>
              <span className="client-id-icon" aria-hidden="true"><Landmark size={16} /></span>
              <span><small>Tax Identification Number (TIN)</small><b>{client.tin || 'Not recorded'}</b></span>
            </div>
            <div>
              <span className="client-id-icon" aria-hidden="true"><MapPin size={16} /></span>
              <span><small>Business address</small><b className="address-text">{address || 'Not recorded'}</b></span>
            </div>
          </section>

          <section className="client-figures" aria-label="Billing figures">
            <div><small>Contract value</small><b>{formatMoney(figures.contract)}</b><span>{figures.wonCount} {figures.wonCount === 1 ? 'deal won' : 'deals won'}</span></div>
            <div data-tone="good"><small>Collected</small><b>{formatMoney(figures.collected)}</b><span>{collectedShare}% of contract value</span></div>
            <div data-tone={figures.outstanding > 0 ? 'due' : undefined}><small>Outstanding</small><b>{formatMoney(figures.outstanding)}</b><span>{figures.openCount} unpaid {figures.openCount === 1 ? 'statement' : 'statements'}</span></div>
          </section>

          <section className="client-panel-section">
            <header>
              <h3><Users size={16} aria-hidden="true" /> Contacts <span>({contacts.length})</span></h3>
              <button type="button" className="small-action" onClick={onEdit}><Plus size={14} aria-hidden="true" /> Add contact</button>
            </header>
            {contacts.length === 0 ? <p className="drawer-empty">No contacts yet.</p> : (
              <ul className="client-contact-list">
                {contacts.map(contact => (
                  <li key={contact.id}>
                    <div className="client-contact-top">
                      <span className="client-contact-avatar" data-primary={contact.is_primary || undefined} aria-hidden="true">{initials(contact.name || contact.email)}</span>
                      <span className="client-contact-who">
                        <b>{contact.name || 'Unnamed contact'}{contact.is_primary && <span className="client-tag" data-tone="green">Primary contact</span>}</b>
                        {contact.position && <small>{contact.position}</small>}
                      </span>
                      <button type="button" className="icon-btn" onClick={onEdit} aria-label={`Edit ${contact.name || 'contact'}`} title="Edit contact"><Pencil size={14} /></button>
                    </div>
                    {(contact.email || contact.phone) && (
                      <div className="client-contact-lines">
                        {contact.email && <span className="copy-line"><a href={`mailto:${contact.email}`}><Mail size={13} aria-hidden="true" />{contact.email}</a><CopyButton value={contact.email} label={`Copy ${contact.email}`} /></span>}
                        {contact.phone && <span className="copy-line"><a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}><Phone size={13} aria-hidden="true" />{contact.phone}</a><CopyButton value={contact.phone} label={`Copy ${contact.phone}`} /></span>}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="client-panel-section">
            <header>
              <h3><BriefcaseBusiness size={16} aria-hidden="true" /> Deals <span>({deals.length})</span></h3>
              {deals.length > 0 && <span className="client-panel-total">{formatMoney(figures.contract)} won</span>}
            </header>
            {deals.length === 0 ? <p className="drawer-empty">No deals you can see for this client.</p> : (
              <ul className="client-deal-list">
                {deals.map(deal => {
                  const list = milestonesFor(deal.id)
                  const paid = list.filter(m => m.status === 'Paid').length
                  return (
                    <li key={deal.id}>
                      <button type="button" onClick={() => onOpenDeal(deal)}>
                        <span className="client-deal-main">
                          <b>{deal.title || 'Untitled deal'}<span className="client-tag" data-tone={STAGE_TONES[deal.stage]}>{deal.stage}</span></b>
                          <small>{list.length ? `${paid} of ${list.length} milestones paid` : deal.expected_close ? `Expected close ${formatDate(deal.expected_close)}` : 'No milestones yet'}</small>
                        </span>
                        <span className="client-deal-value"><Money value={deal.value} record={deal} /></span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="client-panel-section">
            <header><h3><Receipt size={16} aria-hidden="true" /> Billing statements <span>({statements.length})</span></h3></header>
            {sortedStatements.length === 0 ? <p className="drawer-empty">No billing statements yet.</p> : (
              <ul className="drawer-list">
                {sortedStatements.map(statement => (
                  <li key={statement.id} className="drawer-list-row">
                    <span><b>{statement.invoice_number}</b><small>{statement.deal_title} · issued {formatDate(statement.issue_date)}</small></span>
                    <span className="drawer-list-side">
                      <Money value={invoiceAmount(statement)} record={statement} />
                      <StatusPill value={statusFor(statement)} />
                      <button type="button" className="icon-btn" onClick={() => onDownload(statement)} aria-label={`Download billing statement ${statement.invoice_number}`} title="Download billing statement"><FileDown size={15} /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <footer className="client-panel-actions">
          {canArchive && (client.archived
            ? <button type="button" className="outline" onClick={onRestore}><ArchiveRestore size={15} aria-hidden="true" /> Restore client</button>
            : <button type="button" className="outline client-archive" onClick={onArchive}><Archive size={15} aria-hidden="true" /> Archive client</button>)}
          <span className="client-panel-spacer" />
          <button type="button" className="outline" onClick={onEdit}><Pencil size={15} aria-hidden="true" /> Edit details</button>
          {onNewDeal && <button type="button" className="primary" onClick={onNewDeal}><Plus size={15} aria-hidden="true" /> New deal</button>}
        </footer>
      </aside>
    </div>
  )
}

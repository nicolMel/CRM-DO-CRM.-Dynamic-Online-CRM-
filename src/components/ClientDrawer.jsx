import { useEffect } from 'react'
import { X, Pencil, Mail, Phone, Star, FileDown } from 'lucide-react'
import { InitialsBadge, CopyButton, Money, StatusPill } from './ui.jsx'
import { contactsOf } from '../lib/contacts.js'
import { addressText } from '../lib/address.js'
import { invoiceAmount } from '../lib/format.js'

/**
 * Client 360° view: company details, every contact (copy or email them), the client's deals,
 * milestone payments and billing statements, and the total billed in PHP.
 * Sales representatives see only the deals and statements assigned to them.
 */
export default function ClientDrawer({ client, deals, milestones, statements, formatMoney, formatDate, statusFor, onClose, onEdit, onOpenDeal, onDownload }) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const contacts = contactsOf(client)
  const address = addressText(client)
  const open = deals.filter(deal => !['Closed Won', 'Closed Lost'].includes(deal.stage))
  const won = deals.filter(deal => deal.stage === 'Closed Won')
  const paidMilestones = milestones.filter(m => m.status === 'Paid').length
  const sortedStatements = [...statements].sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)))

  return (
    <div className="drawer-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <aside className="deal-drawer client-drawer" role="dialog" aria-modal="true" aria-labelledby="client-drawer-title">
        <header className="drawer-head">
          <div className="client-drawer-title">
            <InitialsBadge name={client.company_name} size={42} />
            <div>
              <span className="drawer-eyebrow">{client.industry || 'No industry set'}{client.archived ? ' · Archived' : ''}</span>
              <h2 id="client-drawer-title">{client.company_name}</h2>
            </div>
          </div>
          <div className="drawer-head-actions">
            <button type="button" className="icon-btn" onClick={onEdit} aria-label="Edit client" title="Edit client"><Pencil size={16} /></button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close client details" title="Close"><X size={18} /></button>
          </div>
        </header>

        <dl className="drawer-facts">
          <div><dt>Total billed</dt><dd className="drawer-value">{formatMoney(client.total_billed_php)}</dd></div>
          <div><dt>Deals</dt><dd>{open.length} open · {won.length} won</dd></div>
          <div><dt>TIN</dt><dd>{client.tin || '—'}</dd></div>
          <div><dt>Milestones paid</dt><dd>{paidMilestones} of {milestones.length}</dd></div>
          <div className="span-2"><dt>Address</dt><dd className="address-text">{address || '—'}</dd></div>
        </dl>

        <section className="drawer-section">
          <header><h3>Contacts</h3><span>{contacts.length} {contacts.length === 1 ? 'person' : 'people'}</span></header>
          {contacts.length === 0 ? <p className="drawer-empty">No contacts yet.</p> : (
            <ul className="contact-cards drawer-contacts">
              {contacts.map(contact => (
                <li key={contact.id} data-primary={contact.is_primary || undefined}>
                  <span className="contact-avatar" aria-hidden="true">{(contact.name || contact.email || '?').trim().charAt(0).toUpperCase()}</span>
                  <span className="contact-info">
                    <b>{contact.name || 'Unnamed contact'} {contact.is_primary && <span className="contact-badge"><Star size={11} aria-hidden="true" /> Primary</span>}</b>
                    {contact.position && <small>{contact.position}</small>}
                    <span className="contact-lines">
                      {contact.email && <span className="copy-line"><a href={`mailto:${contact.email}`}><Mail size={13} aria-hidden="true" />{contact.email}</a><CopyButton value={contact.email} label={`Copy ${contact.email}`} /></span>}
                      {contact.phone && <span className="copy-line"><a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}><Phone size={13} aria-hidden="true" />{contact.phone}</a><CopyButton value={contact.phone} label={`Copy ${contact.phone}`} /></span>}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="drawer-section">
          <header><h3>Deals</h3><span>{deals.length}</span></header>
          {deals.length === 0 ? <p className="drawer-empty">No deals you can see for this client.</p> : (
            <ul className="drawer-list">
              {deals.map(deal => (
                <li key={deal.id}>
                  <button type="button" className="drawer-list-item" onClick={() => onOpenDeal(deal)}>
                    <span><b>{deal.title || 'Untitled deal'}</b><small>{deal.stage}{deal.expected_close ? ` · close ${formatDate(deal.expected_close)}` : ''}</small></span>
                    <Money value={deal.value} record={deal} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="drawer-section">
          <header><h3>Billing statements</h3><span>{statements.length}</span></header>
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
      </aside>
    </div>
  )
}

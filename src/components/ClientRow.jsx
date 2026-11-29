import { Fragment, useState } from 'react'
import { ChevronDown, Pencil, Archive, Star, Mail, Phone } from 'lucide-react'
import { contactsOf, primaryContactOf } from '../lib/contacts.js'
import { InitialsBadge } from './ui.jsx'

/* One client in the directory table; the contact count opens every contact underneath. */
export default function ClientRow({ client, columns, formatMoney, canArchive, onEdit, onArchive, status }) {
  const [open, setOpen] = useState(false)
  const contacts = contactsOf(client)
  const primary = primaryContactOf(client)
  const panelId = `contacts-${client.id}`

  return (
    <Fragment>
      <tr data-open={open || undefined}>
        <td data-label="Company">
          <span className="company-cell">
            <InitialsBadge name={client.company_name} />
            <span><b>{client.company_name}</b><small>{client.address || 'No address on file'}</small></span>
          </span>
        </td>
        <td data-label="Industry">{client.industry ? <span className="industry-tag">{client.industry}</span> : <span className="muted-text">—</span>}</td>
        <td data-label="Primary contact">{primary?.name || '—'}{primary?.position && <small>{primary.position}</small>}</td>
        <td data-label="Email / Phone">{primary?.email || '—'}<small>{primary?.phone || ''}</small></td>
        <td data-label="Contacts">
          {contacts.length ? (
            <button type="button" className="contacts-toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
              {contacts.length} {contacts.length === 1 ? 'contact' : 'contacts'}
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          ) : <span className="muted-text">None</span>}
        </td>
        <td data-label="Total billed">{formatMoney(client.total_billed_php)}</td>
        <td data-label="Status">{status}</td>
        <td data-label="Actions" className="row-actions">
          <button className="icon-btn" title="Edit" aria-label={`Edit ${client.company_name}`} onClick={onEdit}><Pencil size={15} /></button>
          {canArchive && <button className="icon-btn" title="Archive" aria-label={`Archive ${client.company_name}`} onClick={onArchive}><Archive size={15} /></button>}
        </td>
      </tr>
      {open && (
        <tr className="contacts-detail" id={panelId}>
          <td colSpan={columns}>
            <ul className="contact-cards">
              {contacts.map(contact => (
                <li key={contact.id} data-primary={contact.is_primary || undefined}>
                  <span className="contact-avatar" aria-hidden="true">{(contact.name || contact.email || '?').trim().charAt(0).toUpperCase()}</span>
                  <span className="contact-info">
                    <b>{contact.name || 'Unnamed contact'} {contact.is_primary && <span className="contact-badge"><Star size={11} aria-hidden="true" /> Primary</span>}</b>
                    {contact.position && <small>{contact.position}</small>}
                    <span className="contact-lines">
                      {contact.email && <a href={`mailto:${contact.email}`}><Mail size={13} aria-hidden="true" />{contact.email}</a>}
                      {contact.phone && <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}><Phone size={13} aria-hidden="true" />{contact.phone}</a>}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </td>
        </tr>
      )}
    </Fragment>
  )
}

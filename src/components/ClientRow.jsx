// One row of the client directory table (UI component), with an expandable list of contacts.
// Exports the ClientRow component; used by Dashboard.jsx on the Clients & Contacts page.
import { Fragment, useState } from 'react'
import { ChevronDown, Star, Mail, Phone } from 'lucide-react'
import { contactsOf, primaryContactOf } from '../lib/contacts.js'
import { addressText } from '../lib/address.js'
import { CopyButton, InitialsBadge } from './ui.jsx'

/**
 * One client in the directory table; the contact count opens every contact underneath.
 * Editing and archiving are in the client's details (click the company name).
 * @param {object} props
 * @param {object} props.client      The client record.
 * @param {number} props.columns     Number of table columns, so the contacts row spans them all.
 * @param {(value: number) => string} props.formatMoney
 * @param {() => void} props.onOpen  Opens the client's details panel.
 * @param {import('react').ReactNode} props.status  Status pill (Active / Archived).
 */
export default function ClientRow({ client, columns, formatMoney, onOpen, status }) {
  const [open, setOpen] = useState(false)
  const contacts = contactsOf(client)
  const primary = primaryContactOf(client)
  const panelId = `contacts-${client.id}`

  return (
    <Fragment>
      <tr data-open={open || undefined} data-inactive={client.archived || undefined}>
        <td data-label="Company">
          <span className="company-cell">
            <InitialsBadge name={client.company_name} size={30} />
            <span>
              <button type="button" className="link-button" onClick={onOpen} aria-label={`Open ${client.company_name} details`}><b>{client.company_name}</b></button>
              <small>{addressText(client) || 'No address on file'}</small>
            </span>
          </span>
        </td>
        <td data-label="Industry">{client.industry ? <span className="industry-tag">{client.industry}</span> : <span className="muted-text">—</span>}</td>
        <td data-label="Primary contact">{primary?.name || '—'}{primary?.position && <small>{primary.position}</small>}</td>
        <td data-label="Email / Phone">
          {primary?.email ? <span className="copy-line"><a href={`mailto:${primary.email}`} title={`Email ${primary.email}`}>{primary.email}</a><CopyButton value={primary.email} label={`Copy ${primary.email}`} /></span> : '—'}
          {primary?.phone && <span className="copy-line"><small>{primary.phone}</small><CopyButton value={primary.phone} label={`Copy ${primary.phone}`} /></span>}
        </td>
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
                      {contact.email && <span className="copy-line"><a href={`mailto:${contact.email}`}><Mail size={13} aria-hidden="true" />{contact.email}</a><CopyButton value={contact.email} label={`Copy ${contact.email}`} /></span>}
                      {contact.phone && <span className="copy-line"><a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}><Phone size={13} aria-hidden="true" />{contact.phone}</a><CopyButton value={contact.phone} label={`Copy ${contact.phone}`} /></span>}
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

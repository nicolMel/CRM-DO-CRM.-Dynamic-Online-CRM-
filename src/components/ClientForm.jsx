// Add / edit client form (UI component), shown in a modal on the Clients & Contacts page.
// Collects company details, the four address lines and the contact list; saving is done by
// the parent (services/clients.js saveClient). Exports the ClientForm component.
import { useState } from 'react'
import { Plus, Trash2, Star } from 'lucide-react'
import { MAX_CONTACTS, blankContact, contactsOf, normalizeContacts } from '../lib/contacts.js'
import { ADDRESS_FIELDS, addressFieldsOf } from '../lib/address.js'

/**
 * Company details plus a list of contacts, one of them marked primary.
 * @param {object} props
 * @param {object|null} [props.client]  The client being edited, or null/undefined for a new one.
 * @param {(fields: object, contacts: object[]) => Promise<void>} props.onSave  Receives the form fields and normalized contacts.
 * @param {() => void} props.onCancel
 */
export default function ClientForm({ client, onSave, onCancel }) {
  const [contacts, setContacts] = useState(() => {
    const existing = contactsOf(client)
    return existing.length ? existing : [blankContact(true)]
  })
  const [saving, setSaving] = useState(false)
  const address = addressFieldsOf(client)

  const update = (id, field, value) => setContacts(list => list.map(c => (c.id === id ? { ...c, [field]: value } : c)))
  const makePrimary = id => setContacts(list => list.map(c => ({ ...c, is_primary: c.id === id })))
  const remove = id => setContacts(list => {
    const next = list.filter(c => c.id !== id)
    // Removing the primary hands the flag to the first remaining contact.
    return next.length && !next.some(c => c.is_primary) ? next.map((c, i) => ({ ...c, is_primary: i === 0 })) : next
  })
  const add = () => setContacts(list => [...list, blankContact(list.length === 0)])

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSaving(true)
    try {
      await onSave({
        company_name: form.get('company_name'),
        industry: form.get('industry'),
        tin: form.get('tin'),
        ...Object.fromEntries(ADDRESS_FIELDS.map(([key]) => [key, form.get(key)])),
      }, normalizeContacts(contacts))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="form-grid">
      <label className="field"><span>Company name</span><input name="company_name" required defaultValue={client?.company_name} /></label>
      <label className="field"><span>Industry</span><input name="industry" defaultValue={client?.industry} /></label>
      <label className="field"><span>TIN</span><input name="tin" defaultValue={client?.tin} /></label>
      <fieldset className="address-editor">
        <legend><span>Business address</span><small>Printed on billing statements in this order</small></legend>
        {ADDRESS_FIELDS.map(([key, label]) => (
          <label key={key} className="field"><span>{label}</span><input name={key} defaultValue={address[key]} autoComplete="off"
            placeholder={{ address_street: 'e.g. 11th Floor CyberOne Bldg., Eastwood Ave.', address_barangay: 'e.g. Bagumbayan', address_city: 'e.g. Quezon City', address_country: 'e.g. Philippines' }[key]} /></label>
        ))}
      </fieldset>

      <fieldset className="contacts-editor">
        <legend>
          <span>Contacts</span>
          <small>{contacts.length} {contacts.length === 1 ? 'contact' : 'contacts'} · the primary contact is used on records and searches</small>
        </legend>
        {contacts.length === 0 && <p className="contacts-empty">No contacts yet.</p>}
        {contacts.map((contact, index) => (
          <div key={contact.id} className="contact-row" data-primary={contact.is_primary || undefined}>
            <div className="contact-row-head">
              <button type="button" className="contact-primary" aria-pressed={contact.is_primary} onClick={() => makePrimary(contact.id)}
                aria-label={contact.is_primary ? `Contact ${index + 1} is the primary contact` : `Make contact ${index + 1} the primary contact`}>
                <Star size={14} aria-hidden="true" />
                {contact.is_primary ? 'Primary' : 'Make primary'}
              </button>
              <button type="button" className="icon-btn" onClick={() => remove(contact.id)} aria-label={`Remove contact ${index + 1}`} title="Remove contact">
                <Trash2 size={15} />
              </button>
            </div>
            <div className="contact-fields">
              <label className="field"><span>Name</span><input value={contact.name} onChange={e => update(contact.id, 'name', e.target.value)} required={!!(contact.email || contact.phone || contact.position)} autoComplete="off" /></label>
              <label className="field"><span>Position</span><input value={contact.position} onChange={e => update(contact.id, 'position', e.target.value)} placeholder="e.g. IT Manager" autoComplete="off" /></label>
              <label className="field"><span>Email</span><input type="email" value={contact.email} onChange={e => update(contact.id, 'email', e.target.value)} autoComplete="off" /></label>
              <label className="field"><span>Phone</span><input type="tel" value={contact.phone} onChange={e => update(contact.id, 'phone', e.target.value)} autoComplete="off" /></label>
            </div>
          </div>
        ))}
        {contacts.length < MAX_CONTACTS && (
          <button type="button" className="outline contacts-add" onClick={add}><Plus size={15} aria-hidden="true" /> Add contact</button>
        )}
      </fieldset>

      <div className="form-actions">
        <button type="button" className="outline" onClick={onCancel}>Cancel</button>
        <button className="primary" disabled={saving}>{saving ? 'Saving…' : 'Save client'}</button>
      </div>
    </form>
  )
}

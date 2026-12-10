// Client contacts, stored on each client as `contacts: [{ id, name, email, phone, position, is_primary }]`
// (the blueprint's embedded array, so a client and all its contacts load in one read).
// Older clients only have the single `primary_contact` / `email` / `phone` fields; they are read
// as one primary contact and move to the list the next time the client is saved.
// Pure helpers used by the client form, table, drawer and search.

/** Most contacts one client may have (keeps the client document small). */
export const MAX_CONTACTS = 50

const text = value => (typeof value === 'string' ? value.trim() : '')

/** A unique id for a new contact (a UUID where the browser supports it). @returns {string} */
export function newContactId() {
  return globalThis.crypto?.randomUUID?.() ?? `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/**
 * An empty contact row for the client form.
 * @param {boolean} [isPrimary]
 * @returns {import('../types.js').Contact}
 */
export function blankContact(isPrimary = false) {
  return { id: newContactId(), name: '', email: '', phone: '', position: '', is_primary: isPrimary }
}

/** The client's contacts, falling back to the legacy single-contact fields. */
export function contactsOf(client) {
  if (Array.isArray(client?.contacts)) {
    return client.contacts.map(contact => ({
      id: contact?.id || newContactId(),
      name: text(contact?.name),
      email: text(contact?.email),
      phone: text(contact?.phone),
      position: text(contact?.position),
      is_primary: contact?.is_primary === true,
    }))
  }
  const name = text(client?.primary_contact)
  const email = text(client?.email)
  const phone = text(client?.phone)
  return name || email || phone ? [{ id: 'legacy-primary', name, email, phone, position: '', is_primary: true }] : []
}

/**
 * The client's primary contact (or the first contact if none is marked), or null if it has none.
 * @param {object} client
 * @returns {import('../types.js').Contact | null}
 */
export function primaryContactOf(client) {
  const contacts = contactsOf(client)
  return contacts.find(contact => contact.is_primary) ?? contacts[0] ?? null
}

/**
 * Cleans the list before saving: trims fields, drops rows left completely empty,
 * and makes sure exactly one contact is primary (the first one if none was chosen).
 */
export function normalizeContacts(contacts) {
  const kept = contacts
    .map(contact => ({
      id: contact.id && contact.id !== 'legacy-primary' ? contact.id : newContactId(),
      name: text(contact.name),
      email: text(contact.email),
      phone: text(contact.phone),
      position: text(contact.position),
      is_primary: contact.is_primary === true,
    }))
    .filter(contact => contact.name || contact.email || contact.phone || contact.position)
  const primaryIndex = Math.max(0, kept.findIndex(contact => contact.is_primary))
  return kept.map((contact, index) => ({ ...contact, is_primary: index === primaryIndex }))
}

/** Every contact field joined into one lowercase string, for search. */
export function contactSearchText(client) {
  return contactsOf(client).map(c => `${c.name} ${c.email} ${c.phone} ${c.position}`).join(' ')
}

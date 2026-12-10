// Client addresses are stored as four lines (street, town/barangay, city/state, country), the
// layout used on billing statements. Older clients only have one `address` string; it is read
// as the street line and split into the four fields the next time the client is saved.
// Pure helpers; exports ADDRESS_FIELDS, addressFieldsOf, addressLines and addressText.

/** The four address fields as [Firestore field name, form label], in printing order. */
export const ADDRESS_FIELDS = [
  ['address_street', 'Street'],
  ['address_barangay', 'Town / Barangay'],
  ['address_city', 'City / State'],
  ['address_country', 'Country'],
]

const text = value => (typeof value === 'string' ? value.trim() : '')

/** The four address fields of a client, with an older single-line address in the street field. */
export function addressFieldsOf(client) {
  const fields = Object.fromEntries(ADDRESS_FIELDS.map(([key]) => [key, text(client?.[key])]))
  if (!ADDRESS_FIELDS.some(([key]) => fields[key])) fields.address_street = text(client?.address)
  return fields
}

/** Non-empty address lines in printing order. */
export const addressLines = client => ADDRESS_FIELDS.map(([key]) => addressFieldsOf(client)[key]).filter(Boolean)

/** One-line address for tables and search. */
export const addressText = client => addressLines(client).join(', ')

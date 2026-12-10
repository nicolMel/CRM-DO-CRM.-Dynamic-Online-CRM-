# Database design

EACOMM CRM stores its data in **Cloud Firestore**, a NoSQL document database. Data lives in **collections** of **documents**; each document is a set of named fields. There are no SQL joins, so a few values (such as a client's name on a deal) are copied where they are shown, and links between records are stored as document IDs.

<p align="center"><img src="diagrams/database.svg" alt="Database diagram: users, invites, clients, deals with their activity subcollection, milestones, invoices and counters, and how they reference each other" width="100%"></p>

## Collections

| Collection | One document is… | Key links |
|---|---|---|
| `users/{uid}` | A team member's profile: name, email, role, active or not. The document ID is the Firebase Authentication uid. | Referenced by `assigned_to`, `owner_uid`, `author_uid` |
| `invites/{email}` | A person an administrator added who has not signed in yet. Used up on their first Google sign-in. | Becomes a `users` document |
| `clients/{id}` | A client company, with its TIN, four-line address and an embedded list of up to 50 contacts. | Has many deals |
| `deals/{id}` | One sales opportunity on the pipeline: value, currency, stage, owner. | `client_id` → clients |
| `deals/{id}/activity/{id}` | One entry in a deal's log: a note or a stage change. Never edited or deleted. | Subcollection of its deal |
| `milestones/{id}` | One payment in a won deal's schedule: amount, due date, status, optional itemized lines. | `deal_id` → deals, `invoice_id` → invoices |
| `invoices/{id}` | One billing statement for 1 to 10 payments of one deal, with a frozen copy of everything printed on it. | `deal_id` → deals, `milestone_ids` → milestones |
| `counters/invoices_YYYY` | The statement number sequence for one year. | Used when issuing |

The collection for billing statements is called `invoices` for historical reasons; the app calls them billing statements everywhere people can see.

## Fields

Types: `string`, `number`, `boolean`, `timestamp` (set by the server), `date` (a `YYYY-MM-DD` string in the Manila calendar), and `uid` (a `users` document ID). Fields marked *optional* may be missing on older records.

### users/{uid}

| Field | Type | Notes |
|---|---|---|
| `full_name` | string | |
| `email` | string | Lowercase |
| `role` | `admin` or `sales_rep` | Decides what the person can see and do |
| `is_active` | boolean | `false` signs the person out and blocks all data |
| `created_at`, `last_login_at` | timestamp | `last_login_at` is updated on every sign-in |

### invites/{email}

| Field | Type | Notes |
|---|---|---|
| `full_name`, `email`, `role` | string | Copied into the new profile |
| `invited_by` | uid | The administrator who added the person |

### clients/{id}

| Field | Type | Notes |
|---|---|---|
| `company_name`, `industry`, `tin` | string | The TIN prints on billing statements |
| `address_street`, `address_barangay`, `address_city`, `address_country` | string | Printed in this order; `address` holds them joined, for search |
| `contacts` | list of Contact | `{ id, name, email, phone, position, is_primary }`; exactly one is primary |
| `primary_contact`, `email`, `phone` | string | Copies of the primary contact, for older screens |
| `total_billed_php` | number | Increased when a statement is marked Paid; only administrators can change it |
| `owner_uid` | uid | Who created the client; can't be changed |
| `archived` | boolean | Hidden from lists; only administrators can change it |

### deals/{id}

| Field | Type | Notes |
|---|---|---|
| `title` | string | |
| `client_id`, `client_name` | string | The name is copied so the board needs no extra reads |
| `value` | number | The **total contract value**, in the deal's currency; at least 0 |
| `currency` | `PHP` or `USD` | Missing means PHP |
| `stage` | string | `Lead`, `Qualified`, `Proposal Sent`, `Closed Won`, `Closed Lost` |
| `probability` | number | 0 to 100; 100 when won, 0 when lost |
| `expected_close` | date | |
| `assigned_to`, `assignee_name` | uid, string | The owner; sales representatives see only their own deals |
| `closed_at` | timestamp or null | Set when the deal closes, cleared if it reopens |
| `archived` | boolean | Administrators only |

### deals/{id}/activity/{id}

| Field | Type | Notes |
|---|---|---|
| `type` | `note` or `stage` | |
| `text` | string | Up to 2,000 characters |
| `from`, `to` | string | Stage changes only |
| `author_uid`, `author_name` | uid, string | Must be the person writing it |
| `created_at` | timestamp | |

### milestones/{id}

| Field | Type | Notes |
|---|---|---|
| `deal_id`, `deal_title`, `client_id`, `client_name` | string | |
| `assigned_to` | uid | Always the deal's owner |
| `name`, `description` | string | Printed on the statement; description up to 300 characters |
| `amount` | number | In the deal's currency, rounded to the cent |
| `percentage` | number | The share of the deal value when the payment was created. Screens always recalculate the share as `amount ÷ deal value`, because recurring and itemized payments can raise the deal value later |
| `line_items` | list | *Itemized payments only*: up to 50 `{ name, amount }` |
| `due_date` | date | |
| `status` | string | `Pending`, `Ready to Invoice` (shown as Ready to bill), `Invoiced` (Billed), `Paid` |
| `invoice_id`, `invoice_number` | string or null | Set while the payment is on a statement |
| `archived` | boolean | Administrators only; billed and paid payments can't be archived |

### invoices/{id} (billing statements)

| Field | Type | Notes |
|---|---|---|
| `invoice_number` | string | `YYYY-MM-NNN`, from the counter |
| `deal_id`, `deal_title`, `client_id`, `client_name` | string | |
| `milestone_ids` | list of IDs | 1 to 10 payments of the same deal |
| `items` | list | Frozen copy of each payment: `{ milestone_id, name, description, percentage, amount }` |
| `amount`, `currency` | number, string | The total, in the deal's currency |
| `deal_value`, `payment_days` | number | Printed on the statement |
| `client_tin`, `client_address`, `contact_name`, `contact_position` | string | Frozen at the moment of issue |
| `issue_date`, `due_date` | date | Due date defaults to 15 days after issue |
| `status` | string | `Issued`, `Paid`, `Cancelled`. **Delayed** is shown, not stored: Issued and more than 30 days old |
| `payment_reference`, `paid_at`, `paid_marked_by_uid` | string, timestamp, uid | Set when an administrator marks it Paid |
| `amount_php`, `php_rate` | number | Set when Paid: the PHP amount at that day's rate |
| `cancelled_at`, `cancelled_by_uid` | timestamp, uid | Set when cancelled |
| `assigned_to`, `issued_by_uid` | uid | |
| `archived` | boolean | Administrators only, and only once Paid or Cancelled |

### counters/invoices_YYYY

| Field | Type | Notes |
|---|---|---|
| `prefix` | string | e.g. `2026-12-` |
| `last_sequence` | number | The rules only let it go up by exactly one |

## Status lifecycles

<p align="center"><img src="diagrams/lifecycles.svg" alt="Status lifecycles for deals, payments and billing statements" width="100%"></p>

## Design decisions

- **Copied names** (`client_name` on deals, `deal_title` on milestones) let the board and tables render from one collection each, which keeps Firestore reads and costs low. They are written when the record is saved.
- **Frozen statements**: a billing statement keeps its own copy of the client, address, contact and payment lines. Editing a client later never changes a statement that was already sent.
- **Embedded contacts**: contacts are always read with their company and are few, so they live inside the client document instead of a separate collection.
- **Soft delete**: records are archived instead of deleted, so the money trail stays complete. The rules forbid deleting clients, statements and counters.
- **Contract value from payments**: for recurring and itemized payments the deal's `value` is recalculated from the payment amounts in the same batch that saves them, and every share is worked out from the current value.
- **Transactions for numbering**: statement numbers come from a counter read and written in one transaction, so two people issuing at the same time can never get the same number.

## Indexes

Firestore needs a composite index for queries that filter on more than one field. `firestore.indexes.json` defines two, both on `deals`:

| Fields | Used by |
|---|---|
| `assigned_to`, `stage` | A sales representative's open deals |
| `assigned_to`, `closed_at` | A sales representative's deals closed in the last 60 days |

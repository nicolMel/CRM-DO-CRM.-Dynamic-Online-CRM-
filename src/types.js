// Shared record definitions for the EACOMM CRM Firestore collections.
//
// The project is JavaScript, so these are JSDoc type definitions rather than TypeScript
// interfaces. VS Code reads them: import a type with
//   /** @typedef {import('../types.js').Client} Client */
// to get autocomplete and warnings on misspelled fields. Field names match Firestore exactly.
// Timestamps are Firestore Timestamps written with serverTimestamp(); dates people pick
// (due dates, close dates) are 'YYYY-MM-DD' strings in the Manila calendar.

/** @typedef {'admin' | 'sales_rep'} Role */
/** @typedef {'Lead' | 'Qualified' | 'Proposal Sent' | 'Closed Won' | 'Closed Lost'} DealStage */
/** @typedef {'Pending' | 'Ready to Invoice' | 'Invoiced' | 'Paid'} MilestoneStatus */
/** @typedef {'Draft' | 'Sent' | 'Paid' | 'Void'} InvoiceStatus  Overdue is shown, not stored: a Sent invoice past its due date. */
/** @typedef {import('firebase/firestore').Timestamp} Timestamp */

/**
 * users/{uid}: one per Firebase Authentication account, created by an administrator.
 * @typedef {Object} UserProfile
 * @property {string} full_name
 * @property {string} email
 * @property {Role} role
 * @property {boolean} is_active      Inactive accounts are signed out.
 * @property {Timestamp} [created_at]
 * @property {Timestamp} [last_login_at]  Updated on each sign-in.
 */

/**
 * One person at a client company, stored inside the client document.
 * @typedef {Object} Contact
 * @property {string} id
 * @property {string} name
 * @property {string} email
 * @property {string} phone
 * @property {string} position
 * @property {boolean} is_primary     Exactly one contact per client is primary.
 */

/**
 * clients/{id}: the shared client directory.
 * @typedef {Object} Client
 * @property {string} company_name
 * @property {string} [industry]
 * @property {string} [tin]                Philippine TIN, printed on billing statements.
 * @property {string} [address]
 * @property {Contact[]} [contacts]        Older clients may not have this yet; see lib/contacts.js.
 * @property {string} [primary_contact]    Copy of the primary contact's name, kept for older screens.
 * @property {string} [email]              Copy of the primary contact's email.
 * @property {string} [phone]              Copy of the primary contact's phone.
 * @property {number} total_billed_php     Increased when an invoice is marked Paid.
 * @property {boolean} archived            Soft delete; only admins can change it.
 * @property {string} owner_uid            The user who created the client.
 * @property {Timestamp} [created_at]
 * @property {Timestamp} [updated_at]
 */

/**
 * deals/{id}: one opportunity on the sales pipeline.
 * @typedef {Object} Deal
 * @property {string} title
 * @property {string} client_id
 * @property {string} client_name          Cached so the board renders without reading clients.
 * @property {number} value                Contract value in PHP.
 * @property {DealStage} stage
 * @property {number} probability          0–100; 100 on Closed Won, 0 on Closed Lost.
 * @property {string} [expected_close]     'YYYY-MM-DD'
 * @property {string} assigned_to          Owner's uid; sales reps only see their own deals.
 * @property {string} [assignee_name]      Cached owner name for the card.
 * @property {Timestamp | null} [closed_at]  Set on Closed Won/Lost, cleared when reopened.
 * @property {Timestamp} [created_at]
 * @property {Timestamp} [updated_at]
 */

/**
 * milestones/{id}: one payment in a closed-won deal's schedule. A deal's milestones total 100%.
 * @typedef {Object} Milestone
 * @property {string} deal_id
 * @property {string} deal_title
 * @property {string} client_id
 * @property {string} client_name
 * @property {string} assigned_to          Same as the deal's owner.
 * @property {string} name                 e.g. 'Downpayment'
 * @property {number} percentage           Share of the deal value, above 0 and up to 100.
 * @property {number} amount               PHP, rounded to the centavo.
 * @property {string} due_date             'YYYY-MM-DD'
 * @property {MilestoneStatus} status      Invoiced and Paid are set only by the billing flow.
 * @property {string | null} invoice_id
 * @property {string} [invoice_number]
 * @property {Timestamp} [created_at]
 * @property {Timestamp} [updated_at]
 */

/**
 * invoices/{id}: a billing statement for one milestone. Client details are frozen at creation.
 * @typedef {Object} Invoice
 * @property {string} invoice_number       'YYYY-MM-NNN' from counters/invoices_YYYY.
 * @property {number} amount               PHP; legacy invoices may use `total`.
 * @property {string} issue_date           'YYYY-MM-DD'
 * @property {string} due_date             'YYYY-MM-DD'
 * @property {InvoiceStatus} status
 * @property {string} client_id
 * @property {string} client_name
 * @property {string} [client_tin]
 * @property {string} [client_address]
 * @property {string} deal_id
 * @property {string} deal_title
 * @property {string} milestone_id
 * @property {string} [milestone_title]
 * @property {string} assigned_to
 * @property {string} issued_by_uid
 * @property {string | null} [payment_reference]  OR, check, or transfer reference entered when Paid.
 * @property {Timestamp | null} [paid_at]
 * @property {Timestamp} [created_at]
 * @property {Timestamp} [updated_at]
 */

/**
 * counters/invoices_YYYY: the invoice sequence. The rules only let it go up by exactly one.
 * @typedef {Object} InvoiceCounter
 * @property {string} prefix               e.g. '2026-11-'
 * @property {number} last_sequence
 * @property {Timestamp} [updated_at]
 */

export {}

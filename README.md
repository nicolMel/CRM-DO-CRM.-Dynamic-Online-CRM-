# EACOMM CRM

React + Vite + Firebase CRM starter.

## Setup
1. Install Node.js LTS.
2. In this folder run `npm.cmd install` (Windows PowerShell).
3. Run `npm.cmd run dev`.
4. Open the local URL printed by Vite.

Firebase project configuration is in `src/firebase/config.js`. Firebase Authentication Email/Password and Cloud Firestore must be enabled. Create a `users/{AUTH_UID}` document for each account with `full_name`, `email`, `role` (`admin` or `sales_rep`), and `is_active: true`.

## Firestore collections
`users`, `clients`, `deals`, `milestones`, `invoices`, and `counters`. Publish `firestore.rules` in Firebase Console > Firestore Database > Rules before using real data. Review rules with your project administrator before production.

## Login page
`src/components/LoginPage.jsx` (styles in `src/login.css`) is the sign-in screen: the EACOMM wordmark, a cursor-reactive emblem, a module list that turns the emblem's green arc, an email check, a show/hide password toggle and a Caps Lock hint. Firebase sign-in stays in `App.jsx`, which passes `email`, `password`, `error`, `busy` and `onSubmit` to it. Fonts (Barlow, Barlow Condensed) load from Google Fonts and fall back to system fonts when offline. Motion turns off for users who prefer reduced motion.

## Current functionality
- Firebase email/password login and active-role profile check.
- Live Firestore lists for clients, deals, milestones, invoices, and users.
- Shared client directory with administrator-only archiving, plus deals, milestones, and invoices scoped to the assigned sales representative.
- Milestone scheduling checks the remaining percentage. Billing supports creating a draft from a ready milestone, marking it sent, and administrator-only payment or voiding.
- Invoice creation reserves the number, saves a client snapshot, and links the milestone in one transaction. Recording payment also updates the milestone and client billed total in one transaction.
- Dashboard totals calculated from records.

## Important implementation notes
- New invoice numbers use `YYYY-MM-NNN` and the Manila calendar. The sequence comes from `counters/invoices_YYYY` and continues across months in the same year. Existing invoice numbers are kept.
- Receivables include sent invoices. Drafts enter receivables when marked sent. Sent invoices past their due date display as overdue.
- Before deploying the new rules, backfill `assigned_to` on older milestones and invoices from their linked deals' `assigned_to` values. Sales representative queries use that field. Review records with missing or ambiguous deal links before assigning them. Administrators can still read legacy records, and legacy invoice `total` and `project` fields still display.
- This is a working development baseline, not a production-certified deployment. Test permissions, invoice numbering, business validation, and all role scenarios with non-production data before launch.
- Invoice download currently creates a basic text invoice file. **Mark sent** records the status in the CRM. Email dispatch, PDF layout, payment gateway integration, user administration UI, and an activity audit trail remain separate work.

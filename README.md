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

## Current functionality
- Firebase email/password login and active-role profile check.
- Live Firestore lists for clients, deals, milestones, invoices, and users.
- Client create/edit/archive; deal create and stage drag/drop; milestone creation/status updates; invoice creation from a ready milestone and admin-only paid action; CSV deal export.
- Dashboard totals calculated from records.

## Important implementation notes
- Invoice numbering uses a Firestore transaction and the `counters/invoices` document.
- This is a working development baseline, not a production-certified deployment. Test permissions, invoice numbering, business validation, and all role scenarios with non-production data before launch.
- Invoice download currently creates a basic text invoice file; polished PDF layout is a remaining implementation task. Email dispatch, payment gateway integration, user administration UI, activity audit trail, and milestone schedule total validation are also not yet implemented.

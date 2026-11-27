# EACOMM CRM

EACOMM's CRM for managing clients, sales opportunities, payment milestones, and invoices. It uses React, Vite, Firebase Authentication, and Cloud Firestore.

## Local development

Use Node.js 24 and npm. From the project root in Windows PowerShell, run these commands and open the local URL printed by Vite.

```powershell
npm.cmd ci
npm.cmd run dev
```

Use `npm.cmd run lint` to check the code, `npm.cmd run build` to build into `dist/`, and `npm.cmd run preview` to preview the build locally.

## Firebase setup and access

1. Configure the Firebase web app in `src/firebase/config.js`. Enable Email/Password sign-in in Firebase Authentication and create a Cloud Firestore database. The local development server uses this configured Firebase project.
2. Create each account in Firebase Authentication. In Firestore, create a `users/{AUTH_UID}` document with the same UID, `full_name`, `email`, `role` (`admin` or `sales_rep`), and `is_active: true`.
3. Apply `firestore.rules` and `firestore.indexes.json` to the Firebase project before working with real data. For existing records, review the migration notes below first.

The Firestore collections are `users`, `clients`, `deals`, `milestones`, `invoices`, and `counters`.

## Workspace features

- **Sign-in and account settings.** Users can request a Firebase password reset from the sign-in screen and change their password from Account settings by confirming their current password. The Workspace ID photo is stored in the current browser for that user.
- **Overview.** See active clients, open pipeline value, outstanding invoices, upcoming deal close dates, and billing follow-ups.
- **Clients & Contacts.** Active users can search, add, and edit records in the shared client directory. Administrators can archive clients.
- **Sales Pipeline.** Add or edit deals and move them between stages on the board. Administrators can assign deals to sales representatives. Sales representatives see their assigned deals, milestones, and invoices.
- **Milestones.** Schedule payments against closed-won deals. The app checks the remaining percentage before saving a milestone. Mark a pending milestone **Ready to Invoice** when it can be billed.
- **Reports.** View deal counts by stage, closed-deal win rate, probability-weighted forecast, and billing totals. Overview and Reports can generate optional on-device summaries of aggregate figures in browsers that support the Summarizer API. The figures are available on their own.

## Billing and downloads

- Create a **Draft** invoice from a ready milestone. A single Firestore transaction reserves the invoice number, saves a snapshot of the client details, and links the invoice to the milestone.
- **Mark sent** records that the invoice was sent and moves it into receivables. Send the billing statement to the client separately. Sent invoices past their due date appear as **Overdue**.
- Administrators can record payment for a sent invoice with a payment reference. The same transaction marks the invoice and milestone **Paid** and updates the client's billed total. Voiding a draft or sent invoice returns its milestone to **Ready to Invoice**.
- In **Billing & Invoices**, use the download icon on an invoice row to save its PDF billing statement. Choose **Export → Download CSV** or **Download PDF** to save the invoice list for the current **Status** filter.
- In **Reports**, choose **Export deals → Download CSV** or **Download PDF** to save the deal list available to your account. Both list exports still download when empty. The CSV contains column headers and the PDF explains that there are no records to export.
- PDF files use built-in fonts and display unsupported characters as `?`. CSV files preserve the original text.

## Invoice numbering and existing records

- Invoice numbers use `YYYY-MM-NNN` and the Manila calendar. The sequence in `counters/invoices_YYYY` continues across months within the same year. Existing invoice numbers are kept.
- Before rolling out the rules to an existing project, backfill `assigned_to` on older milestones and invoices using their linked deal's assignee. Sales representative queries use this field. Review missing or ambiguous deal links before assigning records.
- Payment and voiding require the invoice and milestone to link to each other and reference the same deal. Review older records with missing links. Legacy invoices can still display amounts from `total` and project names from `project`.
- Verify role permissions, invoice numbering, and billing transitions with non-production data before rollout.

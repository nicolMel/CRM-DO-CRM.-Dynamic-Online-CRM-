# EACOMM CRM

EACOMM's CRM for managing clients, sales opportunities, payment milestones, and invoices, from first contact to final invoice. It is a single-page app built with React 19 and Vite 8, using Firebase Authentication and Cloud Firestore for sign-in and data. Other main dependencies are Tailwind CSS 4, `@dnd-kit/core` for the pipeline board, `jspdf` for PDF downloads, `three` for the 3D Workspace ID badge, `lucide-react` for icons, and `oxlint` for linting.

## Local development

Use Node.js 24 and npm. From the project root in Windows PowerShell, run these commands and open the local URL printed by Vite.

```powershell
npm.cmd ci
npm.cmd run dev
```

Use `npm.cmd run lint` to check the code, `npm.cmd run build` to build into `dist/`, and `npm.cmd run preview` to preview the build locally.

`npm.cmd run dev` talks to the live Firebase project set in `src/firebase/config.js` (`crm-eacomm`, also the default in `.firebaserc`).

## Local emulators and security rules tests

To work without touching live data, run the app against the Firebase Local Emulator Suite. It needs Java 11 or newer and the Firebase CLI (`npm.cmd install -g firebase-tools`). Everything uses the `demo-crm` project ID; Firebase never connects `demo-` projects to a real database. Ports are Auth 9099 and Firestore 8085 (8080 is often taken by other servers), set in `firebase.json`.

1. `npm.cmd run emulators` starts the Auth and Firestore emulators. Leave it running; the Emulator UI link it prints shows the data.
2. In a second terminal, `npm.cmd run seed:local` adds sample clients and deals plus two test accounts: `admin@eacomm.test` (administrator) and `rep@eacomm.test` (sales representative), both with the password `test-password-123`. Emulator data is cleared when the emulators stop, so seed again after each start.
3. `npm.cmd run dev:local` starts the app in emulator mode. Sign in with one of the test accounts.

`npm.cmd run test:rules` starts the emulators, runs the security rules tests in `tests/firestore.rules.test.mjs`, and shuts them down. The tests sign in as an administrator, two sales representatives, an inactive account, and a signed-out visitor, and check who can read and change clients, contacts, deals, milestones, invoices, and the invoice counter. They use Node's built-in test runner and the app's own Firebase library, so there is nothing extra to install. Run them before publishing `firestore.rules`.

## Automatic checks and deploys

GitHub Actions runs `.github/workflows/ci.yml`:

- **Every pull request to `main`** (and every push to `main`): installs dependencies, runs lint, builds the app, and runs the security rules tests on the emulators. The result shows as a check on the pull request.
- **Every push to `main`**, only after those checks pass: deploys the website, `firestore.rules`, and `firestore.indexes.json` to the `crm-eacomm` project. Merging a pull request counts as a push.

The deploy step needs a service account key, added once as a repository secret:

1. In the Firebase console, open the `crm-eacomm` project, then **Project settings → Service accounts → Generate new private key**. A JSON file downloads.
2. On GitHub, open the repository's **Settings → Secrets and variables → Actions → New repository secret**. Name it `FIREBASE_SERVICE_ACCOUNT` and paste the whole contents of the JSON file.
3. Delete the downloaded file afterwards. Never commit it: it grants admin access to the Firebase project.

Without the secret, pull request checks still run; only the deploy fails, with a message pointing here. You can also run the workflow by hand from the repository's **Actions** tab (**CI → Run workflow**).

## Firebase setup and access

1. Configure the Firebase web app in `src/firebase/config.js`. Enable Email/Password sign-in in Firebase Authentication and create a Cloud Firestore database.
2. Create each account in Firebase Authentication. In Firestore, create a `users/{AUTH_UID}` document with the same UID, `full_name`, `email`, `role` (`admin` or `sales_rep`), and `is_active: true`. There is no user-management screen yet, so this is done in the Firebase console.
3. Apply `firestore.rules` and `firestore.indexes.json` to the Firebase project before working with real data (for example with `firebase deploy --only firestore`). The indexes file is currently empty because the app only uses single-field queries. For existing records, review the migration notes below first.
4. To host the app, run `npm.cmd run build` and deploy `dist/` with Firebase Hosting. `firebase.json` already rewrites every path to `index.html`.

The Firestore collections are `users`, `clients`, `deals`, `milestones`, `invoices`, and `counters`. Any other path is denied by the rules.

## Roles

- **Administrator (`admin`).** Sees all deals, milestones, and invoices. Can assign deals to active sales representatives, archive clients, record payments, and void invoices.
- **Sales representative (`sales_rep`).** Sees only the deals, milestones, and invoices assigned to them, and cannot reassign deals. Can create deals for themselves, schedule milestones on their own closed-won deals, create draft invoices, and mark their own drafts as sent.
- **Everyone signed in.** All active users share one client directory and can search, add, and edit clients. Accounts that are missing a profile, inactive, or given an unknown role are signed out with a message explaining why.

## Workspace features

- **Sign-in.** Email and password sign-in with show/hide password, a Caps Lock hint, and friendly Firebase error messages. **Forgot password?** sends a Firebase reset link without revealing whether the account exists. Each successful sign-in updates `last_login_at`. The "Open after sign-in" cards on the sign-in screen are a visual overview of the modules and do not change where you land.
- **Account settings.** Change your password by confirming the current one, sign out, and set a profile photo (JPG, PNG, or WebP up to 10 MB, cropped to a 256 px JPEG with a preview before saving). The photo is stored only in the current browser for that user, so it does not follow the account to another device.
- **Overview.** Shows active clients, open deals, open pipeline value, and outstanding invoices. A stage list filters the upcoming deals by close date (five at a time), and a **Needs attention** queue counts deals closing in the next 7 days, milestones ready to invoice, and overdue invoices, each linking to the right page. The header shows a Workspace ID badge, rendered as a 3D lanyard with `three` and loaded on demand. It falls back to a flat card when the browser requests reduced motion or the 3D scene cannot load.
- **Clients & Contacts.** Search by company, industry, or any contact's name, position, email, or phone. Each record holds company name, industry, TIN, business address, a running **Total billed**, and a list of contacts (name, position, email, phone), one of them marked **Primary**. Click a client's contact count to see every contact. Contacts are stored on the client as `contacts: [{ id, name, email, phone, position, is_primary }]`, and the primary contact is also copied to the older `primary_contact`, `email`, and `phone` fields. Clients saved before this change show their single contact as the primary one and move to the list the next time they are edited. Administrators can archive clients, and archived clients are hidden from the list and from the deal form.
- **Sales Pipeline.** A drag-and-drop board with the stages Lead, Qualified, Proposal Sent, Closed Won, and Closed Lost. Add deals, edit them from the card, or drag them between columns. Moving a deal to Closed Won or Closed Lost sets its probability to 100% or 0% and stamps `closed_at`, and reopening it clears the stamp.
- **Milestones.** **Add new** opens the milestone schedule builder for a closed-won deal. Start from a quick split (30 / 40 / 30, 50 / 50, or 100%) or add rows yourself, each with a name, share, due date, and starting status, and see each peso amount as you type. Milestones the deal already has stay locked and count toward the total, and a split scales to fit whatever share is left. Save unlocks only when the schedule totals exactly 100%, and the last new row absorbs any centavo rounding so the amounts add up to the deal value. The whole schedule is saved in one batch, so a deal never ends up half-scheduled. Switch a milestone between **Pending** and **Ready to Invoice** until it is linked to an invoice. **Invoiced** and **Paid** are set only by the billing flow.
- **Reports.** Revenue collected, closed-deal win rate, pipeline value, probability-weighted forecast, and outstanding totals, plus a sales-by-stage chart. The **Analytics** panel (also on Overview) has Sales pipeline, Billing, and Follow-ups topics. Each can generate an optional on-device summary of those aggregate figures in browsers that support the Summarizer API, and the figures are always available on their own.

## Billing and downloads

- Create a **Draft** invoice from a ready milestone, with a due date that is not before today's Manila date. A single Firestore transaction reserves the invoice number, saves a snapshot of the client's name, TIN, and address, and links the invoice to the milestone, which becomes **Invoiced**.
- **Mark sent** records that the invoice was sent and moves it into receivables. Send the billing statement to the client separately. Sent invoices past their due date appear as **Overdue**.
- Administrators can record payment for a sent invoice with a payment reference. The same transaction marks the invoice and milestone **Paid** and adds the amount to the client's billed total. Voiding a draft or sent invoice returns its milestone to **Ready to Invoice**. Paid and void invoices are locked.
- **Billing & Invoices** shows collected revenue, outstanding, overdue, and total invoice counts, with a **Status** filter for All, Draft, Sent, Overdue, Paid, and Void. Use the download icon on an invoice row to save its PDF billing statement. Choose **Export → Download CSV** or **Download PDF** to save the invoice list for the current filter.
- In **Reports**, choose **Export deals → Download CSV** or **Download PDF** to save the deal list available to your account (deal, client, stage, and value). Both list exports still download when empty. The CSV contains column headers and the PDF explains that there are no records to export.
- PDF files use built-in fonts and display unsupported characters as `?`. CSV files preserve the original text.

## Invoice numbering and existing records

- Invoice numbers use `YYYY-MM-NNN` and the Manila calendar. The sequence in `counters/invoices_YYYY` continues across months within the same year, and the rules only let it increase by exactly one. Existing invoice numbers are kept.
- Before rolling out the rules to an existing project, backfill `assigned_to` on older milestones and invoices using their linked deal's assignee. Sales representative queries use this field. Review missing or ambiguous deal links before assigning records.
- Republish `firestore.rules` after updating. If an older version of the rules is still live, sales representatives fall back to seeing only the clients they created.
- Payment and voiding require the invoice and milestone to link to each other and reference the same deal. Review older records with missing links. Legacy invoices can still display amounts from `total` and project names from `project`.
- Verify role permissions, invoice numbering, and billing transitions with non-production data before rollout.

## Project layout

- `src/App.jsx` handles authentication and the profile check, then renders either `LoginPage` or `Dashboard`.
- `src/components/Dashboard.jsx` holds the workspace pages, forms, and exports; its data comes from `src/services/`. Overview, analytics, account settings, and the Workspace ID have their own components alongside it.
- `src/services/` holds every Firestore read and write: `workspace.js` (live listeners, scoped by role), `clients.js`, `deals.js`, `milestones.js`, and `billing.js` (the invoice transactions: create, mark sent, mark paid, void). Components call these instead of Firestore directly.
- `src/types.js` documents every record (users, clients, contacts, deals, milestones, invoices, counters) as JSDoc types. The project is JavaScript, so these stand in for TypeScript interfaces; VS Code uses them for autocomplete.
- `src/lib/` has formatting and Manila date helpers, the PDF builders (`invoicePdf.js`), and profile photo processing.
- `firestore.rules` is the source of truth for who can read and write each collection.
- `CHANGES.md` lists earlier fixes and the features still not built, including a Client 360 view, deal activity notes, a user-management screen, and end-to-end tests. `tests/` holds the security rules tests and the local seed script.
- `WelcomePage.jsx` and `CrmWelcomeSection.jsx` are an alternate welcome layout that the app does not currently use. The live sign-in screen is `LoginPage.jsx`.

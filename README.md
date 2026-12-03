# EACOMM CRM

EACOMM's CRM for managing clients, sales opportunities, payment milestones, and billing statements, from first contact to final payment. It is a single-page app built with React 19 and Vite 8, using Firebase Authentication and Cloud Firestore for sign-in and data. Other main dependencies are Tailwind CSS 4, `@dnd-kit/core` for the pipeline board, `jspdf` for PDF downloads, `three` for the 3D Workspace ID badge, `lucide-react` for icons, and `oxlint` for linting.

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
3. `npm.cmd run code-server:local` (third terminal) runs the sign-in code server against the emulators and prints each code. Install its packages once with `npm.cmd install --prefix server`.
4. `npm.cmd run dev:local` starts the app in emulator mode. Sign in with one of the test accounts, then type the code printed by the code server.

`npm.cmd run test:rules` starts the emulators, runs the security rules tests in `tests/firestore.rules.test.mjs`, the end-to-end billing test in `tests/lifecycle.test.mjs`, and the sign-in code tests in `tests/code-server.test.mjs`, and shuts them down. The rules tests sign in as an administrator, two sales representatives, an inactive account, an invited person, and a signed-out visitor, and check who can read and change clients, contacts, deals and their notes, milestones, billing statements, invites, and the statement counter. The lifecycle test runs the app's own service code through client → USD deal → milestone payments → billing statement → cancel → reissue → paid. They use Node's built-in test runner and the app's own Firebase library, so there is nothing extra to install. Run them before publishing `firestore.rules`.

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

1. Configure the Firebase web app in `src/firebase/config.js` and create a Cloud Firestore database.
2. In **Firebase console → Authentication → Sign-in method**, turn on:
   - **Email/Password**.
   - **Google**, choosing a support email.
   The second sign-in step (the emailed code) needs the sign-in code server; see below.
3. In **Authentication → Settings → Authorized domains**, make sure every address the app is opened from is listed (`crm-eacomm.web.app` and `crm-eacomm.firebaseapp.com` are there by default; add preview-channel or custom domains). Google sign-in only works on listed domains.
4. The first administrator is created by hand: an account in Firebase Authentication plus a Firestore `users/{AUTH_UID}` document with `full_name`, `email`, `role: "admin"`, and `is_active: true`. After that, administrators add everyone else on the **Team** page.
5. Apply `firestore.rules` and `firestore.indexes.json` before working with real data (`firebase deploy --only firestore`, or merge to `main` and let CI deploy them).
6. To host the app, run `npm.cmd run build` and deploy `dist/` with Firebase Hosting. `firebase.json` already rewrites every path to `index.html`.

The Firestore collections are `users`, `invites`, `clients`, `deals` (with an `activity` subcollection per deal), `milestones`, `invoices` (billing statements), and `counters`. Any other path is denied by the rules.

## Signing in

- **Step 1:** email and password, or **Sign in with Google**.
- **Step 2:** a 6-digit code is emailed to the account's address. It works once, expires in 10 minutes, and allows 5 wrong tries; **send a new code** is available after 30 seconds. Each new sign-in needs a new code; reloading the page does not.
- The code is created, emailed, and checked by the **sign-in code server** (`server/`, hosted on Render), never in the browser. A correct code adds a claim to that sign-in session, and the database rules refuse all CRM data until it is there, so skipping the screen gets nobody in. The server stores only a keyed hash of each code (`email_codes/{uid}`, which browsers cannot read).
- **Local mode:** run `npm.cmd run code-server:local` in a third terminal (after the emulators). Codes are printed in that terminal instead of being emailed.

## Sign-in code server (Render + Gmail API)

One-time setup, done by whoever manages the project. Render's free plan blocks outgoing SMTP, so the server sends through the **Gmail API** over HTTPS; the codes still come from the CRM's Gmail.

1. **A Gmail account to send codes.** Use one made for the CRM.
2. **A Google Cloud OAuth client** (console.cloud.google.com, signed in as that Gmail):
   - Create a project (any name), then **APIs & Services → Library → Gmail API → Enable**.
   - **OAuth consent screen** (Google Auth Platform): User type **External**, app name "EACOMM CRM", your email as support and developer contact. Under **Audience**, click **Publish app** so it is **In production**. (Left in *Testing*, the token stops working after 7 days.) Google shows an "unverified app" warning when you sign in; that is expected for your own account.
   - **Credentials → Create credentials → OAuth client ID → Desktop app**. Keep the client ID and secret.
3. **The refresh token.** On your own computer, in the `server` folder: `npm.cmd install`, then `npm.cmd run gmail-token`. Paste the client ID and secret, sign in with the CRM's Gmail, click **Advanced → Go to EACOMM CRM (unsafe) → Continue**, and copy the token the terminal prints.
4. **A Firebase service account key.** Firebase console → Project settings → Service accounts → **Generate new private key**. Keep the JSON file for step 5, and delete it afterwards. Never commit it.
5. **Render.** Sign up at render.com with GitHub, then **New → Blueprint** and pick this repository. Render reads `render.yaml` and creates a free web service named `eacomm-crm-code`. Fill in:
   - `FIREBASE_SERVICE_ACCOUNT`: the whole contents of the JSON file
   - `GMAIL_USER`: the CRM's Gmail address
   - `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`: from step 2
   - `GMAIL_REFRESH_TOKEN`: from step 3
   - `CODE_SECRET` is generated by Render; `ALLOWED_ORIGINS` already lists the live site. Add any other address the app is opened from (a preview channel or custom domain), comma-separated.
6. **Check the address.** Render shows the service URL (normally `https://eacomm-crm-code.onrender.com`). If it is different, put it in `.env.production` (`VITE_CODE_SERVER_URL`) and push. Opening `<that URL>/health` should show `{"ok":true}`.

Notes:
- The free plan sleeps after 15 minutes without use; the first sign-in after that can wait 30–60 seconds. The sign-in page wakes the server as soon as it opens, so it is usually awake by the time the password is typed.
- If no email arrives, open the service's **Logs** in Render. "Google refused the Gmail sign-in (invalid_grant)" means the refresh token was revoked or expired: run `npm.cmd run gmail-token` again and replace it. "Gmail answered 403" usually means the Gmail API is not enabled in the project.
- On a host that allows SMTP, `GMAIL_USER` and `GMAIL_APP_PASSWORD` (a Gmail app password) can be used instead of the OAuth settings.
- Gmail allows about 500 emails a day, plenty for this team. Ask people to check their spam folder the first time.

## Team and roles

- **Team** (administrators): add a person with their full name, Gmail address, and role. They then sign in with Google using that address; their profile is created from the invite on first sign-in and the invite is used up. Administrators can change roles, turn access off and on again, and remove invites that were not used.
- **Administrator (`admin`).** Sees all deals, milestones, and billing statements. Can assign deals, archive clients, mark statements paid, and manage the team.
- **Sales representative (`sales_rep`).** Sees only the deals, milestones, and billing statements assigned to them, and cannot reassign deals. Can create deals for themselves, create milestone payments on their own closed-won deals, issue billing statements, and cancel their own statements.
- **Everyone signed in.** All active users share one client directory. Accounts that are missing a profile (and have no invite), inactive, or given an unknown role are signed out with a message explaining why.

## Workspace features

- **Account settings.** Change your password by confirming the current one, sign out, and set a profile photo stored in the current browser.
- **Overview.** A **Needs attention** list first (delayed billing statements, milestones ready to bill, deals past or near their close date), then the week's deals, then totals and charts. All totals are in PHP.
- **Clients & Contacts.** Search by company, industry, address, or any contact. Addresses are four lines (Street, Town/Barangay, City/State, Country), printed in that order on billing statements; clients saved with the older one-line address show it in the Street field until edited. Each email is a `mailto:` link with a copy button, and phone numbers have a copy button. Click a company name for the **Client 360°** panel: details, contacts, deals, billing statements, and total billed.
- **Sales Pipeline.** Drag-and-drop board (or the **Move to…** menu on phones). Deals are priced in **PHP or USD**; USD amounts show their PHP equivalent underneath, and column totals are in PHP. Stage rules: a won deal with milestone payments stays Closed Won, and a deal needs a value above zero to be marked Closed Won. Click a deal for its panel: billing progress, next step, milestone payments, billing statements, and a **Notes & activity** log (notes plus every stage change, who and when; entries cannot be edited or deleted).
- **Currency conversion.** The USD→PHP rate comes from the free open.er-api.com feed (no key), refreshed at most every 12 hours and kept in the browser as a fallback. When a USD statement is marked paid, the rate of that day is saved on it and the client's billed total grows by the PHP amount.
- **Milestones.** **Create milestone payments** opens the schedule builder for a closed-won deal: quick splits (30 / 40 / 30, 50 / 50, 100%) or your own rows, each with a name, description, share, due date, and starting status. Amounts are in the deal's currency and the schedule must total exactly 100%. Switch a milestone between **Pending** and **Ready to bill** until it is billed.
- **Reports.** Revenue, win rate, pipeline, weighted forecast, billing chart, sales by stage, top clients, and team performance, all in PHP.

## Billing statements

- The app never says "invoice": everything is a **billing statement**. (The Firestore collection keeps its original name, `invoices`, so existing records and rules stay valid.)
- **Create billing statement**: pick a closed-won deal and tick one or more milestones that are ready to bill. The due date starts 15 days after today and can be changed; the statement's payment terms use the same number of days ("within fifteen (15) days"). One transaction reserves the statement number, saves a snapshot of the client, primary contact, address, and milestones, and marks the milestones **Billed**.
- Statuses: **Issued**, **Delayed** (still unpaid more than 30 days after the date issued), **Paid** (after an administrator presses **Mark as Paid**), and **Cancelled**.
- Actions: **Download billing**, **Mark as Paid** (administrators), **Cancel**. Statements cannot be edited; if one is wrong, cancel it (its milestones become ready to bill again) and issue a new one. Paid and cancelled statements are final.
- The PDF follows the company template: letterhead, statement number, date issued (e.g. 2 December 2026), primary contact and address, one row per milestone ("30% of Total Project Cost of: PHP 100,000.00"), total amount due, payment terms and bank details, and the signatory. Paid and cancelled copies carry a stamp.
- Exports (Excel, CSV, PDF) list each statement's currency and amount plus its PHP amount, which is the column that is totalled.

## Statement numbering and existing records

- Statement numbers use `YYYY-MM-NNN` and the Manila calendar. The sequence in `counters/invoices_YYYY` continues across months within the same year, and the rules only let it increase by exactly one.
- Older records keep working: `Draft`/`Sent` statements show as Issued (and can be paid or cancelled), `Void` shows as Cancelled, deals and milestones without a currency are PHP, and older single-milestone statements print their one milestone.
- Before rolling out the rules to an existing project, backfill `assigned_to` on older milestones and statements from their deal. Closed deals also need `closed_at` to appear on the board (it shows active deals plus deals closed in the last 60 days).
- Verify role permissions, numbering, and billing transitions with non-production data before rollout.

## Project layout

- `src/App.jsx` handles authentication and the profile check, then renders either `LoginPage` or `Dashboard`.
- `src/components/Dashboard.jsx` holds the workspace pages, forms, and exports; its data comes from `src/services/`. Overview, analytics, account settings, and the Workspace ID have their own components alongside it.
- `src/services/` holds every Firestore read and write: `workspace.js` (live listeners, scoped by role), `clients.js`, `deals.js`, `milestones.js`, `billing.js` (billing statement transactions: issue, mark paid, cancel), and `team.js` (invites and accounts). Components call these instead of Firestore directly.
- `src/types.js` documents every record (users, invites, clients, contacts, deals, activity, milestones, billing statements, counters) as JSDoc types. The project is JavaScript, so these stand in for TypeScript interfaces; VS Code uses them for autocomplete.
- `src/lib/` has formatting and Manila date helpers, the PDF builders (`invoicePdf.js`, including the billing statement template), currency (`currency.js`), addresses (`address.js`), billing statement statuses and wording (`statements.js`), and profile photo processing.
- `firestore.rules` is the source of truth for who can read and write each collection.
- `CHANGES.md` lists earlier fixes and the features still not built, including a Client 360 view, deal activity notes, a user-management screen, and end-to-end tests. `tests/` holds the security rules tests and the local seed script.
- `WelcomePage.jsx` and `CrmWelcomeSection.jsx` are an alternate welcome layout that the app does not currently use. The live sign-in screen is `LoginPage.jsx`.

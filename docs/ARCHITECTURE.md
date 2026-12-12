# System architecture

EACOMM CRM is a **serverless single-page web app**. The browser downloads a React app from Firebase Hosting, signs the person in with Firebase Authentication, and then reads and writes Cloud Firestore directly. There is no application server of our own: every rule about who may see or change what is enforced by **Firestore Security Rules** on Google's servers, so a modified browser cannot get around it.

<p align="center"><img src="diagrams/architecture.svg" alt="System architecture: users, the React web app with its three layers, Firebase Hosting, Authentication, Security Rules and Firestore, outside services, and the build and release pipeline" width="100%"></p>

## The parts

| Part | What it does | Where |
|---|---|---|
| **Web app** | Every screen, form, chart, PDF and Excel file. Runs entirely in the browser. | `src/` |
| **Firebase Hosting** | Serves the built app (`dist/`) at crm-eacomm.web.app over HTTPS. Every path returns `index.html` so links into the app work. | `firebase.json` |
| **Firebase Authentication** | Email and password accounts, and **Sign in with Google**. Gives the app a signed ID token for the person. | `src/firebase/auth.js` |
| **Cloud Firestore** | The database: eight collections of documents (see [Database design](DATABASE.md)). Pushes every change to every open screen in real time. | `firestore.indexes.json` |
| **Security Rules** | Checked by Firestore on every read and write: is the person active, what is their role, do they own the record, is the status change allowed. | `firestore.rules` |
| **Exchange-rate feed** | open.er-api.com gives the USD to PHP rate once a day; the app keeps it in the browser for 12 hours. | `src/components/exchangeRate.js` |
| **GitHub Actions** | On every pull request: lint, build, and 37 security-rule and lifecycle tests on the Firebase emulators. On every merge to `main`: deploy the app, rules and indexes. | `.github/workflows/ci.yml` |

## Inside the web app

The code is split into three layers, and each layer only calls the one below it.

1. **Pages and components** (`src/components/`): what people see. `Dashboard.jsx` is the signed-in shell (sidebar, top bar with help, calendar and notifications) and holds the Clients, Pipeline, Milestones and Billing pages; the other pages and forms have their own files. Components never talk to Firestore directly except through the services.
2. **Services** (`src/services/`): every database read and write. `workspace.js` opens the live listeners; `clients.js`, `deals.js`, `milestones.js`, `billing.js`, `team.js` and `archive.js` each own the writes for their records. Writes that must happen together use **batches** (all or nothing), and those that must read before writing use **transactions** (statement numbering, issuing, paying, cancelling).
3. **Libraries** (`src/lib/`): plain functions with no database access, so they are easy to test and reuse. Payment-schedule maths (`milestoneSchedule.js`), statement rules and wording (`statements.js`), money and dates (`currency.js`, `format.js`), report tables (`reports.js`), the Excel writer (`xlsx.js`) and the PDF builder (`invoicePdf.js`).

`src/types.js` describes every Firestore record as JSDoc types, so the editor can check field names.

## How data flows

**Signing in.** `App.jsx` listens to Firebase Authentication. When someone signs in it reads `users/{uid}`. If there is no profile yet but an administrator left an **invite** for that verified Google address, the profile is created from the invite in the same write that uses the invite up. Inactive or unknown accounts are signed out with a message.

**Live data.** After sign-in, `subscribeToWorkspace` (in `services/workspace.js`) opens one real-time listener per collection. Administrators listen to everything; sales representatives listen only to records where `assigned_to` is their own uid, which is exactly what the rules let them read. To keep reads low, the pipeline loads open deals plus deals closed in the last 60 days. Any change made by anyone appears on every open screen within a second, with no refresh.

**Writing.** A form calls a service function, the service writes to Firestore, and the rules accept or reject it. The screen then updates from the listener, so the app always shows what is really stored.

**Billing a payment** is the most involved flow:

1. A transaction reads the year's counter `counters/invoices_YYYY`, adds one, and builds the number `YYYY-MM-NNN`.
2. In the same transaction it creates the statement in `invoices/` with a frozen copy of the client, contact, address and payment lines, and marks each billed milestone **Invoiced**.
3. The rules check that the deal is Closed Won and owned by the same person, that the counter only went up by one, and that each milestone points back at the new statement.

Marking it **Paid** (administrators) records the payment reference and, for USD, the day's PHP rate, then adds the PHP amount to the client's `total_billed_php`. **Cancelling** returns its milestones to Ready to bill.

## Security model

- **Authentication**: only accounts with an active `users` profile get any data. Turning a profile inactive signs that person out at once.
- **Roles**: `admin` and `sales_rep`, stored on the profile and read by the rules on every request.
- **Ownership**: sales representatives read and change only deals, payments and statements assigned to them, and cannot reassign them. The client directory is shared.
- **Allowed changes only**: the rules list exactly which fields may change in each step. A payment can only go from Ready to bill to Billed while joining a valid statement. A statement can only become Paid (administrators) or Cancelled. Statement numbers can only go up by one.
- **Nothing is deleted**: clients, statements and counters can never be deleted; records are **archived** (hidden) by administrators instead.
- The Firebase web settings in `src/firebase/config.js` are public by design. They only identify the project; the rules decide access.

## Build and release

| Step | Command or trigger | Result |
|---|---|---|
| Local development | `npm run emulators`, `npm run seed:local`, `npm run dev:local` | The app runs at localhost against local Auth and Firestore with test accounts. Nothing touches live data. |
| Pull request | GitHub Actions `check` job | `oxlint`, `vite build`, and the rules and lifecycle tests on the emulators must all pass. |
| Merge to `main` | GitHub Actions `deploy` job | Publishes `dist/` to Hosting and the rules and indexes to Firestore (project `crm-eacomm`). |

See the [developer guide](DEVELOPMENT.md) for the commands, the [database design](DATABASE.md) for the data, and the [tech stack](TECH-STACK.md) for the libraries.

# Demo Walkthrough

The script for the live demonstration of EACOMM CRM in the final presentation. A printable copy, with the manuals and the slides, is in [deliverables](deliverables/).

## Overview

The demo follows one sale from first contact to final payment, the same path the system is built around, in about **10 minutes**.

| Part | Slides | Time |
| --- | --- | --- |
| Introduction: problem, solution, objectives | 1 to 4 | 3 min |
| The system: journey, modules, payments, roles | 5 to 8 | 3 min |
| Under the hood: architecture, database, stack, quality | 9 to 13 | 4 min |
| Screens, then the live demo (this script) | 14 to 16 | 10 min |
| Limitations, next steps, thank you | 17 to 18 | 2 min |
| Questions from the panel |  | 5 to 10 min |

Two people run the demo: a **presenter** who talks to the panel, and a **demo driver** at the keyboard. Agree on who does which before the day.

## Before the Presentation

### Choose where to run the demo

| Option | Good for | Watch out for |
| --- | --- | --- |
| **Local test copy** (recommended) | Safe: sample data and test accounts, nothing touches real records. Works without internet once started. | Must be started on the demo laptop before the presentation. Data resets when the emulators stop. |
| **Live website** (crm-eacomm.web.app) | Shows the real deployed system and Google sign-in. | Needs internet. Everything you create is real: archive the demo client and deal afterwards. |

To start the local test copy, open the project folder and run these in three terminals, in order (details in the Developer Guide, docs/DEVELOPMENT.md):

1. `npm.cmd run emulators` (leave it running)
2. `npm.cmd run seed:local` (adds sample clients, deals and the two test accounts)
3. `npm.cmd run dev:local`, then open the address it prints

> [!NOTE]
> The test accounts are an administrator and a sales representative, listed in the Developer Guide. They only exist in the local test copy.

### Set up the screen (15 minutes before)

- Window 1: sign in as the **administrator**. Window 2 (a private window): sign in as the **sales representative**. Place them side by side or switch with Alt+Tab.
- Zoom the browser to 110 to 125% so the panel can read it. Close other tabs and turn off notifications.
- Have a phone ready with the same address open, or use the browser's device toolbar (F12, then the phone icon).
- Open the PowerPoint on slide 16 (Live demo), and the User Manual PDF as a backup.
- Rehearse once with the sample names below, then re-seed (local) so the data is fresh.

### Sample data to type

| Field | Value |
| --- | --- |
| Client | Mayon Logistics Corp., industry Logistics, TIN 123-456-789-000 |
| Address | Rizal Street, Barangay Centro, Polangui, Albay, Philippines |
| Contact | Ana Reyes, Operations Manager, primary contact |
| Deal | Fleet Tracking System, PHP 300,000, assigned to the sales representative |
| Payments | Milestones 30 / 40 / 30: Downpayment, Delivery, Turnover |
| Payment reference | OR 1024 |

> [!NOTE]
> These are made-up names for the demo. Do not use a real client's details on screen.

## The Walkthrough

Each step lists what the driver does, then what the presenter says. Times are a guide; skip the optional parts if you are running late.

### Step 1: Sign in and the Overview (1 min)

1. Show the sign-in page, then sign in as the administrator.
2. On the **Overview**, point to the cards, **Needs attention** and **Upcoming deals**.
3. Open the **notification bell**, then press **Ctrl + K** and search for a client.

> [!TIP]
> **Say:** Everyone signs in with their Google account or an email and password. The Overview shows what needs attention today: payments ready to bill and statements that are overdue. Search finds any client, contact, deal or statement.

### Step 2: Add a client and a deal (1.5 min)

1. Open **Clients & Contacts**, press **Add client** and fill in the sample client and address. Press **Save client**.
2. Open the client and add the sample contact as the primary contact.
3. Open **Sales Pipeline**, press **Add deal**: the sample deal, client Mayon Logistics, PHP 300,000, stage Lead. In **Assign to**, choose the sales representative. Press **Save deal**.

> [!TIP]
> **Say:** Clients are shared by the whole team, with their tax number and billing address, so statements are always correct. A deal is a possible sale. As administrators we can assign it to any sales representative.

### Step 3: Win the deal on the pipeline (1 min)

1. Drag the deal card from **Lead** to **Proposal Sent**, then to **Closed Won**.
2. Switch to the sales representative's window: the deal is already there.
3. Press the deal to open its panel. Show the progress line, the **Next step**, and add a short note.

> [!TIP]
> **Say:** The board updates live for everyone: no refresh, no copies. When a deal is won its probability becomes 100% and the system tells us the next step: set up how the client will pay. Every stage change is logged with who made it.

### Step 4: Set up payments (1.5 min)

1. In the deal panel, press **Create milestone payments**.
2. Choose **Milestones** and the 30 / 40 / 30 preset; name the rows Downpayment, Delivery and Turnover, and set target dates. Press **Save**.
3. Optional: open the **Recurring** tab to show how 6 monthly payments set the contract value.
4. Open **Milestones**. On the Downpayment row, change the status from Pending to **Ready to bill**.

> [!TIP]
> **Say:** Projects are paid in parts. Milestones must add up to exactly 100%. For support and hosting, recurring payments work the other way: the contract value is worked out from the payments. When the work is done, we mark the payment ready to bill.

### Step 5: Issue a billing statement (1 min)

1. Press **Create billing statement** (in the deal panel's next step, or on the Billing Statements page).
2. Choose the deal, tick the Downpayment, check the due date, and press **Issue billing statement**.
3. Point out the statement number, then press **Download PDF** and show the letterhead.

> [!TIP]
> **Say:** Statement numbers follow year, month and sequence and can never repeat, even if two people issue at the same moment, because the number is taken in a database transaction. The statement keeps its own copy of the client details, so it never changes after it is issued.

### Step 6: Mark it paid and see the reports (1.5 min)

1. On the statement's row, press **Mark as Paid**, enter OR 1024 and confirm.
2. Show that the statement and its payment are now **Paid**, and the client's billed total went up.
3. Open **Reports**: revenue collected, sales by stage, top clients and team performance.
4. Press **Export deals** and choose Excel to show the export.

> [!TIP]
> **Say:** Only administrators can record a payment, and it cannot be undone, so the money trail stays trustworthy. Reports update immediately, and anything can be exported to Excel, CSV or PDF for management.

### Step 7: Roles, the team and phones (1.5 min)

1. In the sales representative's window, show that they only see their own deals and billing, and that **Mark as Paid** and **Team** are not there.
2. In the administrator's window, open **Team** and press **Add user** to show the form (cancel it). Show the role menu and **Turn off**.
3. Show the app on the phone: Overview, the pipeline's stage tabs, and Milestones as cards.

> [!TIP]
> **Say:** Permissions are checked by Google's servers through our security rules, not just hidden on screen, and 37 automated tests check them on every change. Administrators add people by Gmail address and can turn access off the moment someone leaves. And it all works on a phone.

### After the demo

- Go back to the slides (slide 17) for limitations and next steps.
- If you used the live website, archive the demo client and deal afterwards.

## If Something Goes Wrong

| Problem | What to do |
| --- | --- |
| No internet | Use the local test copy (it works offline once started), or present slides 14 and 15 and the User Manual screenshots. |
| Google sign-in fails | Sign in with email and password instead, or use the local test accounts. |
| A page shows an error or is blank | Reload the page (F5). On the local copy, check the emulators terminal is still running. |
| Typed the wrong data | Carry on: cancel the statement or archive the record. That itself shows a feature. |
| Running out of time | Skip the optional parts of steps 4 and 7; go straight from step 6 to the slides. |

## Questions to Prepare For

| Question | Suggested answer |
| --- | --- |
| Why Firebase and no back-end server? | Firebase gives sign-in, a real-time database and hosting, with security rules checked by Google. There is no server of our own to run, patch or pay for, and changes appear live for everyone. |
| How is the data protected? | Users must sign in; the security rules check the role, the record's owner and the allowed status change on every read and write. 37 automated tests prove the rules on every change. Hosting uses HTTPS. |
| What if two people issue a statement at the same time? | The number comes from a counter that is updated in a database transaction, so each statement gets the next number and none repeat. |
| What if a statement is wrong? | Issued statements are never edited. Cancel it, which returns its payments to Ready to bill, and issue a new one. |
| Can someone delete records? | Clients, statements and statement numbers can never be deleted. Old records are archived and can be restored. |
| How are US dollar deals handled? | Amounts are shown in PHP using a daily exchange rate from open.er-api.com, refreshed every 12 hours. When a statement is paid, the PHP amount and rate are saved with it. |
| What is "Delayed"? | A statement still unpaid 30 days after it was issued. It is worked out on screen from the date, not stored. |
| How did you test it? | Automated tests of the security rules and a full deal-to-payment lifecycle on the Firebase emulators, plus lint and build checks, run by GitHub Actions on every pull request. We also tested each page by hand on a computer and a phone. |
| How is it deployed? | Merging a pull request into main makes GitHub Actions build the app and deploy the website, rules and indexes to Firebase automatically. |
| What would you add next? | Emailing statements to clients, payment reminders, scheduled backups, and a link to accounting software. |

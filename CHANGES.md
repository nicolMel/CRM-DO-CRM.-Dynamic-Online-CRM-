# Audit changes

Week 2 (billing statements, accounts, currencies)
- Sign in with Google, plus a second step: a 6-digit code emailed by the sign-in code server (server/, on Render, sent through the Gmail API), required by the database rules.
- Team page: administrators add users by Gmail address and role; first Google sign-in creates the profile.
- Billing statements replace invoices everywhere in the app: one statement can bill several milestones; due date defaults to 15 days and can be changed; statuses Issued / Delayed (over 30 days) / Paid / Cancelled; actions Download billing, Mark as Paid, Cancel; statements cannot be edited.
- PDF follows the company billing statement template.
- Deals in PHP or USD; USD shows its PHP equivalent; all totals, charts, reports and exports convert to PHP at the current rate.
- Milestones: description field; "Create milestone payments".
- Client addresses in four lines (Street, Town/Barangay, City/State, Country); copy buttons and mailto links for contacts.
- Client 360° panel; deal notes and activity log; stage rules (won deals with milestones stay won; Closed Won needs a value).
- Tests: rules tests for statements, invites and notes; end-to-end billing lifecycle test using the app's service code.

Fixed
- Login: profile/inactive-account errors were erased by the automatic sign-out; now shown. Firebase errors are friendly.
- Added "Forgot password?" (Firebase password reset) and last_login_at update.
- Invoice download is now a real PDF (jsPDF) instead of a .txt file.
- Deals can now be edited (Edit button on each Kanban card).
- closed_at is set/cleared on stage change; probability set to 100/0 on Closed Won/Lost.
- Billing: status filter (All/Draft/Sent/Overdue/Paid/Void) and invoices CSV export.
- Reports: weighted forecast.
- Clients: owner_uid no longer rewritten on edit; total_billed_php initialised on create.
- firestore.rules: tolerate legacy clients without owner_uid (publish the rules again).
- Notice timer cleanup.

Still missing vs. the spec (not built)
- Industry filter dropdown (search covers industry); restore archived clients.
- Browser-driven end-to-end tests (Playwright); the lifecycle test covers the same flow at the data level.

# Audit changes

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
- Client 360 view; industry filter; pagination; restore archived.
- Deal activity notes log; 60-day Kanban cap; user-management UI.
- Playwright end-to-end tests. (Security rules tests are in tests/ and run in GitHub Actions on every pull request.)

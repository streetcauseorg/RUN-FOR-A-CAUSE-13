# RFC 13 Volunteer Portal: V2 Requirements Document

Street Cause · Run for a Cause 13 · 2 January 2027 · Draft for review

This document lists what the portal must fix or add before launch, how each fix should work, and how we will know it is done. It is based on the BRD (Draft v2, 29 December 2026) and on tests of the published code, `streetcause/main` at commit `02c6ed8`.

## Progress

Stages A to C are merged into `main`. The items marked open below still have to be finished before launch.

| Stage A item | Status |
|---|---|
| PAY-1 to PAY-4 Late payments, refunds, review list, unrelated payments | Built |
| PAY-5 Recover missed confirmations | Built. Checks when the seller opens or refreshes a sale. The check after expiry also needs a scheduler to call `/api/cron` (VER-1) |
| PAY-6 Block test payments in production | Built |
| PAY-8 One tap, one sale | Built |
| SEC-1 Survive a dropped database connection | Built |
| EML-1 to EML-5, VER-1 Automatic email, search, resend, recovery (Stage B) | Built. Needs real email settings and a scheduler |
| ADM-1 to ADM-4, ADM-9 Edit, move, hand over, reset, replace, recover Admin (Stage B) | Built |
| ADM-10 Change a volunteer's level | Built |
| SEC-2 to SEC-5 Limits and browser protection (Stage C) | Built |
| SEC-6, SEC-7 Backups and alerts (Stage C) | Backups run daily at 1 am. Email and an outside monitor still to be connected |
| VER-2 to VER-4, PERF-1 to PERF-4 Speed and size (Stage C) | Built |
| UI-1 to UI-3 Addresses, receipt, short numbers (Stage C) | Built |
| PAY-7 Live payments (Stage C) | Built, switched off |
| VER-5 to VER-7, PERF-5 Hosting (Stage C) | Open. Need the Vercel site |
| ONB-3, ONB-4 Stuck requests and unused accounts (Stage B) | Built |
| ONB-1, EML-3 First sign-in for imported and added volunteers (Stage B) | Built |

Stage C is not accepted until the load test passes on real hosting and a real backup has been restored. Stage A still has to pass with real Razorpay test keys before it is accepted. Stage B still has to send real emails through the chosen mail provider, and a 2,000-row import must be emailed in full.

**To confirm on Supabase:** when many people register at the same moment, a few requests fail with a database error and have to be repeated. It happened with the code before and after Stage A. It is probably a limit of the small test database, and over 400 read-only requests in bursts of up to 60 on the real Supabase project gave no errors. A burst of real registrations there is still to be tested, before any real people are added.

## Decisions made on 2 January 2027

| Decision | Effect |
|---|---|
| L2s and L4s may see their team's buyer phone numbers and emails | Reports stay as they are. SEC-8 is closed |
| Volunteer numbers start at V0001 | Changed in the local project folder, not yet published. ONB-2 is done there |
| The portal will run on Vercel | See "Running on Vercel" in section 6 |
| Every pass has a QR. The final design will be shared, and a mock is used until then | The mock is in the local project folder (`app/pass.tsx`), not yet published |
| Volunteers sign in with their email ID, and their first-time password is their mobile number | Used for imports, people added by Admin and password resets. They must choose a new password at first sign-in. This replaces the BRD's emailed temporary password |
| People can register at any level, with one approval | The senior directly above approves: L2 for L1, L4 for L2, L6 for L4, L8 for L6, and the Admin for L8. Admin can also decide any request. There is still one L8 and one L6. The registration page shows leaders' names and colleges to everyone |
| The registration form follows the HYA form | Full name, phone, email, college, address, government ID photo, password twice, senior, and the terms with a tick box. The HYA terms about depositing cash were replaced, because buyers pay online here. Admin can change the terms in Settings. The ID photo is shrunk on the person's device, can be opened only by the approver and Admin while the request waits, and is deleted once it is decided. Each look is in the audit log. ID photos are not in backups, so after a restore, people with waiting requests have no photo |
| The login page asks for the person's level | They choose L1 to L8 or Admin. The account decides what they can do, and a choice that does not match is refused with the right level named |
| Volunteers who forget their password go to the Admin | See ADM-3. The login page no longer offers a reset email |
| Vercel Pro will not be used | See VER-1 and VER-7 |
| Camera scanning is removed for now and will be added back later | Removed from the local project folder, not yet published. See section 7 |

The test results below describe the published version before these changes.

## 1. Where we stand

**The portal is not ready for real payments or for 2,000 volunteers.** The core works: sign-in, approvals, permissions, sales rules, spreadsheet import, reports and gate check-in. The main problems are in payments, email and admin tools.

| Must be fixed before launch | Why it matters |
|---|---|
| Late payments are not credited | A buyer pays and gets no pass, and nobody is told |
| Refunds do not cancel the pass | A refunded buyer can still enter and the volunteer keeps the units |
| Emails are never sent automatically | Every pass, receipt and login email needs an admin click |
| A dropped database connection can stop the server | The whole portal goes down until it restarts |
| Test payments are not blocked in production | One wrong setting would let people create free passes |
| Admin cannot edit, move or reset a volunteer | Everyday problems cannot be solved without a developer |
| Live payments are not supported | The code accepts Razorpay test keys only |

## 2. What was tested

Tests ran on a separate copy with temporary databases and made-up people. No real payment was taken and no email was sent.

| Test group | Result |
|---|---|
| Build | Passed |
| Existing unit tests | 4 of 4 passed |
| Existing browser suites (full flow, accounts and reports, demo, missing database) | 4 of 4 passed |
| New functional tests: accounts, sales, permissions, reports, check-in, admin | 74 of 97 passed |
| New functional tests: payments, using a stand-in for Razorpay | 9 of 14 passed |
| New screen tests at phone (390 px) and desktop (1440 px) widths | 14 of 28 passed |
| **New functional tests in total** | **97 of 139 passed, 42 failed** |

The existing suites pass because they do not cover the failing areas. Most of the 42 failures are features that were never built. Every failure is listed in section 9.

### What works

- **Permissions.** Each level sees only what it should. Opening another volunteer's sale by its ID is blocked. L8 cannot use any of the five admin actions tested.
- **Registration.** Only the chosen L2 can approve or reject. Duplicates and wrong seniors are refused. A rejected person can apply again.
- **Sales rules.** Wrong amounts are refused. A ₹5,000 donation gives 50 units. QR codes last 20 minutes and links 48 hours. Admin cannot create a sale.
- **Payment confirmation.** Forged confirmations are refused, and repeated ones count once.
- **Gate.** If 3 of 5 people enter, 2 places remain. Twelve simultaneous scans of a 5-person pass admitted exactly 5. Donation receipts cannot be used for entry.
- **Import.** The preview saves nothing and gives a reason for each bad row.
- **Screens.** Every menu page opened and fitted the screen for Admin, L1, L2 and L8 at both widths, with no browser errors.

### Speed

Measured with 2,000 volunteers and 20,000 sales on a laptop, using a small test database. Treat these as a guide, not a forecast.

| Situation | Result |
|---|---|
| L1 dashboard, one person | 92 ms |
| L8 dashboard, one person | 193 ms and 4.9 MB downloaded |
| 10 L1s at once | Typical 0.4 s, slowest 0.8 s |
| 30 L1s at once | Typical 1.2 s, slowest 2.2 s |
| 10 L8s at once | Typical 0.9 s, slowest 1.6 s |

The plan's target is under 500 ms at 100 to 250 people. Just 30 at once already misses it. Each open dashboard also repeats the download every 20 seconds.

### Not tested

- Real Razorpay, even in test mode
- Real email delivery
- The real Supabase database and the live hosting
- Camera scanning, which has since been removed
- Browsers other than Chromium
- L4 and L6 screens in a browser (their permissions were tested)
- Backup and restore

## 3. Payment requirements (critical)

### PAY-1 Credit late payments

**Now:** a payment confirmed after the QR or link expires is refused and the sale stays unpaid.
**Required:** any genuine payment for the right amount is credited, even after expiry. Expiry only stops new payments from starting.

### PAY-2 Cancel the pass on a full refund

**Now:** the code listens for `payment.refunded`. Razorpay's published event list has `refund.processed` instead, so refunds are ignored. A refund notice that arrives before its payment is also lost.
**Required:** store every `refund.processed` event. When refunds add up to the full amount, mark the sale Refunded, remove the units and cancel the pass. Arrival order must not matter. Partial refunds are stored but do not cancel the pass.

### PAY-3 Record payments that cannot be credited

**Now:** a wrong amount is refused and leaves no trace.
**Required:** wrong amounts and second payments on the same sale appear on an admin "Needs review" list. Admin can see them but cannot mark a sale paid.

### PAY-4 Ignore other Street Cause payments

**Now:** a payment for something else on the same Razorpay account gets an error reply, so Razorpay keeps retrying.
**Required:** reply with success and do nothing. Return an error only for a temporary fault, so that Razorpay retries when it should.

### PAY-5 Recover missed confirmations

**Required:** ask Razorpay directly when a volunteer refreshes a pending sale, and once more after the sale expires.

### PAY-6 Block test payments in production

**Now:** if `RFC_PAYMENTS=sandbox` is set on the live site, anyone with a checkout link can mark it paid, and the gate accepts the pass.
**Required:** refuse sandbox mode unless the site address is `127.0.0.1`. The gate must refuse passes created in test mode.

### PAY-7 Support live payments

**Built, switched off.** `RFC_PAYMENTS=razorpay-live` accepts only live keys, needs an `https` site address, and never works on a Vercel preview. Switch it on after PAY-1 to PAY-6 pass in Razorpay's test mode, and use a database that holds no test sales.

### PAY-8 One tap, one sale

**Now:** two quick submissions create two sales.
**Required:** the form carries a unique ID, so a repeat returns the same sale.

### PAY-9 Cancel a pending sale

**Required:** the seller can cancel an unpaid sale, which also closes the QR or link at Razorpay.

### How it was built

- **Code:** `lib/orders.mjs` changes a sale's status, `lib/razorpay.mjs` talks to Razorpay, and `app/api/webhook/route.ts` receives confirmations.
- **Database:** `supabase/migrations/20270102000100_payments.sql` adds the refunds and needs-review tables. `npm run db:migrate` now runs every migration in order and is safe to repeat.
- **Tests:** `tests/payments.py` covers these rules with a stand-in for Razorpay.
- **Razorpay dashboard:** switch on `qr_code.credited`, `payment_link.paid` and `refund.processed`.

## 4. Email and onboarding requirements

| ID | Priority | Now | Required |
|---|---|---|---|
| EML-1 | Built | Each email needed an admin click | Emails go out by themselves right after a sale, approval or import, passes and receipts first. The scheduler sends the rest and retries failures up to five times |
| EML-2 | Built | Admin saw only the newest 100 emails | The Email queue has pages, search, a status filter and Retry all failed |
| EML-3 | Built | Imported people got a reset link that expired in 30 minutes | They sign in with their email ID and mobile number, then choose a password. No login email is needed |
| EML-4 | Built | A volunteer could not resend a pass or receipt | A Resend button on paid sales, limited to once a minute |
| EML-5 | Built | An email interrupted while sending stayed stuck | It is sent again after 10 minutes. In rare cases a buyer may get the same email twice |
| ONB-1 | Built | People added by Admin could keep the password Admin chose | They must set their own password at first login, before anything else. It cannot be their mobile number |
| ONB-2 | Done locally | The published version starts at V0067 | Start at V0001. Run `npm run db:migrate` again on any existing database. It restarts at 1 only if no number has been issued |
| ONB-3 | Built | Requests were stuck when their L2 was deactivated | Admin can approve, reject or reassign any request |

**Known risk of EML-3, ONB-1 and ADM-3:** until a volunteer signs in for the first time, anyone who knows both their email ID and mobile number can take over the account. A phone number alone is not enough. To limit this, import people shortly before they need access, and deactivate accounts that stay unused.

| ID | Priority | Required |
|---|---|---|
| ONB-4 | Built | Volunteers can be filtered by "Not signed in yet" |

## 5. Admin requirements

| ID | Priority | Required |
|---|---|---|
| ADM-1 | Built | Edit a volunteer's name, phone, email and college. Changing the phone signs them out |
| ADM-2 | Built | Move a volunteer to another senior at the right level, or hand over a whole team. Sales and numbers stay with each person |
| ADM-3 | Built | Admin finds the volunteer by ID and clicks Reset password. Their password becomes their mobile number, they are signed out everywhere, and any sign-in block is cleared. At the next sign-in they must choose a new password before they can do anything else |
| ADM-9 | Built | A locked-out Admin sets a new password by running `create-account.ps1` again with their own phone number and ADMIN, from a computer with database access |
| ADM-4 | Built | Replace the L8 or L6: deactivate the old one, add the new one, then hand over the old one's team |
| ADM-10 | Built | Admin changes a volunteer's level in Volunteers, under Edit or move. They keep their number, password and own sales, and those sales count for the new senior. Anyone with a team or waiting requests must hand them over first. Decided on 2 January 2027 |
| ADM-5 | High | Filter transactions by status, type and date |
| ADM-6 | Medium | Set level titles and show them on ID cards, dashboards and reports |
| ADM-7 | Medium | Replace the three logos |
| ADM-8 | Decision | The BRD asks for a separate admin login. Today Admin uses the same page |

## 6. Security and reliability requirements

| ID | Priority | Now | Required |
|---|---|---|---|
| SEC-1 | Critical | A dropped idle database connection stops the server | Add an error handler to the connection pool in `lib/db.mjs`. Broken connections are logged and replaced |
| SEC-2 | Built | 15 of 15 rapid registrations were accepted | One network can send 60 registrations, 30 password changes by reset link and 10 reset requests an hour. The limits are generous because a whole college can share one Wi-Fi address |
| SEC-3 | Built | Six wrong passwords blocked that phone for 10 minutes, so a stranger could lock a volunteer out | Six wrong tries block that account for 10 minutes on that network only, with growing delays from the third. Guessing spread over many networks is stopped after 30 tries, except on a network the person has used before |
| SEC-4 | Built | No browser protection headers | Only the portal's own scripts can run, no other site can frame it, and file types cannot be disguised. When camera scanning returns, allow the camera in `next.config.mjs` |
| SEC-5 | Built | A malformed request origin caused a server error | Refused with a 403 |
| SEC-6 | Running daily at 1 am | Supabase's free plan has no automatic backups | `npm run db:backup` saves every record to one file, checks it and keeps 30 days. `npm run db:restore` puts it into an empty database. Tested on a test database. It runs every day at 1 am on the organiser's computer. Still to do: confirm a second copy elsewhere, and restore one real backup |
| SEC-7 | Built, not connected | No monitoring | Server errors, emails that failed for good and payments needing review are listed in Needs review and emailed to Admin, at most once an hour. `/api/health` lets an outside monitor notice when the database or scheduler stops. It needs email, the scheduler and a monitor to be set up |
| SEC-8 | Closed | L2s and L4s can export buyers' phone and email for their own team | Keep this. Decided on 2 January 2027 |

### Running on Vercel

| ID | Priority | Required |
|---|---|---|
| VER-1 | Built, not connected | Call `/api/cron` every minute to send queued emails and check expired sales. Vercel's free plan allows scheduled jobs only once a day, so the setup guide shows how to use Supabase's scheduler. Confirm it is available on the plan in use |
| VER-2 | Built | Every screen is now a few kilobytes. The Excel file is sent as it is written, which Vercel's limit does not apply to |
| VER-3 | Built | Import files are limited to 4 MB |
| VER-4 | Built | Sign-in and registration limits are kept in the database |
| VER-5 | High | Set `DATABASE_URL`, `RFC_BASE_URL`, the Razorpay keys and the email settings in Vercel. Without `RFC_BASE_URL`, emailed links point to `127.0.0.1` |
| VER-6 | Rule built, setup open | Use separate databases and keys for preview and live sites. The portal refuses real payments on a Vercel preview |
| VER-7 | Critical | Get written confirmation from Vercel that the free plan may be used. Its terms limit the Hobby plan to "personal or non-commercial use", and this portal sells passes. If Vercel says no, use Pro or Street Cause's own server |

SEC-1 still matters on Vercel. A crash there affects one running copy rather than the whole site, but people using that copy see errors.

## 7. Speed, screens and reports

### Gate check-in without a camera

The Check-in page now has only a pass code box. The code inside the pass QR is 64 characters long and is not printed on the pass, so **staff cannot type it in by hand today**.

| ID | Priority | Required |
|---|---|---|
| GATE-1 | High, by 15 February | Add camera scanning back before the event. Until then the code box works with handheld QR readers |
| GATE-2 | Medium, by 15 February | As a backup for damaged QRs, let staff find a pass by booking number and confirm the buyer's name |
| GATE-3 | High | Replace the mock when the approved pass design arrives. Keep the QR at least as large as in the mock, dark on a light background, and test that it reads on screen and on paper |

### Speed

| ID | Priority | Required |
|---|---|---|
| PERF-1 | Built | Totals, team counts and rankings are calculated in the database. 812 comparisons with the earlier calculation matched, on random teams and sales |
| PERF-2 | Built | Sales, volunteers, requests, audit log and reports load 50 at a time, with search on the server |
| PERF-3 | Built | Once a minute, and only while the page is visible, the portal refreshes its small summary and an open Dashboard. An unpaid sale that is open is checked every 10 seconds |
| PERF-4 | Built | A database connection is held only while a statement or transaction runs. Each running copy of the site may use 8 |
| PERF-5 | Open | Repeat the load test on real hosting at 100, 250 and 500 people with 100,000 sales. On a laptop with 100,000 sales: no screen over 10 KB, one L1 dashboard 11 ms, 30 at once 0.1 s (1.2 s before), the full Excel file 11 s. On the real Supabase from a laptop, 60 read-only requests at once took about 1 second with no errors. Choose the Vercel region nearest the Supabase region |

### Screens

| ID | Priority | Now | Required |
|---|---|---|---|
| UI-1 | Built | The phone Back button left the portal, and refreshing returned to the Dashboard | Each screen, sale and team member has its own address. Search and page number are kept too |
| UI-2 | Built | The pass had no volunteer name, and the receipt had no payment ID or volunteer name | Both show every item the BRD lists |
| UI-3 | Built | Booking numbers looked like `RFC13-P-d9c504e1790188310468` | `RFC13-P-00126` and `RFC13-D-00065`. Numbers are given when a sale starts, so unpaid sales leave gaps. Older sales keep their numbers |
| UI-4 | Medium | The ID card has no logos in the card and only a print button | Add logos and an image download |
| UI-5 | Medium | My Sales has no status filter | Add All, Paid, Pending, Expired and Refunded |
| UI-6 | Medium | No leaderboard images | 1080 × 1920 images for L6 and L8, with the top 50 L1s across three |
| UI-7 | Medium | Leaderboards omit the L1's L2 and L4, and the L2's L4 | Show them under each name |
| UI-8 | Medium | The dashboard shows one combined number of volunteers | Show L4, L2 and L1 counts separately, and the number of donations beside donation units |
| UI-9 | Low | Losing the connection shows "Failed to fetch" | "You appear to be offline. Nothing was saved. Please try again." |
| UI-10 | Low | A negative amount previews as `₹-500` | Show a hint instead. The sale is already refused |
| UI-11 | Built | The login page said "Volunteer portal ? Test environment" | The stray `?` is gone, and test wording disappears in live mode |
| UI-12 | Low | Unknown addresses show a plain error page | A branded page with a link home |
| UI-13 | Low | Dates appear as `2027-02-28` | `28 February 2027` |

### Reports

| ID | Priority | Required |
|---|---|---|
| REP-1 | Medium | One-tap Today, Yesterday, Last 7 days and All dates |
| REP-2 | Medium | Fill the columns that are always blank: Level title, Approved / activated, Login email sent, Last login, Deactivated, Pass or Receipt emailed, Last resend asked, Refunded |
| REP-3 | Medium | Show the L4 and L6 names in reports downloaded by an L2 |
| REP-4 | High, by 15 February | Check-in report: booking number, buyer, passes bought, passes used, time and scanner |

## 8. Delivery plan

### Step 1: Start from the right code

The project folder's `nextjs-portal` branch has no commits, and its code is older than `streetcause/main`. A file-by-file comparison found no code there that needs merging.

1. Save the whole folder to a local branch, `backup-local`. Do not push it.
2. Create `portal-fixes` from `streetcause/main`.
3. Bring back the planning documents, including this one, and reapply the camera removal, the V0001 change and the mock pass. Leave the older demo data and ID card images in the backup, because the published demo uses anonymised data.
4. Rebuild, run every test, and restart the local site on port 3014.
5. Push `portal-fixes` and open a pull request after approval.

```powershell
git add -A
git commit -m "Backup of local work before sync"
git branch -m backup-local
git switch -c portal-fixes streetcause/main
git checkout backup-local -- RFC13-Demo-Review.md RFC13-Development-Plan.md RFC13-V2-RD.md
```

### Step 2: Build in this order

| Stage | Contents | Ready when |
|---|---|---|
| A. Safe payments | PAY-1 to PAY-6, PAY-8, SEC-1 | All payment tests pass, in Razorpay test mode too |
| B. People and email | EML-1 to EML-5, VER-1, ONB-1, ONB-3, ADM-1 to ADM-4 | A 2,000-row test sheet is imported and every email is sent without clicks |
| C. Ready for the public | SEC-2 to SEC-7, VER-2 to VER-7, PERF-1 to PERF-5, UI-1 to UI-3, PAY-7 | Load targets are met and a backup has been restored |
| **Pilot launch** | 10, then 30, 100, 500 and 2,000 people | No unexplained payment differences at each step |
| D. Completeness | PAY-9, ADM-5 to ADM-8, UI-4 to UI-13, REP-1 to REP-3 | Organiser accepts against the BRD |
| E. Gate, by 15 February | GATE-1 to GATE-3, REP-4, tests with the chosen way of reading passes, and a rehearsal with poor internet | A rehearsal is completed at the venue |

### Launch checklist

- [ ] A real ₹100 pass credits 1 unit, and its pass arrives by email without a click
- [ ] A ₹5,000 donation credits 50 units and sends a receipt only
- [ ] A payment made just before expiry is credited
- [ ] A failed payment credits nothing
- [ ] A full refund removes the units, and the gate refuses the pass
- [ ] An imported volunteer sets a password, accepts the terms and downloads an ID card
- [ ] A new L1 registers and their L2 approves
- [ ] Admin moves a volunteer and resets a password
- [ ] Each level sees only what it should
- [ ] Reports match the Razorpay dashboard
- [ ] Test payment mode is refused on the live site
- [ ] A backup has been restored successfully

### Decisions needed from the organiser

1. Who will supply the final pass design, and when? (GATE-3)
2. Is a separate admin login page still needed? (ADM-8)
3. Is one L8 and one L6 still right?
4. Still to be supplied: venue, level titles, page wording, five resource links, volunteer sheet, Razorpay approval of the website and email sender setup.

## 9. Every failed check

| Area | Check that failed | Requirement |
|---|---|---|
| Access | Malformed origin handled without a server error | SEC-5 |
| Onboarding | Password change forced at first login | ONB-1 |
| Onboarding | Numbers start at V0001 | ONB-2 |
| Sales | Double tap creates one sale | PAY-8 |
| Sales | Short booking number | UI-3 |
| Sales | Resend pass or receipt (server) | EML-4 |
| Sales | Emails sent automatically | EML-1 |
| Sales | Pass shows volunteer name | UI-2 |
| Sales | Receipt shows payment ID | UI-2 |
| Payments | Wrong amount recorded for review | PAY-3 |
| Payments | Payment just after expiry credited | PAY-1 |
| Payments | Unrelated payments ignored quietly | PAY-4 |
| Payments | Full refund cancels the pass | PAY-2 |
| Payments | Cancel a pending sale | PAY-9 |
| Reports | "Pass emailed" filled in | REP-2 |
| Reports | No volunteer column always blank | REP-2 |
| Reports | Check-in report | REP-4 |
| Reports | One-tap date ranges | REP-1 |
| Admin | Edit a volunteer | ADM-1 |
| Admin | Move a volunteer | ADM-2 |
| Admin | Reset a password | ADM-3 |
| Admin | Level titles | ADM-6 |
| Admin | Replace logos | ADM-7 |
| Admin | Temporary password emailed on import | EML-3 |
| Admin | Filter transactions by status | ADM-5 |
| Accounts | Stranger cannot lock someone out | SEC-3 |
| Accounts | Requests handled when the L2 is deactivated | ONB-3 |
| Accounts | Registration spam limited | SEC-2 |
| Public | Separate admin login | ADM-8 |
| Public | Protection headers | SEC-4 |
| Public | Branded 404 page | UI-12 |
| Screens | Refresh keeps the page | UI-1 |
| Screens | Back button works | UI-1 |
| Screens | My Sales status filter | UI-5 |
| Screens | Resend button | EML-4 |
| Screens | ID card download | UI-4 |
| Screens | ID card logos | UI-4 |
| Screens | Negative amount hidden | UI-10 |
| Screens | Readable offline message | UI-9 |
| Screens | Leaderboard images | UI-6 |
| Screens | Seniors shown on leaderboards | UI-7 |
| Screens | Separate L4, L2 and L1 counts | UI-8 |

Other items came from separate checks or from reading the code. The server crash (SEC-1), lost early refunds (PAY-2), unreachable emails (EML-2) and blank L4/L6 columns (REP-3) were each reproduced separately. Sandbox blocking (PAY-6), L8/L6 replacement (ADM-4) and stuck emails (EML-5) were found in the code.

## 10. Sources

- RFC13-Volunteer-Portal-BRD-v2.pdf, in the project's Resources folder
- [Razorpay refund events](https://razorpay.com/docs/webhooks/refunds)
- [Razorpay event list](https://razorpay.com/docs/us/webhooks/all)
- [Vercel scheduled job limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- [Vercel function limits](https://vercel.com/docs/functions/limitations)
- [Vercel terms of service](https://vercel.com/legal/terms)
- [Supabase scheduled jobs](https://supabase.com/docs/guides/functions/schedule-functions)

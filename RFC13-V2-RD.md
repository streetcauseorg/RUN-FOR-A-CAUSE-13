# RFC 13 Volunteer Portal: V2 Requirements Document

Street Cause · Run for a Cause 13 · 2 January 2027 · Draft for review

This document lists what the portal must fix or add before launch, how each fix should work, and how we will know it is done. It is based on the BRD (Draft v2, 29 December 2026) and on tests of the published code, `streetcause/main` at commit `02c6ed8`.

## Decisions made on 2 January 2027

| Decision | Effect |
|---|---|
| L2s and L4s may see their team's buyer phone numbers and emails | Reports stay as they are. SEC-8 is closed |
| Volunteer numbers start at V0001 | Changed in the local project folder, not yet published. ONB-2 is done there |
| The portal will run on Vercel | See "Running on Vercel" in section 6 |
| Every pass has a QR. The final design will be shared, and a mock is used until then | The mock is in the local project folder (`app/pass.tsx`), not yet published |
| Vercel Pro will not be used | See VER-1 and VER-7 |
| Camera scanning is removed for now | Removed from the local project folder, not yet published. See section 7 |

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

**Required:** add a separate live mode that accepts only live keys. Switch it on after PAY-1 to PAY-6 pass in Razorpay's test mode.

### PAY-8 One tap, one sale

**Now:** two quick submissions create two sales.
**Required:** the form carries a unique ID, so a repeat returns the same sale.

### PAY-9 Cancel a pending sale

**Required:** the seller can cancel an unpaid sale, which also closes the QR or link at Razorpay.

### Proposed design

This is a draft and has not been run.

New migration. `lib/migrate.mjs` currently runs one fixed file, so it must first be changed to run each new file once.

```sql
BEGIN;
ALTER TABLE rfc13.orders ADD COLUMN IF NOT EXISTS refunded bigint;
CREATE TABLE rfc13.refunds(
 id text PRIMARY KEY, payment text NOT NULL,
 amount integer NOT NULL CHECK(amount>0), created bigint NOT NULL
);
CREATE INDEX refunds_payment ON rfc13.refunds(payment);
CREATE TABLE rfc13.payment_issues(
 payment text PRIMARY KEY, order_id text NOT NULL REFERENCES rfc13.orders(id),
 amount integer NOT NULL, reason text NOT NULL, created bigint NOT NULL
);
ALTER TABLE rfc13.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfc13.payment_issues ENABLE ROW LEVEL SECURITY;
COMMIT;
```

`lib/orders.mjs`:

```js
// One payment is handled at a time, so a refund and its payment cannot miss each other.
const lock=(d,payment)=>run(d,"SELECT pg_advisory_xact_lock(hashtext($1))",payment)

const applyRefund=(d,payment)=>run(d,`UPDATE rfc13.orders SET status='Refunded',refunded=$2
 WHERE payment=$1 AND status='Paid' AND units*10000<=
 (SELECT coalesce(sum(amount),0) FROM rfc13.refunds WHERE payment=$1)`,payment,Date.now())

export async function settle(d,remote,provider,payment,amount,when){
 return await transaction(d,async()=>{
  await lock(d,payment)
  const row=await one(d,"SELECT * FROM rfc13.orders WHERE remote=$1 AND provider=$2 FOR UPDATE",remote,provider)
  if(!row)return "not-ours"
  if(row.payment===payment)return "duplicate"
  const reason=row.payment?"Second payment":row.units*10000!==amount?"Wrong amount":null
  if(reason){
   await run(d,`INSERT INTO rfc13.payment_issues(payment,order_id,amount,reason,created)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,payment,row.id,amount,reason,Date.now())
   return "needs-review"
  }
  const token=random()
  await run(d,"UPDATE rfc13.orders SET status='Paid',paid=$1,payment=$2,token=$3 WHERE id=$4",when,payment,token,row.id)
  await log(d,provider,"Payment confirmed",row.id)
  if(await applyRefund(d,payment))return "refunded"
  // queue the pass or receipt email here, as today
  return "paid"
 })
}

export async function refund(d,r){
 return await transaction(d,async()=>{
  await lock(d,r.payment_id)
  await run(d,`INSERT INTO rfc13.refunds(id,payment,amount,created)
   VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,r.id,r.payment_id,r.amount,Date.now())
  return await applyRefund(d,r.payment_id)?"refunded":"stored"
 })
}
```

`app/api/webhook/route.ts`: on `refund.processed`, pass `payload.refund.entity` to `refund()`. Return 403 for a bad signature, 200 for every handled or ignored event, and 500 for a database fault.

In the Razorpay dashboard, switch on `qr_code.credited`, `payment_link.paid` and `refund.processed`.

The older Express build on `origin/main` (`src/sales.js`, `src/razorpay.js`) already follows these rules and is a useful reference.

## 4. Email and onboarding requirements

| ID | Priority | Now | Required |
|---|---|---|---|
| EML-1 | Critical | Each email needs an admin click | A background job sends queued emails in batches, retries failures and records the time sent. Pass and receipt emails go first |
| EML-2 | Critical | Admin sees only the newest 100 emails, so older ones cannot be sent | Pages, search and a status filter |
| EML-3 | Critical | Imported people get a reset link that expires in 30 minutes | New accounts get a set-password link valid for 7 days. Forgot Password links stay at 30 minutes |
| EML-4 | High | A volunteer cannot resend a pass or receipt | A Resend button on paid sales, limited to once a minute |
| EML-5 | Medium | An email interrupted while sending stays stuck | Retry it automatically after 10 minutes |
| ONB-1 | High | People added by Admin can keep the password Admin chose | They must set their own password at first login, before anything else |
| ONB-2 | Done locally | The published version starts at V0067 | Start at V0001. Run `npm run db:migrate` again on any existing database. It restarts at 1 only if no number has been issued |
| ONB-3 | High | If an L2 is deactivated, their pending requests are stuck | Admin can approve, reject or reassign any request |

EML-3 and ONB-1 replace the BRD's emailed temporary password with a safer set-password link. The organiser should confirm this change.

## 5. Admin requirements

| ID | Priority | Required |
|---|---|---|
| ADM-1 | Critical | Edit a volunteer's name, phone, email and college |
| ADM-2 | Critical | Move a volunteer to another senior. Their sales and number stay with them, and loops are refused |
| ADM-3 | Critical | Send a volunteer a password reset link |
| ADM-4 | High | Replace the L8 or L6. Today a deactivated L8 or L6 still blocks a new one |
| ADM-5 | High | Filter transactions by status, type and date |
| ADM-6 | Medium | Set level titles and show them on ID cards, dashboards and reports |
| ADM-7 | Medium | Replace the three logos |
| ADM-8 | Decision | The BRD asks for a separate admin login. Today Admin uses the same page |

## 6. Security and reliability requirements

| ID | Priority | Now | Required |
|---|---|---|---|
| SEC-1 | Critical | A dropped idle database connection stops the server | Add an error handler to the connection pool in `lib/db.mjs`. Broken connections are logged and replaced |
| SEC-2 | High | 15 of 15 rapid registrations were accepted | Limit registrations and reset requests per network address |
| SEC-3 | High | Six wrong passwords block that phone for 10 minutes, so a stranger can lock a volunteer out | Limit by phone and network address together, and slow down repeated attempts |
| SEC-4 | High | No browser protection headers | Add content-security, anti-framing and no-sniff headers |
| SEC-5 | Low | A malformed request origin causes a server error | Refuse it cleanly with a 403 |
| SEC-6 | High | No backups are set up in this version | Daily Supabase backup, 30 days kept, a second copy elsewhere, and one tested restore. Check what the chosen Supabase plan includes |
| SEC-7 | High | No monitoring | Alert on server errors, failed emails and payments needing review |
| SEC-8 | Closed | L2s and L4s can export buyers' phone and email for their own team | Keep this. Decided on 2 January 2027 |

### Running on Vercel

| ID | Priority | Required |
|---|---|---|
| VER-1 | Critical | Run a job every minute to send queued emails and check expired sales. Vercel's free Hobby plan allows scheduled jobs only once a day, and Pro will not be used. Proposed: Supabase's built-in scheduler calls a protected address on the portal. Supabase documents one-minute schedules, but confirm they are available on the plan in use |
| VER-2 | Critical | Keep every reply under 4.5 MB, Vercel's standard limit. The L8 dashboard reached 4.9 MB with 20,000 sales, so it may stop loading. PERF-1 and PERF-2 fix this |
| VER-3 | High | Limit import files to 4 MB. The portal accepts up to 5 MB today, but Vercel's standard limit for uploads is 4.5 MB |
| VER-4 | High | Keep sign-in and registration limits in the database, because Vercel runs several copies of the site |
| VER-5 | High | Set `DATABASE_URL`, `RFC_BASE_URL`, the Razorpay keys and the email settings in Vercel. Without `RFC_BASE_URL`, emailed links point to `127.0.0.1` |
| VER-6 | High | Use separate databases and keys for preview and live sites |
| VER-7 | Critical | Get written confirmation from Vercel that the free plan may be used. Its terms limit the Hobby plan to "personal or non-commercial use", and this portal sells passes. If Vercel says no, use Pro or Street Cause's own server |

SEC-1 still matters on Vercel. A crash there affects one running copy rather than the whole site, but people using that copy see errors.

## 7. Speed, screens and reports

### Gate check-in without a camera

The Check-in page now has only a pass code box. The code inside the pass QR is 64 characters long and is not printed on the pass, so **staff cannot type it in by hand today**.

| ID | Priority | Required |
|---|---|---|
| GATE-1 | High, by 15 February | The pass keeps its QR. Provide a way to read it, because the portal's camera is removed: handheld QR readers, which type into the code box, or staff phones' own camera apps, which would need the QR to hold a check-in link |
| GATE-2 | Medium, by 15 February | As a backup for damaged QRs, let staff find a pass by booking number and confirm the buyer's name |
| GATE-3 | High | Replace the mock when the approved pass design arrives. Keep the QR at least as large as in the mock, dark on a light background, and test that it reads on screen and on paper |

### Speed

| ID | Priority | Required |
|---|---|---|
| PERF-1 | Critical | Calculate totals, team counts and rankings in the database instead of sending every sale to the browser |
| PERF-2 | Critical | Load sales and volunteers 50 at a time, with search done on the server |
| PERF-3 | High | Refresh only a small summary, every 60 seconds and only while the page is visible |
| PERF-4 | High | Do not hold a database connection while waiting for Razorpay, email or password checks. Only 3 connections are available per server |
| PERF-5 | High | Repeat the load test on real hosting at 100, 250 and 500 people with 100,000 sales |

### Screens

| ID | Priority | Now | Required |
|---|---|---|---|
| UI-1 | High | The phone Back button leaves the portal, and refreshing returns to the Dashboard | Each screen has its own address |
| UI-2 | High | The published pass has no volunteer name, and the receipt has no payment ID or volunteer name | The local mock pass now shows every item the BRD lists. The receipt still needs its payment ID and volunteer name |
| UI-3 | High | Booking numbers look like `RFC13-P-d9c504e1790188310468` | Use `RFC13-P-00126` and `RFC13-D-00065` |
| UI-4 | Medium | The ID card has no logos in the card and only a print button | Add logos and an image download |
| UI-5 | Medium | My Sales has no status filter | Add All, Paid, Pending, Expired and Refunded |
| UI-6 | Medium | No leaderboard images | 1080 × 1920 images for L6 and L8, with the top 50 L1s across three |
| UI-7 | Medium | Leaderboards omit the L1's L2 and L4, and the L2's L4 | Show them under each name |
| UI-8 | Medium | The dashboard shows one combined number of volunteers | Show L4, L2 and L1 counts separately, and the number of donations beside donation units |
| UI-9 | Low | Losing the connection shows "Failed to fetch" | "You appear to be offline. Nothing was saved. Please try again." |
| UI-10 | Low | A negative amount previews as `₹-500` | Show a hint instead. The sale is already refused |
| UI-11 | Low | The login page says "Volunteer portal ? Test environment" | Replace the stray `?` with `·`, and remove test wording in live mode |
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
2. Will staff read QRs with handheld readers or their phones' own cameras? (GATE-1)
3. Is a set-password link acceptable instead of an emailed temporary password? (EML-3)
4. Is a separate admin login page still needed? (ADM-8)
5. Is one L8 and one L6 still right?
6. Still to be supplied: venue, level titles, page wording, five resource links, volunteer sheet, Razorpay approval of the website and email sender setup.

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

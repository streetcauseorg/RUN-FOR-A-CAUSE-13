# RFC 13 — Website development plan of action

Planning baseline dated 30 December 2026 · Street Cause · Run for a Cause 13

## 1. Project overview

Build a mobile-first volunteer sales portal at **rfc.streetcause.org** for **2,000+ registered volunteers**. Keep the architecture reusable for RFC 14 and future events.

- Original launch target — 2 January 2027. A fresh sequential build cannot meet this date. Reassess the schedule after checking for the implementation mentioned in the BRD.
- Proposed gate readiness — 15 February 2027. Event day — 28 February 2027. Venue pending.
- Hosting — Street Cause server. Payments — Razorpay. Email — Zoho.
- Hierarchy — L8 → L6 → L4 → L2 → L1, with a separate Admin login. Confirm the single L8 and single L6 assumption.
- All volunteer levels can sell. L1 sees personal sales, L2 and L4 see their teams, and L6 and L8 have organisation-wide visibility.
- Sales are volunteer-only. No cash, personal UPI, screenshot confirmation or manual payment overrides, including by Admin.
- Individual units equal passes plus donation units. Team units sum sales by all descendants. Total units equal individual plus team units.

### Reference material

The [BRD](Resources/RFC13-Volunteer-Portal-BRD-v2.pdf) defines business rules. The [HTML](Resources/RFC13-portal-screens.html) and [PDF](Resources/RFC13-portal-screens.pdf) guides define screen references. Use the [volunteer](Resources/RFC13-sample-report-volunteers.xlsx), [pass](Resources/RFC13-sample-report-passes.xlsx) and [donation](Resources/RFC13-sample-report-donations.xlsx) workbooks as export examples. Their sample totals reconcile to 351 passes + 539 donation units = 890 units (₹89,000).

The [clickable demo](Resources/RFC%2013%20portal%20demo.html) is now available and supplies the visual reference. The BRD describes an existing build tested with simulated payments. The workspace now includes a Next.js prototype. Checklists track work to verify or complete.

## 2. Proposed technology architecture

| Component | Technology |
| --- | --- |
| Frontend | Next.js, TypeScript |
| Styling and UI | Tailwind CSS, shadcn/ui |
| Backend | Next.js, Node.js |
| Database and ORM | PostgreSQL, Prisma |
| Cache and background jobs | Redis, BullMQ |
| Authentication | Secure session-based authentication |
| Payments and email | Razorpay, Zoho SMTP |
| Excel and charts | ExcelJS, Recharts |
| Deployment | Docker, Nginx |
| Monitoring | Sentry and server monitoring |

```text
2,000+ users → HTTPS / Nginx → Next.js application → Backend services
                                                       ├─ PostgreSQL → Backups
                                                       ├─ Redis cache
                                                       ├─ Razorpay
                                                       └─ BullMQ → Workers
                                                                    ├─ Zoho email
                                                                    └─ PDF / Excel
```

Process emails, pass generation and large exports in background jobs so volunteers can continue working.

## 3. Phase-wise development plan

### Phase 00 — Requirements and planning

**Estimate** — 1–2 working days  
**Deliverable** — Approved requirements, user journeys and development roadmap.

- [ ] Review the six reference files in Resources
- [ ] Finalise scope and navigation
- [ ] Confirm volunteer hierarchy and level titles
- [ ] Define permissions for each role
- [ ] Confirm pass and donation rules
- [ ] Map volunteer, buyer, admin and scanner journeys
- [ ] Identify external integrations and owners
- [ ] Confirm server availability and locate any existing implementation
- [ ] Define acceptance criteria

### Phase 01 — Project foundation

**Estimate** — 1–2 working days  
**Deliverable** — Working application foundation.

- [x] Initialise Next.js and TypeScript
- [ ] Configure Tailwind CSS and reusable shadcn/ui components
- [x] Initialise Git if needed
- [ ] Configure PostgreSQL and Prisma
- [ ] Configure Redis and BullMQ
- [ ] Separate development, staging and production environments and configuration
- [ ] Set up error handling and logging
- [x] Establish automated tests

### Phase 02 — UI/UX and design system

**Estimate** — 3–4 working days  
**Deliverable** — Responsive frontend prototype using sample data.

- [ ] Confirm RFC 13 navy, blue and yellow palette, Street Cause branding, typography, logos, icons, spacing and layouts
- [ ] Build navigation bars, mobile bottom navigation and desktop sidebar
- [ ] Create dashboard cards, forms, data tables and charts
- [ ] Build search, filters, modals and notifications
- [ ] Design loading, error and success states
- [ ] Prototype authentication and onboarding
- [ ] Prototype role dashboards, sales, teams and leaderboards
- [ ] Prototype admin screens, reports and public pages
- [ ] Compare phone and desktop layouts with the HTML and PDF screen guides

### Phase 03 — Database and backend architecture

**Estimate** — 2–3 working days  
**Deliverable** — Working backend services and populated test database.

- [ ] Define database relationships and migrations
- [ ] Generate permanent unique volunteer numbers that are never reused
- [ ] Index frequent queries and implement hierarchical queries
- [ ] Enforce transaction integrity, validation and duplicate prevention
- [ ] Generate 2,000 synthetic volunteer accounts in a test environment
- [ ] Generate realistic sales data for the 100,000-record capacity target

#### Core database tables

| Table | Purpose |
| --- | --- |
| Users | Volunteer accounts |
| Roles | Access levels |
| Hierarchy | Reporting relationships |
| Registrations | New volunteer applications |
| Sessions | Login sessions |
| Sales | Pass and donation transactions |
| Payments | Razorpay payment information |
| Passes | Digital entry passes |
| Donations | Donation details |
| Refunds | Refund records |
| Check-ins | Event entry records |
| Resources | Volunteer materials |
| Email logs | Delivery history |
| Notifications | User notifications |
| Settings | Website configuration |
| Audit logs | Administrative activity |

### Phase 04 — Authentication and onboarding

**Estimate** — 2–3 working days  
**Deliverable** — Complete account and onboarding flows.

- [ ] Implement phone-based volunteer login and separate email-based admin login
- [ ] Implement forgot password with a uniform response and single-use 30-minute email reset links
- [ ] Require imported users to change temporary passwords at first login
- [ ] Record acceptance of terms
- [ ] Implement L1 self-registration with L2 selection
- [ ] Notify L2 by email and support approval or rejection
- [ ] Assign a permanent volunteer number upon activation
- [ ] Generate downloadable ID cards without collecting photos or government IDs
- [ ] Enforce role permissions, account deactivation and session management

### Phase 05 — Admin management portal

**Estimate** — 3–4 working days  
**Deliverable** — Admin can independently manage 2,000 volunteers and portal settings.

- [ ] Build admin overview and searchable, filterable volunteer directory
- [ ] Add and edit individual volunteers
- [ ] Import Excel and CSV with name, phone, email, college, level and reports-to fields
- [ ] Preview valid and rejected rows before saving, with reasons for duplicates and invalid seniors
- [ ] Manage hierarchy, transfers and handovers
- [ ] Activate and deactivate accounts and reset passwords
- [ ] Manage resources, event settings, logos, level titles and website content
- [ ] View transactions without manual sale creation or editing
- [ ] Manage email delivery and administrative audit history

### Phase 06 — Sales and payments

**Estimate** — 4–5 working days  
**Deliverable** — End-to-end payment flows verified in Razorpay test mode.

- [ ] Collect buyer or donor name, phone and email
- [ ] Select pass quantity and calculate price automatically at ₹100 each
- [ ] Validate donations of at least ₹100 in ₹100 multiples and calculate units
- [ ] Generate exact-amount Razorpay QR codes valid for 20 minutes
- [ ] Generate remote payment links valid for 48 hours
- [ ] Show payment countdown and live status
- [ ] Verify payment confirmation signatures and amounts on the server
- [ ] Credit the correct volunteer exactly once per confirmed payment
- [ ] Handle failed and expired payments without credit or documents
- [ ] Reverse units and cancel the pass on full refund
- [ ] Implement transaction history and Razorpay reconciliation

### Phase 07 — Digital passes, receipts and emails

**Estimate** — 2–3 working days  
**Deliverable** — Automated document generation and delivery.

- [ ] Design branded passes with unique booking numbers and one QR per booking showing group size
- [ ] Generate numbered donation thank-you receipts without entry rights or 80G certification
- [ ] Generate PDFs
- [ ] Configure Zoho SMTP and verify daily and peak sending capacity
- [ ] Send temporary login credentials and registration approval emails
- [ ] Send payment confirmation with the appropriate pass or receipt
- [ ] Allow volunteers to resend paid documents
- [ ] Queue emails in the background, retry failures and retain delivery history

### Phase 08 — Volunteer dashboards and hierarchy

**Estimate** — 3–4 working days  
**Deliverable** — Role-specific dashboards backed by confirmed transactions.

- [ ] Build L1, L2, L4, L6 and L8 dashboards with a prominent New Sale action
- [ ] Display individual sales, team sales, total units and amount raised
- [ ] Separate pass quantities, donation counts and donation units
- [ ] Show recent transactions and daily performance graphs
- [ ] Show active volunteer and pending approval counts
- [ ] Enable level-by-level team navigation and individual profiles
- [ ] Implement volunteer search, team performance breakdowns and rankings

### Phase 09 — Leaderboards and resources

**Estimate** — 2 working days  
**Deliverable** — Rankings and role-specific resource centre.

- [x] Show L2 their top 10 L1s on the dashboard
- [x] Show L4 all their L2s and top 20 L1s
- [x] Show L6 and L8 all L4s, top 10 L2s and top 50 L1s
- [x] Rank L4 and L2 by total sales and L1 by individual sales, sharing places for ties
- [x] Update rankings as sales change
- [ ] Export 1080 × 1920 story images for L6 and L8, splitting the top 50 across three images
- [ ] Provide L1 Kit, Donor Kit, SC Main Deck and Open Libraries to all volunteers
- [ ] Restrict L2 Kit to L2 and above

### Phase 10 — Reports and analytics

**Estimate** — 3 working days  
**Deliverable** — Reports matching the sample Excel workbooks.

- [ ] Build on-screen reports and Excel downloads
- [ ] Match the 39-column Volunteers report with Summary and Volunteers sheets
- [ ] Match 28-column Pass sales and Donations reports with Summary, details, By day, By hour and Not completed sheets
- [ ] Track refunds and exclude unpaid and refunded sales from totals
- [ ] Export both sale types together on one sheet
- [ ] Offer Today, Yesterday, Last 7 days, All dates and custom ranges with IST timestamps to the second
- [ ] Restrict Volunteers to L6, L8 and Admin and scope sales reports to each permitted team
- [ ] Exclude passwords and pass QR codes from reports
- [ ] Generate large exports in background jobs
- [ ] Reconcile totals against Razorpay
- [ ] Define the check-in report for Phase 14

### Phase 11 — Public website

**Estimate** — 2–3 working days  
**Deliverable** — Branded login, registration and public information pages.

- [ ] Connect volunteer login and registration pages
- [ ] Publish About Us, Contact Us and Pricing without login
- [ ] Publish approved Terms and Conditions, Privacy Policy and Refund Policy without login
- [ ] Build a 404 page
- [ ] Optional — add an event landing page and countdown
- [ ] Optional — add Street Cause impact, previous editions, sponsors and FAQs

### Phase 12 — Performance, reliability and testing

**Estimate** — 4–5 working days  
**Deliverable** — Release candidate with measured performance and acceptance results.

- [ ] Test functionality, mobile layouts, desktop layouts and browser compatibility
- [ ] Verify role permissions on pages, files and downloads
- [ ] Test payment lifecycle, repeated confirmations, refunds and email delivery
- [ ] Check report accuracy and database performance
- [ ] Run authorised staging load tests at normal, high and peak concurrency
- [ ] Optimise indexes, pagination and connection pooling
- [ ] Cache dashboards and leaderboards and verify updates after payments and refunds
- [ ] Tune background workers and optimise images
- [ ] Automate backups and test restoration
- [ ] Configure application monitoring
- [ ] Complete user acceptance testing and record results

#### Proposed performance and reliability targets

| Metric | Target |
| --- | --- |
| Registered volunteers | 2,000+ |
| Sales records | 100,000+ |
| Normal concurrency | 100–250 users |
| Initial high-load target | 500 concurrent users |
| Peak simulation | 2,000 concurrent users |
| Dashboard load | Under 2 seconds |
| Standard API response | Under 500 ms at p95 |
| Duplicate payment credits | Zero |
| Availability | 99.9% |
| Backup retention | 30 days |

Record results at each load level. Registration volume alone does not establish concurrent capacity.

### Phase 13 — Production deployment

**Estimate** — 1–2 working days  
**Deliverable** — Live production portal with a documented rollback procedure.

- [ ] Configure production server, domain and HTTPS
- [ ] Deploy the application, production database, Redis and workers
- [ ] Configure Razorpay production integration and payment confirmations
- [ ] Configure production Zoho email delivery
- [ ] Enable monitoring and off-site backups
- [ ] Prepare rollback procedure before rollout
- [ ] Import actual volunteer accounts and verify reporting lines
- [ ] Conduct authorised live payment checks and verify emails and reports
- [ ] Roll out in stages using the rollout table below

#### Live checks and staged rollout

Verify first login, ID card generation, L1 approval, a ₹100 pass credited as one unit, and a ₹5,000 donation credited as 50 units with a receipt only. Confirm failed payments earn nothing, full refunds reverse credits and cancel passes, and reports reconcile. Use authorised transactions only.

| Stage | Total users |
| --- | --- |
| Internal testing | 10 |
| Leadership testing | 30 |
| Pilot volunteers | 100 |
| Limited rollout | 500 |
| Full rollout | 2,000 |

Review payment accuracy, email delivery, errors and latency before expanding each cohort.

### Phase 14 — Event-day management

**Estimate** — 3–4 working days  
**Deliverable** — Rehearsed gate entry system and attendance reports.

- [ ] Assign scanner permissions through Admin
- [ ] Build a mobile camera QR scanner and verify bookings
- [ ] Display buyer, passes purchased and remaining balance
- [ ] Allow partial group entry and retain unused passes
- [ ] Coordinate simultaneous scanners to prevent duplicate entry
- [ ] Reject invalid, fully used and refunded passes
- [ ] Log time, count and scanner for every scan
- [ ] Display live attendance, check-in history and per-scanner statistics
- [ ] Export booking number, buyer, passes bought, passes used, time and scanner
- [ ] Prepare a venue connectivity contingency plan
- [ ] Rehearse event-day operations

## 4. Recommended starting server configuration

| Resource | Starting configuration |
| --- | --- |
| CPU | 8 vCPU |
| RAM | 16 GB |
| Storage | 150 GB NVMe SSD |
| Operating system | Ubuntu Server LTS |
| Database | PostgreSQL |
| Cache | Redis |
| Web server | Nginx with HTTPS |
| Backups | Daily automated backups with an off-site copy |
| Monitoring | Continuous |

Validate sizing against measured workloads before committing to peak capacity.

## 5. Development timeline

| Phase | Module | Working days |
| --- | --- | --- |
| 00 | Requirements and planning | 1–2 |
| 01 | Project foundation | 1–2 |
| 02 | UI/UX and design system | 3–4 |
| 03 | Database and backend architecture | 2–3 |
| 04 | Authentication and onboarding | 2–3 |
| 05 | Admin management portal | 3–4 |
| 06 | Sales and payments | 4–5 |
| 07 | Digital passes, receipts and emails | 2–3 |
| 08 | Volunteer dashboards and hierarchy | 3–4 |
| 09 | Leaderboards and resources | 2 |
| 10 | Reports and analytics | 3 |
| 11 | Public website | 2–3 |
| 12 | Performance, reliability and testing | 4–5 |
| 13 | Production deployment | 1–2 |
| 14 | Event-day management | 3–4 |
|  | **Sequential total** | **36–49** |

These preliminary estimates assume sequential work. Independent streams can overlap. Confirm server details, Razorpay domain setup, Zoho sender configuration, original logo, venue, level titles, approved copy, volunteer sheet and five resource links during planning.

## 6. Release strategy

### Release 1 — Essential selling platform

Critical priority. Include authentication, onboarding, admin management, passes, donations, Razorpay, digital documents, email delivery, basic dashboards, essential reports, required public pages and production testing.

### Release 2 — Complete management platform

High priority. Add advanced dashboards, team analytics, leaderboards, shareable posters, advanced Excel reports, resource centre, enhanced admin controls and approved public website enhancements.

### Release 3 — Event readiness

Event-critical. Deliver QR scanning, attendance management, partial check-ins, live entry statistics, event reports and venue testing. Target 15 February 2027.

Releases describe scope. Bring forward essential parts of later phases for Release 1 and repeat relevant testing and deployment checks for every release.

## 7. Development principles

1. Design mobile-first.
2. Reuse components across pages.
3. Centralise business logic.
4. Manage content through the database.
5. Enforce permissions on the server. Hash passwords and keep provider secrets server-side.
6. Keep volunteer information out of hardcoded application logic.
7. Prohibit manual payment manipulation.
8. Automate tests for critical workflows.
9. Validate performance with 2,000 synthetic volunteers.
10. Separate development and production environments.
11. Document each completed phase.
12. Keep the architecture reusable for future RFC editions.

## 8. Execution cycle

**Plan → Design → Develop → Test → Review → Document → Next phase**

Start with Phase 00. Maintain this checklist alongside the master requirements, user journeys and database design. Record acceptance results and unresolved decisions before closing each phase.



## Prototype checkpoint, 30 December 2026

Phase 02 is in progress. The volunteer preview uses the HTML demo styling and sample workbook transactions. The L2 example starts at 116 units (95 team plus 21 individual), while the earlier HTML demo shows 64. The workbook organisation total is 890. Sample data is bundled with the browser and changes are temporary. Keep real records out of this build.

The production build and four Node tests passed. Run npm test for totals, hierarchy and payment state tests. With the preview running on port 3014, run python tests/preview.py with Playwright Chromium for mobile and desktop checks. Tested a pending donation, reopening it, simulated payment, team navigation and L8 roll-up.

Open items include requirements sign-off, venue, level titles, hosting, authentication, server-side permissions, storage, payment verification, document delivery, reports, admin and gate workflows. The demo role selector and simulated buyer action are for local preview only.

## Coverage audit, 30 December 2026

Compared the volunteer prototype with BRD v2, the demo, screen references, development checklist and sample exports. All 66 active volunteer totals matched the workbook when calculated from paid transactions. The two pending registrations have no volunteer numbers. Two refunded bookings are excluded from totals.

| Phase | Verified or present locally | Missing or unverified |
| --- | --- | --- |
| 00 | Seven reference files available | Requirements approval, prior server build, level titles, venue, hierarchy confirmation and service owners |
| 01?03 | Next.js, TypeScript, sample fixtures, tests, responsive volunteer UI | Database, queues, environment separation, migrations, server endpoints, logging and complete component system |
| 04 | Role picker, downloadable sample IDs, password and logout previews, local approval list | Login, registration, reset, sessions, onboarding, activation, permanent numbers, issued ID generation. Approval buttons only hide requests |
| 05 | No admin area | Admin login, imports, people management, content, transactions, email and audit history |
| 06?07 | Local pending and paid states, expiry logic, sample document text | Phone and email are validated then discarded. No usable QR or link, gateway, failure handling, live refunds, persistent records, valid documents, PDF or delivery |
| 08?09 | Five dashboards, team drill-down, leaderboards, tied ranks and senior pending counts | Search, daily graphs, story image exports, live resource URLs, real permissions and persistent updates |
| 10?11 | Sales filter, basic report screens and CSV downloads | Full workbook fields, date filters, Excel, reconciliation and public About, Contact, Pricing, Terms, Privacy and Refund pages |
| 12?14 | Four Node tests and Chromium smoke checks at 390 and 1440 pixels | Load and recovery testing, deployment, monitoring, backups, scanner, check-in and live acceptance tests |

The browser checks cover donation by simulated link, pending balance, paid roll-up, team navigation, senior boards, L1 menu and simulated pass by QR. They do not establish production readiness. All sample records are accessible in the client. Do not import real people or accept real payments into this preview.

## Local accounts and workbook update

This supersedes the account, resource and export entries in the earlier coverage audit. See [local setup](LOCAL-SETUP.md). Phone login, session persistence, password changes and logout now work for provisioned local accounts. SQLite holds accounts and sessions only. Five official resource URL settings are supported. Actual URLs are outstanding. Reports now download Excel files with the supplied sample fields and include simulated transactions where data is available. Workbook summary formatting, custom date ranges and production report permissions remain outstanding. The public demo and sales data are still fictional and client-side.

Verified a temporary L2 account and configured resource, plus Excel sheet counts, detail column counts and aggregate units for all three sample report types and the combined export structure. The mobile and desktop preview tests and four unit tests passed.

## Full-stack local implementation checkpoint

This checkpoint supersedes the earlier prototype-only coverage notes. See [setup and acceptance instructions](LOCAL-SETUP.md). The root application now uses server-side sessions and a SQLite database. The original browser fixtures remain isolated at /demo. The local build uses SQLite and a manual outbox in place of the proposed production PostgreSQL, Redis and BullMQ services.

- Account flows include first administrator setup, L1 sign-up and L2 approval, terms, password change and single-use recovery, logout and deactivation.
- Admin tools include volunteer creation, import preview, activation, scanner assignment, event and resource settings, public content, email queue and audit history.
- Sales include sandbox checkout, persistent orders, document links, group admissions, scoped dashboards, rankings and Excel downloads. Signed-in exports use the reference headers. Some historical fields have no recorded value. The combined sheet has a Type column.
- The build, four unit tests, account tests, demo browser checks and temporary full-stack workflow passed. Tests covered CSV duplicate rejection, workbook column counts, mobile checkout, password reset reuse rejection and group admission limits.
- External payment and mail integrations are unverified. No real money was collected and no external messages were sent. Physical camera use, live infrastructure, server sizing, operational recovery, production access review, bulk load testing and venue readiness remain unverified. Do not treat this milestone as approval for a public launch.

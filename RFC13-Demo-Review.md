# RFC 13 demo review

Source — Resources/RFC 13 portal demo.html. Static inspection of the embedded page data, styles and script. Counts include repeated detail pages across roles.

## First acceptance checks

- Open the demo as L2 Sai Priya (V0005). Show 43 team units and 21 personal units, totalling 64 units or ₹6,400. Include three L1s, one pending approval, top L1s and latest sales.
- Use Anek, navy #081427, panels #0c2444 and gold #ffc72c. Collapse navigation into a menu below 56rem. Use a sticky 13rem sidebar above that breakpoint.
- Collect buyer name, phone and email. Offer ₹100 passes or donations in ₹100 increments. Select QR or link and create a pending sale. Reopen it from sales history.
- A simulated paid ₹300 donation should bring personal units to 24, overall units to 67 and donation count to six. Keep team units at 43. Show a numbered receipt. Pass sales should show a pass instead.
- Keep demo role switching and pretend payment isolated from production. Demo sales are held per role. The script simulates approvals and login. Exports, sharing, calls, email delivery and most form saves are placeholders.
- Confirm venue, level titles and public page copy. Keep the demo sample of 838 units separate from the workbook sample of 890.

## Current build gaps

The prototype opens with L1 sample data and a light dashboard. It has local sales, a payment status filter and simulated checkout. Prioritise the L2 layout and navigation, then pending sales and document previews. Other roles, onboarding, reports, admin and public routes remain outstanding.

## Embedded page inventory

### new

- /dashboard × 1
- /sales/new × 1
- /sales × 1
- /id-card × 1
- /resources × 1
- /reports × 1
- /password × 1
- /reports/passes × 4
- /reports/donations × 4
- /welcome/terms × 1

### l1

- /dashboard × 1
- /sales/new × 1
- /sales × 1
- /id-card × 1
- /resources × 1
- /reports × 1
- /password × 1
- /sales/{id} × 6
- /reports/passes × 4
- /reports/donations × 4

### l2

- /dashboard × 1
- /sales/new × 1
- /sales × 1
- /team × 1
- /approvals × 1
- /id-card × 1
- /resources × 1
- /reports × 1
- /password × 1
- /team/{id} × 3
- /sales/{id} × 13
- /team/all × 1
- /reports/passes × 4
- /reports/donations × 4

### l4

- /dashboard × 1
- /sales/new × 1
- /sales × 1
- /team × 1
- /leaderboard × 1
- /id-card × 1
- /resources × 1
- /reports × 1
- /password × 1
- /team/{id} × 25
- /sales/{id} × 73
- /team/all × 1
- /reports/passes × 4
- /reports/donations × 4

### l6

- /dashboard × 1
- /sales/new × 1
- /sales × 1
- /team × 1
- /leaderboard × 1
- /id-card × 1
- /resources × 1
- /reports × 1
- /password × 1
- /team/{id} × 64
- /sales/{id} × 187
- /team/all × 1
- /reports/volunteers × 6
- /reports/passes × 9
- /reports/donations × 6

### l8

- /dashboard × 1
- /sales/new × 1
- /sales × 1
- /team × 1
- /leaderboard × 1
- /id-card × 1
- /resources × 1
- /reports × 1
- /password × 1
- /team/{id} × 65
- /sales/{id} × 189
- /team/all × 1
- /reports/volunteers × 6
- /reports/passes × 9
- /reports/donations × 6

### admin

- /admin × 1
- /admin/people × 2
- /admin/import × 1
- /admin/transactions × 1
- /admin/reports × 1
- /admin/content × 1
- /admin/emails × 1
- /admin/password × 1
- /admin/people/new × 1
- /admin/people/{id} × 51
- /admin/transactions/{id} × 50
- /admin/reports/volunteers × 4
- /admin/reports/passes × 4
- /admin/reports/donations × 4

### out

- /login × 1
- /register × 1
- /forgot × 1
- /about × 1
- /contact × 1
- /pricing × 1
- /terms × 1
- /privacy × 1
- /refunds × 1
- /admin/login × 1


# RFC 13 local full-stack portal

Open http://127.0.0.1:3014 for the database-backed application. The independent sample walkthrough is at http://127.0.0.1:3014/demo. No shared or default password is shipped. Use fictitious data while testing.

## Supabase Postgres

Use Node 24. Install dependencies with npm ci. Select the Supabase project dedicated to RFC 13. Keep the rfc13 schema out of the exposed schemas in the Data API settings. All queries use a server-only PostgreSQL connection. The application retains its own password hashes and cookie sessions.

1. In Supabase Connect, copy the transaction pooler URI (port 6543) for DATABASE_URL. Use the session pooler (port 5432) or direct connection for DIRECT_URL. Use the actual URI values, including a percent-encoded database password. Keep both in the ignored .env.local file, never in NEXT_PUBLIC variables.
2. Run npm run db:migrate once against the intended project, or run each file in supabase/migrations, in name order, through the Supabase SQL editor. Run it again after every update; repeating it is safe. The script creates the private rfc13 schema, tables, indexes and volunteer number sequence. Use the schema owner for the application connection. RLS is enabled and there are no browser-facing policies.
3. For Vercel set DATABASE_URL in the server environment and redeploy. The migration can be applied locally. DIRECT_URL is not needed at runtime. Supabase's public certificate is built in, so no certificate setting is needed. SUPABASE_DB_CA is only for a different database provider with its own certificate. Certificate verification stays enabled for remote connections.
4. Bootstrap the administrator from your local shell with the database configured. Run .\create-account.ps1 -Phone YOUR_TEN_DIGIT_NUMBER -Volunteer ADMIN and enter a fresh password at the prompt. Alternatively use the local setup page below with a recovery email. Do not enable local setup or sandbox payments on Vercel.
5. No SQLite accounts, sessions, sales or credentials are copied automatically. Keep any earlier local database private. Check the target project before creating accounts.

## Start locally

Run npm run build after code changes. For isolated local testing with a development Supabase project use these PowerShell settings.

    $env:RFC_SETUP="local"
    $env:RFC_PAYMENTS="sandbox"
    $env:RFC_BASE_URL="http://127.0.0.1:3014"
    npm.cmd start -- -p 3014

## First use

1. Choose Set up administrator on the login page. This option is available only for the local setup host while no ADMIN user exists. Use a ten-digit phone and a unique test password. Sign in.
2. Set the event details, approved public copy, terms and official HTTPS resource links in Settings.
3. People can register at any level from the login page. One approval is enough: the senior they choose, one level up, approves them, and the Admin approves the L8. So start with the L8, then the L6, and so on. Admin can also decide any request, or create people directly with Add volunteer. Volunteers choose their level and sign in with their email ID. The level must match their account. Their first-time password is their mobile number, and they must replace it at first sign-in. To reset a volunteer, search for their number in Volunteers and choose Reset password.
4. Alternatively use Import to preview a CSV or XLSX with Name, Phone, Email, College, Level and Reports to. Use an existing volunteer ID or a phone number for Reports to. A new parent in the same sheet must be referenced by phone. Imports are limited to 2,500 rows and 4 MB. Imported volunteers also sign in first with their email ID and mobile number.
5. Register an L1, approve the request as the assigned L2, then sign in as the L1. Terms are accepted on the registration form. People added by Admin or Import accept them after their first sign-in.
6. Create a sale. Open the checkout link on this computer and complete the test payment. Refresh status to see the ticket or receipt. Only a pass can be admitted. Use Check-in as an admin or assigned scanner. Loopback links are local to this computer.
7. Compare team results and download reports from Reports. Reports use IST. Unrecorded historical timestamps are blank.

## Integrations

The local preview uses simulated checkout. Without RFC_PAYMENTS new orders are disabled. A separate razorpay-test mode accepts test keys only. Its configuration uses RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET. The callback endpoint is /api/webhook, with the qr_code.credited, payment_link.paid and refund.processed events. Simulated checkout works only when RFC_BASE_URL is a 127.0.0.1 or localhost address, and never on Vercel.

To catch missed confirmations, have a scheduler send a POST request to /api/cron every minute with the header Authorization: Bearer followed by CRON_SECRET, a random value of at least 16 characters.

Real payments use RFC_PAYMENTS=razorpay-live, which accepts live keys only, needs an https RFC_BASE_URL and never works on a Vercel preview. Do not switch it on until the payment tests pass with real test keys. Use a new database for the live site, because test sales would count in the totals. Never put live keys on a local computer.

## Backups

Supabase's free plan has no automatic backups. Run npm run db:backup every day. It saves all records to the backups folder, reads the file back to check it, and deletes its own files after 30 days. To save elsewhere, add the folder: npm run db:backup -- D:\rfc-backups. The files hold names, phone numbers, emails and password hashes, so keep them private. They are never committed. If the project folder is inside OneDrive, the backups folder is copied there too.

To run it every day at 1 am, run this once in PowerShell, in the project folder. The same Windows user must be signed in; a locked screen is fine. If the computer is off or asleep at 1 am, the backup runs when it is next available.

    $run=New-ScheduledTaskAction -Execute (Get-Command node).Source -Argument "--env-file-if-exists=.env.local lib/backup.mjs" -WorkingDirectory (Get-Location).Path
    $set=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RunOnlyIfNetworkAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 10)
    Register-ScheduledTask -TaskName "RFC 13 backup" -Action $run -Settings $set -Trigger (New-ScheduledTaskTrigger -Daily -At 1am)

To restore, create an empty database, set DIRECT_URL to it, run npm run db:migrate, then npm run db:restore -- backups\FILE-NAME. It refuses a database that already holds records. People sign in again afterwards.

## Monitoring

Point a free uptime monitor at https://YOUR-SITE/api/health and ask it to check every 5 minutes. It answers 503 when the database stops, or when the scheduler has not run for 10 minutes. Server errors, emails that failed for good and payments needing review are listed in Needs review and emailed to the Admin's address.

SMTP_HOST, SMTP_USER, SMTP_PASS and RFC_BASE_URL switch on email. Delivery uses TLS on port 465. More accounts can share the work as SMTP_USER_2 and SMTP_PASS_2, up to 5. An account that is refused or reaches its daily limit is skipped for an hour. SMTP_FROM_NAME sets the sender name. Once they are set, emails are sent automatically, so use a test mailbox and made-up people until launch. RFC_BASE_URL must be the public address, because it is used in the links. Real delivery has not been tested.

The scheduler at /api/cron also sends waiting emails and retries failures. On Supabase, enable the pg_cron and pg_net extensions, then run this in the SQL editor with your own address and secret.

    select cron.schedule('rfc13-every-minute','* * * * *',$$
     select net.http_post(
      url:='https://YOUR-SITE/api/cron',
      headers:='{"Authorization":"Bearer YOUR-CRON-SECRET"}'::jsonb,
      timeout_milliseconds:=60000)
    $$);

If the Admin is locked out, run .\create-account.ps1 again with the Admin's phone number and ADMIN to set a new password.

The five resource settings can also be supplied through RFC_L1_KIT, RFC_L2_KIT, RFC_DONOR_KIT, RFC_SC_MAIN_DECK and RFC_OPEN_LIBRARIES. Local guides are provided until official material is supplied.

## Verification

Run npm test and npm run build. Python tests use Playwright Chromium and openpyxl. Run python tests/fullstack.py, python tests/accounts.py, python tests/payments.py, python tests/reset.py, python tests/operations.py, python tests/public.py and python tests/register.py with ports 3021, 3018, 3022, 3023, 3024, 3026 and 3028 free for temporary servers. The test harness starts an isolated PGlite PostgreSQL instance on loopback and overrides both connection URLs. Run python tests/preview.py with the local app running on 3014.

The implementation is suitable for local evaluation. Outstanding work includes operational hosting, external provider verification, approved public content, scheduled backups, data retention, load testing on real hosting, event rehearsal, scanner reporting and leaderboard image generation.

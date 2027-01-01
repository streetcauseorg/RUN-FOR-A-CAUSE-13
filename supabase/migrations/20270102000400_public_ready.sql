-- Safe to run more than once.
BEGIN;
-- Counts of recent tries, kept in the database because the site runs as several copies.
-- Also holds the scheduler's last heartbeat. Network addresses are stored only as hashes.
CREATE TABLE IF NOT EXISTS rfc13.limits(key text PRIMARY KEY,n integer NOT NULL,"until" bigint NOT NULL);
CREATE INDEX IF NOT EXISTS limits_until ON rfc13.limits("until");
-- Server errors, failed emails and payments needing review, counted by hour. alerted is when Admin was told.
CREATE TABLE IF NOT EXISTS rfc13.problems(hour bigint NOT NULL,place text NOT NULL,code text NOT NULL,n integer NOT NULL DEFAULT 1,alerted bigint,PRIMARY KEY(hour,place,code));
-- Short booking numbers.
CREATE SEQUENCE IF NOT EXISTS rfc13.pass_number;
CREATE SEQUENCE IF NOT EXISTS rfc13.donation_number;
-- Totals and lists for 100,000 sales.
CREATE INDEX IF NOT EXISTS orders_paid ON rfc13.orders(owner,type) INCLUDE(units) WHERE status='Paid';
CREATE INDEX IF NOT EXISTS orders_recent ON rfc13.orders(created DESC,id DESC);
CREATE INDEX IF NOT EXISTS seller_recent ON rfc13.orders(owner,created DESC,id DESC);
CREATE INDEX IF NOT EXISTS audit_recent ON rfc13.audit(at DESC);
CREATE INDEX IF NOT EXISTS applications_waiting ON rfc13.applications(parent) WHERE status='Pending';
ALTER TABLE rfc13.limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfc13.problems ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rfc13.limits,rfc13.problems FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA rfc13 FROM PUBLIC;
COMMIT;

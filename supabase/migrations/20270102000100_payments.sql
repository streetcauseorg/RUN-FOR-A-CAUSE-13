-- Safe to run more than once.
BEGIN;
ALTER TABLE rfc13.orders ADD COLUMN IF NOT EXISTS refunded bigint;
ALTER TABLE rfc13.orders ADD COLUMN IF NOT EXISTS request text;
ALTER TABLE rfc13.orders ADD COLUMN IF NOT EXISTS checked bigint;
ALTER TABLE rfc13.orders ADD COLUMN IF NOT EXISTS swept bigint;
CREATE UNIQUE INDEX IF NOT EXISTS order_request ON rfc13.orders(owner,request);
CREATE INDEX IF NOT EXISTS order_sweep ON rfc13.orders(expires) WHERE status='Pending' AND swept IS NULL;
CREATE TABLE IF NOT EXISTS rfc13.refunds(
 id text PRIMARY KEY,payment text NOT NULL,amount integer NOT NULL CHECK(amount>0),created bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS refunds_payment ON rfc13.refunds(payment);
CREATE TABLE IF NOT EXISTS rfc13.payment_issues(
 payment text PRIMARY KEY,order_id text NOT NULL REFERENCES rfc13.orders(id),
 amount integer NOT NULL,reason text NOT NULL,created bigint NOT NULL
);
ALTER TABLE rfc13.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfc13.payment_issues ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rfc13.refunds,rfc13.payment_issues FROM PUBLIC;
COMMIT;

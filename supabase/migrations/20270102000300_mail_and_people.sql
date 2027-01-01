-- Safe to run more than once.
BEGIN;
ALTER TABLE rfc13.mail ADD COLUMN IF NOT EXISTS priority integer NOT NULL DEFAULT 5;
ALTER TABLE rfc13.mail ADD COLUMN IF NOT EXISTS tries integer NOT NULL DEFAULT 0;
ALTER TABLE rfc13.mail ADD COLUMN IF NOT EXISTS due bigint NOT NULL DEFAULT 0;
ALTER TABLE rfc13.mail ADD COLUMN IF NOT EXISTS created bigint;
ALTER TABLE rfc13.mail ADD COLUMN IF NOT EXISTS started bigint;
ALTER TABLE rfc13.mail ADD COLUMN IF NOT EXISTS sent bigint;
ALTER TABLE rfc13.mail ADD COLUMN IF NOT EXISTS error text;
ALTER TABLE rfc13.mail ADD COLUMN IF NOT EXISTS order_id text REFERENCES rfc13.orders(id);
CREATE INDEX IF NOT EXISTS mail_waiting ON rfc13.mail(priority,id) WHERE state='Queued';
CREATE INDEX IF NOT EXISTS mail_order ON rfc13.mail(order_id);
ALTER TABLE rfc13.orders ADD COLUMN IF NOT EXISTS resent bigint;
-- Only one active L8 and L6. A deactivated one no longer blocks a replacement.
DROP INDEX IF EXISTS rfc13.senior_idx;
CREATE UNIQUE INDEX senior_idx ON rfc13.members(level) WHERE level IN ('Admin','L8','L6') AND active=1;
COMMIT;

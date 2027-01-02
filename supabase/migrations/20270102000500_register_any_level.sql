-- Safe to run more than once.
BEGIN;
-- People can register at any level. An L8 request has no senior and waits for Admin.
ALTER TABLE rfc13.applications ADD COLUMN IF NOT EXISTS level text NOT NULL DEFAULT 'L1' CHECK(level IN ('L8','L6','L4','L2','L1'));
ALTER TABLE rfc13.applications ADD COLUMN IF NOT EXISTS address text;
-- When they accepted the volunteer terms on the registration form.
ALTER TABLE rfc13.applications ADD COLUMN IF NOT EXISTS accepted bigint;
ALTER TABLE rfc13.members ADD COLUMN IF NOT EXISTS address text;
-- Government ID photos, only while a request waits. Deleted once it is decided, and never in backups.
CREATE TABLE IF NOT EXISTS rfc13.id_proofs(application bigint PRIMARY KEY REFERENCES rfc13.applications(number) ON DELETE CASCADE,photo bytea NOT NULL);
ALTER TABLE rfc13.id_proofs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rfc13.id_proofs FROM PUBLIC;
COMMIT;

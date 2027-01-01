-- Safe to run more than once. 1 means the person must choose a new password before using the portal.
ALTER TABLE rfc13.users ADD COLUMN IF NOT EXISTS must_change integer NOT NULL DEFAULT 0;

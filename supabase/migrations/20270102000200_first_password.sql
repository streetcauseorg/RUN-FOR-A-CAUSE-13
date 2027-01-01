-- Safe to run more than once. Above 0 means the person must choose a new password before using the portal.
-- 1: the password was typed by Admin. 2: it is their mobile number, and they must sign in with their email.
ALTER TABLE rfc13.users ADD COLUMN IF NOT EXISTS must_change integer NOT NULL DEFAULT 0;

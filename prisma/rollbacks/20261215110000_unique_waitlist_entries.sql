-- Undoes 20261215110000_unique_waitlist_entries.
-- Data loss: none. The duplicate rows that migration deleted are NOT
-- restored; each was a second copy of a row that was kept.
DROP INDEX IF EXISTS "waitlist_entries_email_lower_province_role_key";

-- Undoes 20261215100000_lowercase_user_emails.
-- Data loss: none, but the lower-casing itself is NOT undone — the original
-- capitalisation of each address was not kept and cannot be restored.
-- Lower-case addresses keep working with every build since 20/11/2026.
DROP INDEX IF EXISTS "users_email_lower_key";

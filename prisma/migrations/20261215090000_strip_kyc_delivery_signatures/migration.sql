-- Identity-document rows saved before 19/11/2026 kept Cloudinary delivery
-- URLs with their signature segment (/s--XXXX--/), and an "authenticated"
-- asset opens for anyone holding such a URL, with no expiry. Since 19/11 the
-- app stores the URL without it (withoutDeliverySignature in
-- src/lib/media/cloudinary.ts, same pattern as below) and admins view a
-- document only through a fresh 5-minute link built from its public ID, so
-- removing the segment changes nothing the app reads.
UPDATE "user_roles"
SET
  "verificationIdUrl" = regexp_replace("verificationIdUrl", '/s--[A-Za-z0-9_-]+--/', '/'),
  "verificationIdBackUrl" = regexp_replace("verificationIdBackUrl", '/s--[A-Za-z0-9_-]+--/', '/'),
  "verificationSelfieUrl" = regexp_replace("verificationSelfieUrl", '/s--[A-Za-z0-9_-]+--/', '/'),
  "verificationBusinessDocUrl" = regexp_replace("verificationBusinessDocUrl", '/s--[A-Za-z0-9_-]+--/', '/')
WHERE "verificationIdUrl" ~ '/s--[A-Za-z0-9_-]+--/'
   OR "verificationIdBackUrl" ~ '/s--[A-Za-z0-9_-]+--/'
   OR "verificationSelfieUrl" ~ '/s--[A-Za-z0-9_-]+--/'
   OR "verificationBusinessDocUrl" ~ '/s--[A-Za-z0-9_-]+--/';

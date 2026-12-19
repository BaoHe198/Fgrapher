/**
 * How long a signed link to an identity document stays valid. Shared by the
 * server, which signs the link, and the admin page, which takes the
 * documents off the screen when the links run out, so an unattended admin
 * screen does not keep showing them.
 */
export const KYC_SIGNED_URL_TTL_SECONDS = 5 * 60;

import { getTranslations } from "next-intl/server";

import { serviceErrorKey } from "@/lib/errors/service-messages";

/**
 * The user-facing, translated text for an error thrown by one of the
 * services listed in lib/errors/service-messages.ts. A message with no key
 * gets the generic "could not do that" line rather than the English — the
 * unit test makes sure every literal those services throw has a key.
 */
export async function serviceErrorMessage(err: Error) {
  const t = await getTranslations("apiMessages.serviceErrors");
  const key = serviceErrorKey(err.message);
  return t(key ?? "unknown");
}

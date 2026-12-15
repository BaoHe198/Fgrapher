import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SimplePage } from "@/components/sections/simple-page";
import { sessionForPage } from "@/lib/auth-helpers";

import { ContactForm } from "./contact-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("publicPages.contact");
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: { canonical: "/contact" },
  };
}

export default async function ContactPage() {
  const [t, session] = await Promise.all([
    getTranslations("publicPages.contact"),
    sessionForPage(),
  ]);
  // A signed-in visitor doesn't retype who they are; they can still edit it.
  return (
    <SimplePage title={t("title")} subtitle={t("subtitle")}>
      <ContactForm
        defaultName={session?.user.name ?? ""}
        defaultEmail={session?.user.email ?? ""}
      />
    </SimplePage>
  );
}

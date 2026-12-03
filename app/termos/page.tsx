import type { Metadata } from "next";
import { TermsPage } from "@/components/terms-page";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Termos de uso",
  description: `As regras para usar o ${SITE_NAME}.`,
  alternates: { canonical: "/termos" },
};

export default function Page() {
  return <TermsPage />;
}

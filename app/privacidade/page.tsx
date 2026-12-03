import type { Metadata } from "next";
import { PrivacyPage } from "@/components/privacy-page";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacidade",
  description: `O que o ${SITE_NAME} guarda, por quanto tempo e por que nem nós conseguimos ler as suas mensagens.`,
  alternates: { canonical: "/privacidade" },
};

export default function Page() {
  return <PrivacyPage />;
}

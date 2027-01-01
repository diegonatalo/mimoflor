import type { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";
import { after, connection } from "next/server";
import { ReceivedGift } from "@/components/received/received-gift";
import { purgeExpiredSometimes } from "@/lib/data/cleanup";
import { getSealedGift } from "@/lib/data/queries";
import { previewMetadata } from "@/lib/page-metadata";

// Cada flor é lida do banco na hora: a página espera por ela.
export const instant = false;

type PageProps = { params: Promise<{ id: string }> };

// A prévia do link é sempre a mesma: nome e mensagem nunca aparecem fora da flor.
const DESCRIPTION = "Alguém pensou em você hoje. Abra para ver a flor nascer.";

/** A flor do link, ou a tela de flor não encontrada. */
const findGift = async ({ params }: PageProps) => {
  const { id } = await params;
  const found = await getSealedGift(id);
  if (!found) notFound();
  return { id, ...found };
};

export async function generateMetadata(props: PageProps, parent: ResolvingMetadata): Promise<Metadata> {
  await connection();
  // sem a flor, o título vem do not-found.tsx: o Next só o usa quando o notFound() sai daqui
  await findGift(props);
  return {
    title: "Chegou uma flor pra você",
    description: DESCRIPTION,
    robots: { index: false, follow: false },
    ...(await previewMetadata({ title: "Chegou uma flor pra você 🌸", description: DESCRIPTION }, parent)),
  };
}

export default async function ReceivedPage(props: PageProps) {
  // a consulta é sempre na hora do pedido (o driver lê o relógio)
  await connection();
  // Abrir uma flor é a ação mais comum: depois da resposta, apaga as vencidas, para o prazo da
  // política valer mesmo quando ninguém cria flores (lib/data/cleanup.ts).
  after(() => purgeExpiredSometimes());
  const { id, expiresAt, ...sealed } = await findGift(props);
  return <ReceivedGift id={id} sealed={sealed} expiresAt={expiresAt} />;
}

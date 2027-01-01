import type { Metadata } from "next";
import { NotFoundScreen } from "@/components/not-found-screen";
import { STORE_LIMITS } from "@/lib/sealed";

const TITLE = "Esta flor não está mais aqui";

export const metadata: Metadata = { title: TITLE };

export default function GiftNotFound() {
  return (
    <NotFoundScreen
      eyebrow="FLOR NÃO ENCONTRADA"
      title={TITLE}
      text={`Cada link vale por ${STORE_LIMITS.days} dias. Este pode ter vencido, ou o endereço chegou cortado.`}
    />
  );
}

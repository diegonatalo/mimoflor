import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/lib/db";
import { gifts } from "@/lib/db/schema";
import type { Sealed } from "@/lib/gift-crypto";
import { assertProductionSecrets } from "@/lib/env";
import { giftIdSchema } from "@/lib/schema";

// O limite de flores por IP (lib/data/actions.ts) guarda o IP como HMAC com esta chave. Este
// módulo é carregado no build (página do link), então é aqui que o deploy de produção para sem ela.
assertProductionSecrets(["RATE_LIMIT_SECRET"]);

/**
 * O presente cifrado de um link e até quando ele abre. `null` quando o código não existe ou o link
 * venceu. Com `cache`, a página e o título dela dividem uma consulta só por pedido.
 */
export const getSealedGift = cache(async (id: string): Promise<(Sealed & { expiresAt: Date }) | null> => {
  if (!giftIdSchema.safeParse(id).success) return null;
  const [row] = await db
    .select({ ciphertext: gifts.ciphertext, iv: gifts.iv, expiresAt: gifts.expiresAt })
    .from(gifts)
    .where(and(eq(gifts.id, id), gt(gifts.expiresAt, sql`now()`)))
    .limit(1);
  return row ?? null;
});

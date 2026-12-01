"use server";

import { createHmac, randomBytes } from "node:crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { clientIp, networkOf } from "@/lib/client-ip";
import { db } from "@/lib/db";
import { gifts, rateLimits } from "@/lib/db/schema";
import { hashDeleteToken, isDeleteToken } from "@/lib/delete-token";
import { isGiftId, newGiftId } from "@/lib/gift-id";
import { STORE_LIMITS, parseSealed } from "@/lib/sealed";

export type CreateGiftResult = { ok: true; id: string } | { ok: false; error: string };
export type DeleteGiftResult = { ok: true } | { ok: false; error: string };

/*
 * Ação pública (não há contas): qualquer um pode chamar, com qualquer coisa.
 * Ela só aceita um presente cifrado dentro dos limites e conta quantos cada IP
 * cria por hora. O IP vira um HMAC antes de chegar ao banco.
 */

// Em produção o build para sem RATE_LIMIT_SECRET (conferido em lib/data/queries.ts, que o build
// carrega). No computador e no CI, sem ele, cada servidor sorteia o seu.
const secret = process.env.RATE_LIMIT_SECRET || randomBytes(32).toString("hex");

/** Chave do site todo: não é HMAC de IP nenhum, então nunca colide com a de um IP. */
const ALL_KEY = "all";

/** Soma uma flor na contagem da chave, numa operação só, e devolve o total da hora. */
const hit = async (key: string): Promise<number> => {
  const expired = sql`${rateLimits.resetAt} < now()`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, hits: 1, resetAt: sql`now() + interval '1 hour'` })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        hits: sql`case when ${expired} then 1 else ${rateLimits.hits} + 1 end`,
        resetAt: sql`case when ${expired} then now() + interval '1 hour' else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ hits: rateLimits.hits });
  return row.hits;
};

/** HMAC da rede de quem chama. As exclusões contam numa chave à parte das criações. */
const networkKey = async (scope: "create" | "delete"): Promise<string> => {
  const network = networkOf(clientIp(await headers()) ?? "sem-ip");
  return createHmac("sha256", secret)
    .update(scope === "create" ? network : `delete:${network}`)
    .digest("base64url");
};

const underLimit = async (): Promise<boolean> => {
  if (process.env.GIFT_RATE_LIMIT === "off") return true;
  if ((await hit(await networkKey("create"))) > STORE_LIMITS.perHour) return false;
  return (await hit(ALL_KEY)) <= STORE_LIMITS.allPerHour;
};

const underDeleteLimit = async (): Promise<boolean> => {
  if (process.env.GIFT_RATE_LIMIT === "off") return true;
  return (await hit(await networkKey("delete"))) <= STORE_LIMITS.deletesPerHour;
};

export async function createGift(input: unknown): Promise<CreateGiftResult> {
  const sealed = parseSealed(input);
  const deleteToken = typeof input === "object" && input !== null ? (input as Record<string, unknown>).deleteToken : null;
  if (!sealed || !isDeleteToken(deleteToken)) return { ok: false, error: "A flor não chegou inteira. Tente de novo." };

  try {
    if (!(await underLimit())) {
      return { ok: false, error: "Muitas flores em pouco tempo. Espere um pouco e tente de novo." };
    }

    const id = newGiftId();
    await db.insert(gifts).values({
      id,
      ...sealed,
      deleteTokenHash: await hashDeleteToken(deleteToken),
      expiresAt: sql`now() + make_interval(days => ${STORE_LIMITS.days})`,
    });

    // faxina: links vencidos e contagens antigas saem do banco
    await db.delete(gifts).where(lt(gifts.expiresAt, sql`now()`));
    await db.delete(rateLimits).where(lt(rateLimits.resetAt, sql`now() - interval '1 day'`));

    return { ok: true, id };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Não deu para guardar a flor agora. Tente de novo em instantes." };
  }
}

/** Apaga a flor de vez, se o token for o que o navegador de quem enviou guardou. */
export async function deleteGift(id: unknown, token: unknown): Promise<DeleteGiftResult> {
  if (!isGiftId(id) || !isDeleteToken(token)) return { ok: false, error: "Este pedido para apagar não está completo." };

  try {
    if (!(await underDeleteLimit())) {
      return { ok: false, error: "Muitos pedidos em pouco tempo. Espere um pouco e tente de novo." };
    }
    const deleted = await db
      .delete(gifts)
      .where(and(eq(gifts.id, id), eq(gifts.deleteTokenHash, await hashDeleteToken(token))))
      .returning({ id: gifts.id });
    if (deleted.length === 0) return { ok: false, error: "Esta flor já foi apagada ou venceu." };
    return { ok: true };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Não deu para apagar a flor agora. Tente de novo em instantes." };
  }
}

"use server";

import { randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { after } from "next/server";
import { clientIp } from "@/lib/client-ip";
import { purgeExpired, purgeExpiredSometimes } from "@/lib/data/cleanup";
import { db } from "@/lib/db";
import { gifts, rateLimits } from "@/lib/db/schema";
import { hashDeleteToken } from "@/lib/delete-token";
import { giftIdFor } from "@/lib/gift-id";
import { ALL_KEY, type RateLimitScope, rateLimitKey, rateLimitsOn } from "@/lib/rate-limit";
import { createGiftInputSchema, deleteGiftInputSchema } from "@/lib/schema";
import { STORE_LIMITS } from "@/lib/sealed";

export type CreateGiftResult = { ok: true; id: string } | { ok: false; error: string };
/** `gone`: não há flor para apagar com este código e token (já foi apagada, venceu ou o token é outro). */
export type DeleteGiftResult = { ok: true } | { ok: false; error: string; gone?: true };

/*
 * Ação pública (não há contas): qualquer um pode chamar, com qualquer coisa.
 * Ela só aceita um presente cifrado dentro dos limites, conta quantos cada rede
 * cria por hora e por dia (e cada bloco por dia) e não deixa o banco passar de
 * STORE_LIMITS.stored flores vivas. O IP vira um HMAC antes de chegar ao banco.
 */

// Em produção o build para sem RATE_LIMIT_SECRET (conferido em lib/data/queries.ts, que o build
// carrega). No computador e no CI, sem ele, cada servidor sorteia o seu.
const secret = process.env.RATE_LIMIT_SECRET || randomBytes(32).toString("hex");

/** Soma uma flor na contagem da chave, numa operação só, e devolve o total da janela (em horas). */
const hit = async (key: string, hours: number): Promise<number> => {
  const expired = sql`${rateLimits.resetAt} < now()`;
  const window = sql`now() + make_interval(hours => ${hours})`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, hits: 1, resetAt: window })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        hits: sql`case when ${expired} then 1 else ${rateLimits.hits} + 1 end`,
        resetAt: sql`case when ${expired} then ${window} else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ hits: rateLimits.hits });
  return row.hits;
};

/** HMAC da rede (ou do bloco) de quem chama (lib/rate-limit.ts). */
const networkKey = async (scope: RateLimitScope): Promise<string> => rateLimitKey(secret, clientIp(await headers()), scope);

const TOO_MANY = "Muitas flores em pouco tempo. Espere um pouco e tente de novo.";
const TOO_MANY_TODAY = "Muitas flores saíram desta rede hoje. Tente de novo amanhã.";
const FULL = "O jardim está cheio agora e não cabe mais nenhuma flor. Tente de novo mais tarde.";

/**
 * Confere os limites de ritmo, do mais estreito ao mais largo, e para no primeiro estourado
 * (assim quem passou do limite da hora não gasta o do dia nem o do site). `null` quando cabe.
 */
const overLimit = async (): Promise<string | null> => {
  if (!rateLimitsOn()) return null;
  if ((await hit(await networkKey("create"), 1)) > STORE_LIMITS.perHour) return TOO_MANY;
  if ((await hit(await networkKey("create-day"), 24)) > STORE_LIMITS.perDay) return TOO_MANY_TODAY;
  if ((await hit(await networkKey("create-block-day"), 24)) > STORE_LIMITS.blockPerDay) return TOO_MANY_TODAY;
  if ((await hit(ALL_KEY, 1)) > STORE_LIMITS.allPerHour) return TOO_MANY;
  return null;
};

const underDeleteLimit = async (): Promise<boolean> => {
  if (!rateLimitsOn()) return true;
  return (await hit(await networkKey("delete"), 1)) <= STORE_LIMITS.deletesPerHour;
};

/** A flor com este código já é exatamente esta (mesmo token e mesmo texto cifrado) e ainda não venceu. */
const isStored = async (gift: { id: string; ciphertext: string; iv: string; deleteTokenHash: string }): Promise<boolean> => {
  const rows = await db
    .select({ id: gifts.id })
    .from(gifts)
    .where(
      and(
        eq(gifts.id, gift.id),
        eq(gifts.deleteTokenHash, gift.deleteTokenHash),
        eq(gifts.ciphertext, gift.ciphertext),
        eq(gifts.iv, gift.iv),
        gt(gifts.expiresAt, sql`now()`),
      ),
    );
  return rows.length > 0;
};

const NOT_STORED = "Não deu para guardar a flor agora. Tente de novo em instantes.";

/**
 * Guarda a flor e devolve o código do link. O código sai do token (lib/gift-id.ts), então o mesmo
 * pedido repetido, quando a primeira resposta se perdeu no caminho, devolve a flor que já está
 * guardada, sem criar outra nem gastar o limite de novo.
 */
export async function createGift(input: unknown): Promise<CreateGiftResult> {
  const parsed = createGiftInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "A flor não chegou inteira. Tente de novo." };
  const { deleteToken, ...sealed } = parsed.data;

  try {
    const gift = { id: await giftIdFor(deleteToken), ...sealed, deleteTokenHash: await hashDeleteToken(deleteToken) };
    if (await isStored(gift)) return { ok: true, id: gift.id };

    const refused = await overLimit();
    if (refused) return { ok: false, error: refused };

    // faxina: links vencidos e contagens antigas saem do banco
    await purgeExpired();

    const inserted = await db
      .insert(gifts)
      .values({ ...gift, expiresAt: sql`now() + make_interval(days => ${STORE_LIMITS.days})` })
      .onConflictDoNothing({ target: gifts.id })
      .returning({ id: gifts.id });
    // o código já existe: ou o mesmo pedido chegou duas vezes ao mesmo tempo, ou é de outra flor
    if (inserted.length === 0) return (await isStored(gift)) ? { ok: true, id: gift.id } : { ok: false, error: NOT_STORED };

    // Teto do volume: a flor entra primeiro e conta depois, já com as que outros pedidos
    // gravaram ao mesmo tempo. Se passou do teto, ela sai de novo. Duas flores simultâneas na
    // última vaga podem sair as duas, mas o banco nunca fica acima do teto.
    const [{ alive }] = await db
      .select({ alive: sql<number>`count(*)::int` })
      .from(gifts)
      .where(gt(gifts.expiresAt, sql`now()`));
    if (alive > STORE_LIMITS.stored) {
      await db.delete(gifts).where(eq(gifts.id, gift.id));
      return { ok: false, error: FULL };
    }

    return { ok: true, id: gift.id };
  } catch (error) {
    console.error(error);
    return { ok: false, error: NOT_STORED };
  }
}

/** Apaga a flor de vez, se o token for o que o navegador de quem enviou guardou. */
export async function deleteGift(id: unknown, token: unknown): Promise<DeleteGiftResult> {
  const parsed = deleteGiftInputSchema.safeParse({ id, token });
  if (!parsed.success) return { ok: false, error: "Este pedido para apagar não está completo." };
  // a faxina também roda aqui, depois da resposta (lib/data/cleanup.ts)
  after(() => purgeExpiredSometimes());

  try {
    if (!(await underDeleteLimit())) {
      return { ok: false, error: "Muitos pedidos em pouco tempo. Espere um pouco e tente de novo." };
    }
    const deleted = await db
      .delete(gifts)
      .where(and(eq(gifts.id, parsed.data.id), eq(gifts.deleteTokenHash, await hashDeleteToken(parsed.data.token))))
      .returning({ id: gifts.id });
    if (deleted.length === 0) return { ok: false, gone: true, error: "Esta flor já foi apagada ou venceu." };
    return { ok: true };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Não deu para apagar a flor agora. Tente de novo em instantes." };
  }
}

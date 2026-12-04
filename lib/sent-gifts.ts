import { isGiftId, sentGiftSchema, sentGiftsRecordSchema } from "@/lib/schema";
import { STORE_LIMITS } from "@/lib/sealed";

/*
 * As flores que este navegador enviou: só o código do link e o token de exclusão,
 * para quem enviou poder apagar a flor depois. Nada de nome, bilhete nem chave.
 */

export type SentGift = { token: string; expiresAt: number };
export type SentGifts = Record<string, SentGift>;

const DAY = 24 * 60 * 60 * 1000;

/** Lê o que está guardado, descartando o que não for válido ou já venceu. */
export const parseSentGifts = (raw: string | null, now: number): SentGifts => {
  if (!raw) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return {};
  }
  const record = sentGiftsRecordSchema.safeParse(value);
  if (!record.success) return {};
  const result: SentGifts = {};
  for (const [id, entry] of Object.entries(record.data)) {
    const gift = sentGiftSchema.safeParse(entry);
    if (!isGiftId(id) || !gift.success || gift.data.expiresAt <= now) continue;
    result[id] = gift.data;
  }
  return result;
};

/** Soma uma flor recém-criada, que vence junto com o link. */
export const addSentGift = (gifts: SentGifts, id: string, token: string, now: number): SentGifts => ({
  ...gifts,
  [id]: { token, expiresAt: now + STORE_LIMITS.days * DAY },
});

export const removeSentGift = (gifts: SentGifts, id: string): SentGifts => {
  const rest = { ...gifts };
  delete rest[id];
  return rest;
};

import { z } from "zod";
import { isBase64Url } from "@/lib/base64url";
import { DELETE_TOKEN_LENGTH } from "@/lib/delete-token";
import { FLOWER_COLORS, FLOWER_KINDS, hasColor } from "@/lib/flowers";
import { GIFT_LIMITS, GIFT_VERSION, type Gift } from "@/lib/gift";
import type { Sealed } from "@/lib/gift-crypto";
import { GIFT_ID_LENGTH } from "@/lib/gift-id";
import { IV_LENGTH, STORE_LIMITS } from "@/lib/sealed";

/*
 * Schemas zod do que vem de fora: o que o navegador manda às Server Actions, o
 * presente decifrado do link e o que está guardado no `localStorage`. Usados com
 * `safeParse`; as funções devolvem o valor conferido, ou null/false.
 */

const base64Url = z.string().refine(isBase64Url);

/** Código curto do link (`/app/f/<id>`). */
export const giftIdSchema = z
  .string()
  .length(GIFT_ID_LENGTH)
  .regex(/^[0-9A-Za-z]+$/);

/** Token de exclusão (32 bytes em Base64URL). */
export const deleteTokenSchema = base64Url.length(DELETE_TOKEN_LENGTH);

/** Presente cifrado que o navegador manda para guardar. */
export const sealedSchema = z.object({
  // o GCM soma 16 bytes de etiqueta ao texto: abaixo disso não há presente nenhum
  ciphertext: base64Url.min(23).max(STORE_LIMITS.ciphertext),
  iv: base64Url.length(IV_LENGTH),
});

/** O que `createGift` recebe: o presente cifrado e o token de exclusão. */
export const createGiftInputSchema = sealedSchema.extend({ deleteToken: deleteTokenSchema });

const text = (max: number) => z.string().trim().max(max);

/**
 * Presente vindo de fora (o JSON decifrado). Campos a mais são ignorados: os
 * primeiros links ainda levam a frase que existia antes.
 */
export const giftSchema = z
  .object({
    v: z.literal(GIFT_VERSION),
    flower: z.object({ kind: z.enum(FLOWER_KINDS), color: z.enum(FLOWER_COLORS) }),
    to: text(GIFT_LIMITS.to),
    note: text(GIFT_LIMITS.note),
  })
  .transform(
    ({ flower, to, note }): Gift => ({
      flower: { kind: flower.kind, color: hasColor(flower.kind) ? flower.color : "red" },
      to,
      note,
    }),
  );

/** Uma flor enviada por este navegador, como fica no `localStorage`. */
export const sentGiftSchema = z.object({ token: deleteTokenSchema, expiresAt: z.number() });

/** O objeto guardado no `localStorage`; cada entrada é conferida à parte (`parseSentGifts`). */
export const sentGiftsRecordSchema = z.record(z.string(), z.unknown());

export const isGiftId = (value: unknown): value is string => giftIdSchema.safeParse(value).success;

export const isDeleteToken = (value: unknown): value is string => deleteTokenSchema.safeParse(value).success;

/** Confere o que o navegador mandou para guardar. `null` quando não é um presente cifrado. */
export const parseSealed = (value: unknown): Sealed | null => {
  const parsed = sealedSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

/** Confere um presente vindo de fora (o JSON decifrado). `null` quando algo não bate. */
export const parseGift = (value: unknown): Gift | null => {
  const parsed = giftSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

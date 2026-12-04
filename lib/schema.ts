import { z } from "zod";
import { isBase64Url } from "@/lib/base64url";
import { isDeleteToken } from "@/lib/delete-token";
import { IV_LENGTH, type Sealed } from "@/lib/gift-crypto";
import { isGiftId } from "@/lib/gift-id";
import { STORE_LIMITS } from "@/lib/sealed";

/*
 * Schemas zod do que o servidor recebe: o que o navegador manda às Server Actions e
 * o código do link. Usados com `safeParse`. Só o servidor importa este arquivo; as
 * checagens que o navegador também usa (`isGiftId`, `isDeleteToken`) ficam manuais
 * nos arquivos delas, e os schemas as reaproveitam.
 */

const base64Url = z.string().refine(isBase64Url);

/** Código curto do link (`/app/f/<id>`). */
export const giftIdSchema = z.string().refine(isGiftId);

/** Token de exclusão (32 bytes em Base64URL). */
export const deleteTokenSchema = z.string().refine(isDeleteToken);

/** Presente cifrado que o navegador manda para guardar. */
export const sealedSchema = z.object({
  // o GCM soma 16 bytes de etiqueta ao texto: abaixo disso não há presente nenhum
  ciphertext: base64Url.min(23).max(STORE_LIMITS.ciphertext),
  iv: base64Url.length(IV_LENGTH),
});

/** O que `createGift` recebe: o presente cifrado e o token de exclusão. */
export const createGiftInputSchema = sealedSchema.extend({ deleteToken: deleteTokenSchema });

/** O que `deleteGift` recebe: o código do link e o token de exclusão. */
export const deleteGiftInputSchema = z.object({ id: giftIdSchema, token: deleteTokenSchema });

/** Confere o que o navegador mandou para guardar. `null` quando não é um presente cifrado. */
export const parseSealed = (value: unknown): Sealed | null => {
  const parsed = sealedSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

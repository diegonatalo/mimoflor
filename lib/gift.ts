import type { FlowerChoice } from "@/lib/flowers";

/** O presente: a flor, para quem é e o bilhete surpresa. Viaja cifrado. */
export type Gift = {
  flower: FlowerChoice;
  /** nome de quem recebe; vazio quando não foi preenchido */
  to: string;
  /** bilhete que aparece depois que a flor abre; vazio quando não há */
  note: string;
};

export const GIFT_VERSION = 1;

/** Tamanhos máximos, em caracteres. */
export const GIFT_LIMITS = { to: 40, note: 280 } as const;

/** O JSON que é cifrado. */
export const serializeGift = (gift: Gift): string => JSON.stringify({ v: GIFT_VERSION, ...gift });

/** Código curto e aleatório do link (`/app/f/<id>`): 10 caracteres, cerca de 59 bits. */

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const GIFT_ID_LENGTH = 10;

/**
 * O código da flor, tirado do token de exclusão (256 bits sorteados no navegador de quem envia):
 * o mesmo pedido repetido cai sempre no mesmo código. É um hash próprio, com prefixo, que não
 * mostra nada do token nem do hash guardado no banco (lib/delete-token.ts).
 */
export const giftIdFor = async (deleteToken: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`gift-id:${deleteToken}`));
  // divide o número de 256 bits por 62 a cada letra: o desvio entre as letras é desprezível
  let rest = new Uint8Array(digest).reduce((total, byte) => total * BigInt(256) + BigInt(byte), BigInt(0));
  let id = "";
  while (id.length < GIFT_ID_LENGTH) {
    id += ALPHABET[Number(rest % BigInt(62))];
    rest /= BigInt(62);
  }
  return id;
};

export const isGiftId = (value: unknown): value is string =>
  typeof value === "string" && value.length === GIFT_ID_LENGTH && /^[0-9A-Za-z]+$/.test(value);

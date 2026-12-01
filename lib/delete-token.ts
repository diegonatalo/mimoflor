import { isBase64Url, toBase64Url } from "@/lib/base64url";

/*
 * Token de exclusão: sem contas, é ele que prova que quem pede para apagar a flor
 * foi quem a criou. O navegador de quem envia sorteia o token e guarda consigo; o
 * servidor guarda só o SHA-256 dele, então nem um vazamento do banco permite apagar.
 */

/** Tamanho do token (32 bytes em Base64URL). */
export const DELETE_TOKEN_LENGTH = 43;

export const newDeleteToken = (): string => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

export const isDeleteToken = (value: unknown): value is string =>
  typeof value === "string" && value.length === DELETE_TOKEN_LENGTH && isBase64Url(value);

/** O que vai para o banco: SHA-256 do token, em Base64URL. */
export const hashDeleteToken = async (token: string): Promise<string> =>
  toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))));

import { createHmac } from "node:crypto";
import { blockOf, networkOf } from "@/lib/client-ip";

/**
 * O que cada chave conta: flores criadas por hora na rede (`create`), por dia na rede
 * (`create-day`) e por dia no bloco em volta dela (`create-block-day`), e pedidos para apagar
 * por hora na rede (`delete`).
 */
export type RateLimitScope = "create" | "create-day" | "create-block-day" | "delete";

/**
 * Os limites de ritmo ficam ligados, a não ser com GIFT_RATE_LIMIT=off, que o E2E usa porque
 * todos os testes saem do mesmo IP. Ela nunca vale em produção na Vercel: uma variável copiada
 * por engano não desliga os limites do site.
 */
export const rateLimitsOn = (env: Record<string, string | undefined> = process.env): boolean =>
  env.GIFT_RATE_LIMIT !== "off" || env.VERCEL_ENV === "production";

/** Chave do site todo: não é HMAC de IP nenhum, então nunca colide com a de um IP. */
export const ALL_KEY = "all";

/** O texto que vira HMAC: a rede (IPv4 inteiro ou /64) ou o bloco (/24 ou /48), com o escopo. */
const subject = (ip: string, scope: RateLimitScope): string => {
  switch (scope) {
    case "create":
      return networkOf(ip);
    case "create-day":
      return `day:${networkOf(ip)}`;
    case "create-block-day":
      return `block-day:${blockOf(ip)}`;
    case "delete":
      return `delete:${networkOf(ip)}`;
  }
};

/**
 * Chave da contagem de quem pediu: HMAC da rede ou do bloco, para o IP nunca chegar ao banco.
 * Cada escopo conta numa chave à parte.
 */
export const rateLimitKey = (secret: string, ip: string | null, scope: RateLimitScope): string =>
  createHmac("sha256", secret)
    .update(subject(ip ?? "sem-ip", scope))
    .digest("base64url");

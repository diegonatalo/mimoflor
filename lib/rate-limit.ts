import { createHmac } from "node:crypto";
import { networkOf } from "@/lib/client-ip";

/** O que cada chave conta: flores criadas ou pedidos para apagar. */
export type RateLimitScope = "create" | "delete";

/** Chave do site todo: não é HMAC de IP nenhum, então nunca colide com a de um IP. */
export const ALL_KEY = "all";

/**
 * Chave da contagem de quem pediu: HMAC da rede (IPv4 inteiro ou faixa /64 do IPv6), para o
 * IP nunca chegar ao banco. As exclusões contam numa chave à parte das criações.
 */
export const rateLimitKey = (secret: string, ip: string | null, scope: RateLimitScope): string => {
  const network = networkOf(ip ?? "sem-ip");
  return createHmac("sha256", secret)
    .update(scope === "create" ? network : `delete:${network}`)
    .digest("base64url");
};

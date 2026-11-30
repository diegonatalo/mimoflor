/** IP de quem fez o pedido, como a Vercel informa nos cabeçalhos. `null` quando não vem. */
export const clientIp = (headers: Pick<Headers, "get">): string | null => {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || null;
};

/**
 * A rede de quem pediu: o próprio endereço no IPv4 e a faixa /64 no IPv6, que costuma ser
 * de um aparelho só e troca de endereço à vontade (contar o endereço inteiro dava um limite
 * novo a cada um dos 2^64 endereços da faixa).
 */
export const networkOf = (ip: string): string => {
  const clean = ip.trim().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(clean);
  if (mapped) return mapped[1];
  if (!clean.includes(":")) return clean;
  const [head, tail] = clean.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${groups
    .slice(0, 4)
    .map((group) => (Number.parseInt(group, 16) || 0).toString(16))
    .join(":")}::/64`;
};

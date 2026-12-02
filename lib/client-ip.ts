/** IP de quem fez o pedido, como a Vercel informa nos cabeçalhos. `null` quando não vem. */
export const clientIp = (headers: Pick<Headers, "get">): string | null => {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || null;
};

/** O endereço limpo: IPv4 como texto ou os 8 grupos do IPv6 (sem colchetes, zona nem `::`). */
const parse = (ip: string): { v4: string } | { v6: string[] } => {
  const clean = ip.trim().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(clean);
  if (mapped) return { v4: mapped[1] };
  if (!clean.includes(":")) return { v4: clean };
  const [head, tail] = clean.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return { v6: groups.map((group) => (Number.parseInt(group, 16) || 0).toString(16)) };
};

const prefixOf = (groups: string[], count: number): string => `${groups.slice(0, count).join(":")}::/${count * 16}`;

/**
 * A rede de quem pediu: o próprio endereço no IPv4 e a faixa /64 no IPv6, que costuma ser
 * de um aparelho só e troca de endereço à vontade (contar o endereço inteiro dava um limite
 * novo a cada um dos 2^64 endereços da faixa).
 */
export const networkOf = (ip: string): string => {
  const parsed = parse(ip);
  return "v4" in parsed ? parsed.v4 : prefixOf(parsed.v6, 4);
};

/**
 * O bloco maior em volta da rede: /24 no IPv4 e /48 no IPv6, que é o que um provedor costuma
 * entregar a um cliente (uma faixa /48 tem 65 mil redes /64). Serve para que quem tem um bloco
 * inteiro não ganhe um limite novo a cada rede dele.
 */
export const blockOf = (ip: string): string => {
  const parsed = parse(ip);
  if ("v6" in parsed) return prefixOf(parsed.v6, 3);
  const octets = parsed.v4.split(".");
  return octets.length === 4 ? `${octets.slice(0, 3).join(".")}.0/24` : parsed.v4;
};

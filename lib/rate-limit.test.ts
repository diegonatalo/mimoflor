// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ALL_KEY, rateLimitKey, rateLimitsOn } from "@/lib/rate-limit";

describe("rateLimitKey", () => {
  it("é a mesma para o mesmo IP e não traz o IP", () => {
    const key = rateLimitKey("segredo", "203.0.113.7", "create");
    expect(key).toBe(rateLimitKey("segredo", "203.0.113.7", "create"));
    expect(key).not.toContain("203");
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("muda com o IP, com o segredo e com o que se conta", () => {
    const key = rateLimitKey("segredo", "203.0.113.7", "create");
    expect(rateLimitKey("segredo", "203.0.113.8", "create")).not.toBe(key);
    expect(rateLimitKey("outro", "203.0.113.7", "create")).not.toBe(key);
    expect(rateLimitKey("segredo", "203.0.113.7", "delete")).not.toBe(key);
    expect(rateLimitKey("segredo", "203.0.113.7", "create-day")).not.toBe(key);
    expect(rateLimitKey("segredo", "203.0.113.7", "create-block-day")).not.toBe(key);
  });

  it("a chave do dia por bloco junta o /24 do IPv4 e o /48 do IPv6", () => {
    expect(rateLimitKey("segredo", "203.0.113.7", "create-block-day")).toBe(
      rateLimitKey("segredo", "203.0.113.200", "create-block-day"),
    );
    expect(rateLimitKey("segredo", "203.0.113.7", "create-day")).not.toBe(
      rateLimitKey("segredo", "203.0.113.200", "create-day"),
    );
    expect(rateLimitKey("segredo", "2001:db8:1:2::1", "create-block-day")).toBe(
      rateLimitKey("segredo", "2001:db8:1:ffff::1", "create-block-day"),
    );
    expect(rateLimitKey("segredo", "2001:db8:1:2::1", "create-block-day")).not.toBe(
      rateLimitKey("segredo", "2001:db8:2:2::1", "create-block-day"),
    );
  });

  it("conta a faixa /64 do IPv6 como uma rede só", () => {
    expect(rateLimitKey("segredo", "2001:db8:1:2::1", "create")).toBe(
      rateLimitKey("segredo", "2001:db8:1:2:ffff:0:0:9", "create"),
    );
    expect(rateLimitKey("segredo", "2001:db8:1:3::1", "create")).not.toBe(
      rateLimitKey("segredo", "2001:db8:1:2::1", "create"),
    );
  });

  it("sem IP, todos dividem a mesma chave, que não é a do site todo", () => {
    expect(rateLimitKey("segredo", null, "create")).toBe(rateLimitKey("segredo", null, "create"));
    expect(rateLimitKey("segredo", null, "create")).not.toBe(ALL_KEY);
  });
});

describe("rateLimitsOn", () => {
  it("fica ligado sem a variável e desliga com GIFT_RATE_LIMIT=off (o E2E)", () => {
    expect(rateLimitsOn({})).toBe(true);
    expect(rateLimitsOn({ GIFT_RATE_LIMIT: "" })).toBe(true);
    expect(rateLimitsOn({ GIFT_RATE_LIMIT: "off" })).toBe(false);
    expect(rateLimitsOn({ GIFT_RATE_LIMIT: "off", VERCEL_ENV: "preview" })).toBe(false);
  });

  it("em produção na Vercel, GIFT_RATE_LIMIT=off não desliga nada", () => {
    expect(rateLimitsOn({ GIFT_RATE_LIMIT: "off", VERCEL_ENV: "production" })).toBe(true);
  });
});

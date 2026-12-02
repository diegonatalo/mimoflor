import { describe, expect, it } from "vitest";
import { blockOf, clientIp, networkOf } from "@/lib/client-ip";

describe("clientIp", () => {
  it("usa o primeiro IP do x-forwarded-for", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
  });

  it("cai no x-real-ip", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
  });

  it("sem cabeçalho, null", () => {
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe("networkOf", () => {
  it("mantém o IPv4 e agrupa o IPv6 pela faixa /64", () => {
    expect(networkOf("203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("2804:14c:5b80:8a10:1c2d:3e4f:5a6b:7c8d")).toBe("2804:14c:5b80:8a10::/64");
    expect(networkOf("2804:14c:5b80:8a10::1")).toBe("2804:14c:5b80:8a10::/64");
    expect(networkOf("2804:14c::1")).toBe("2804:14c:0:0::/64");
    expect(networkOf("[2804:14C:5B80:8A10::abcd]")).toBe("2804:14c:5b80:8a10::/64");
    expect(networkOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("endereços da mesma faixa caem na mesma rede", () => {
    expect(networkOf("2804:14c:5b80:8a10::1")).toBe(networkOf("2804:14c:5b80:8a10:ffff::9"));
    expect(networkOf("2804:14c:5b80:8a10::1")).not.toBe(networkOf("2804:14c:5b80:8a11::1"));
  });
});

describe("blockOf", () => {
  it("agrupa o IPv4 pelo /24 e o IPv6 pelo /48", () => {
    expect(blockOf("203.0.113.7")).toBe("203.0.113.0/24");
    expect(blockOf("::ffff:203.0.113.7")).toBe("203.0.113.0/24");
    expect(blockOf("2804:14c:5b80:8a10:1c2d:3e4f:5a6b:7c8d")).toBe("2804:14c:5b80::/48");
    expect(blockOf("2804:14c::1")).toBe("2804:14c:0::/48");
    expect(blockOf("[2804:14C:5B80:8A10::abcd]")).toBe("2804:14c:5b80::/48");
  });

  it("faixas /64 diferentes do mesmo /48 caem no mesmo bloco", () => {
    expect(blockOf("2804:14c:5b80:1::1")).toBe(blockOf("2804:14c:5b80:ffff::9"));
    expect(blockOf("2804:14c:5b80::1")).not.toBe(blockOf("2804:14c:5b81::1"));
    expect(blockOf("203.0.113.1")).toBe(blockOf("203.0.113.254"));
    expect(blockOf("203.0.113.1")).not.toBe(blockOf("203.0.114.1"));
  });

  it("o que não é IP fica como veio", () => {
    expect(blockOf("sem-ip")).toBe("sem-ip");
  });
});

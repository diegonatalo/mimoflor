import { describe, expect, it } from "vitest";
import { newDeleteToken } from "@/lib/delete-token";
import { addSentGift, parseSentGifts, removeSentGift } from "@/lib/sent-gifts";

const NOW = Date.UTC(2026, 10, 30);
const DAY = 24 * 60 * 60 * 1000;

describe("sent gifts", () => {
  it("guarda e lê de volta, com o vencimento do link", () => {
    const token = newDeleteToken();
    const gifts = addSentGift({}, "abcDEF1234", token, NOW);
    expect(gifts.abcDEF1234).toEqual({ token, expiresAt: NOW + 90 * DAY });
    expect(parseSentGifts(JSON.stringify(gifts), NOW)).toEqual(gifts);
  });

  it("descarta flores vencidas", () => {
    const gifts = addSentGift({}, "abcDEF1234", newDeleteToken(), NOW);
    expect(parseSentGifts(JSON.stringify(gifts), NOW + 91 * DAY)).toEqual({});
  });

  it("descarta o que não é válido sem perder o resto", () => {
    const token = newDeleteToken();
    const raw = JSON.stringify({
      abcDEF1234: { token, expiresAt: NOW + DAY },
      "não é código": { token, expiresAt: NOW + DAY },
      zzzZZZ9999: { token: "curto", expiresAt: NOW + DAY },
      yyyYYY8888: { token, expiresAt: "amanhã" },
      xxxXXX7777: null,
    });
    expect(Object.keys(parseSentGifts(raw, NOW))).toEqual(["abcDEF1234"]);
  });

  it("aceita armazenamento vazio ou corrompido", () => {
    expect(parseSentGifts(null, NOW)).toEqual({});
    expect(parseSentGifts("{quebrado", NOW)).toEqual({});
    expect(parseSentGifts("[]", NOW)).toEqual({});
    expect(parseSentGifts("42", NOW)).toEqual({});
  });

  it("remove uma flor sem mexer nas outras", () => {
    const a = newDeleteToken();
    const gifts = addSentGift(addSentGift({}, "abcDEF1234", a, NOW), "zzzZZZ9999", newDeleteToken(), NOW);
    const rest = removeSentGift(gifts, "zzzZZZ9999");
    expect(Object.keys(rest)).toEqual(["abcDEF1234"]);
    expect(gifts.zzzZZZ9999).toBeDefined();
  });
});

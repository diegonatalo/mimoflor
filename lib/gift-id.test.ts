import { describe, expect, it } from "vitest";
import { newDeleteToken } from "@/lib/delete-token";
import { GIFT_ID_LENGTH, giftIdFor, isGiftId } from "@/lib/gift-id";

describe("giftIdFor", () => {
  it("gera códigos curtos, só com letras e números", async () => {
    const id = await giftIdFor(newDeleteToken());
    expect(id).toHaveLength(GIFT_ID_LENGTH);
    expect(isGiftId(id)).toBe(true);
  });

  it("o mesmo token dá sempre o mesmo código", async () => {
    const token = newDeleteToken();
    expect(await giftIdFor(token)).toBe(await giftIdFor(token));
  });

  it("não repete entre tokens", async () => {
    const ids = new Set(await Promise.all(Array.from({ length: 500 }, () => giftIdFor(newDeleteToken()))));
    expect(ids.size).toBe(500);
  });
});

describe("isGiftId", () => {
  it.each(["", "abc", "abcdefghij1", "abcde-ghij", "abcdé fghi", 42, null])("recusa %s", (value) => {
    expect(isGiftId(value)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { DELETE_TOKEN_LENGTH, hashDeleteToken, newDeleteToken } from "@/lib/delete-token";
import { isDeleteToken } from "@/lib/schema";

describe("newDeleteToken", () => {
  it("sorteia um token novo a cada vez, no formato aceito", () => {
    const a = newDeleteToken();
    const b = newDeleteToken();
    expect(a).toHaveLength(DELETE_TOKEN_LENGTH);
    expect(isDeleteToken(a)).toBe(true);
    expect(a).not.toBe(b);
  });
});

describe("isDeleteToken", () => {
  it("recusa o que não é um token", () => {
    expect(isDeleteToken(undefined)).toBe(false);
    expect(isDeleteToken(123)).toBe(false);
    expect(isDeleteToken("curto")).toBe(false);
    expect(isDeleteToken("a".repeat(DELETE_TOKEN_LENGTH + 1))).toBe(false);
    expect(isDeleteToken(`${"a".repeat(DELETE_TOKEN_LENGTH - 1)}=`)).toBe(false);
  });
});

describe("hashDeleteToken", () => {
  it("é o SHA-256 do token, igual para o mesmo token e diferente do token", async () => {
    const token = newDeleteToken();
    const hash = await hashDeleteToken(token);
    expect(hash).toBe(await hashDeleteToken(token));
    expect(hash).not.toBe(token);
    expect(hash).toHaveLength(43);
    expect(hash).not.toBe(await hashDeleteToken(newDeleteToken()));
  });

  it("bate com um valor conhecido", async () => {
    // SHA-256("abc") em Base64URL
    expect(await hashDeleteToken("abc")).toBe("ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0");
  });
});

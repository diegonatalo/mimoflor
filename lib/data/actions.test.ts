// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createGift, deleteGift } from "@/lib/data/actions";
import * as schema from "@/lib/db/schema";
import { newDeleteToken } from "@/lib/delete-token";
import { assertDevDatabase } from "@/lib/dev-database";
import { newGiftId } from "@/lib/gift-id";
import { STORE_LIMITS } from "@/lib/sealed";

/*
 * As ações contra um Postgres de verdade (o service do CI), com o limite de flores ligado:
 * o E2E roda com GIFT_RATE_LIMIT=off, porque todos os testes saem do mesmo IP. Tudo num
 * schema próprio, dentro de uma transação desfeita no fim: nada fica no banco. O `SET LOCAL`
 * vale só para a transação. Dentro dela o `now()` não anda, então a janela "vence" quando o
 * teste põe o `reset_at` no passado. Sem DATABASE_URL, é pulado.
 */

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
const testSchema = `actions_test_${Date.now().toString(36)}`;

const shared = vi.hoisted(() => ({ db: null as unknown as object, ip: "203.0.113.1" }));

// `db` aponta para a conexão do teste, aberta só no beforeAll
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_, key) => Reflect.get(shared.db, key) }),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": shared.ip }),
}));

const migrations = () =>
  readdirSync(path.join(process.cwd(), "drizzle"))
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .flatMap((file) =>
      readFileSync(path.join(process.cwd(), "drizzle", file), "utf8")
        .replaceAll('"public".', `"${testSchema}".`)
        .split("--> statement-breakpoint")
        .map((s) => s.trim())
        .filter(Boolean),
    );

/** Um presente que passa pelo `parseSealed` (o servidor nunca decifra nada). */
const sealed = () => ({ iv: "a".repeat(16), ciphertext: "b".repeat(40), deleteToken: newDeleteToken() });

const TOO_MANY = "Muitas flores em pouco tempo. Espere um pouco e tente de novo.";

describe.skipIf(!url)("ações das flores (limite ligado)", () => {
  const client = new Client({ connectionString: url });
  let ipCount = 0;

  const rows = async (query: string) => (await client.query(query)).rows;

  beforeAll(async () => {
    assertDevDatabase(process.env);
    await client.connect();
    await client.query("BEGIN");
    await client.query(`CREATE SCHEMA "${testSchema}"`);
    await client.query(`SET LOCAL search_path TO "${testSchema}"`);
    for (const sql of migrations()) await client.query(sql);
    shared.db = drizzle(client, { schema });
  });

  afterAll(async () => {
    await client.query("ROLLBACK");
    await client.end();
  });

  // cada teste fala de um IP novo
  beforeEach(() => {
    vi.stubEnv("GIFT_RATE_LIMIT", "");
    ipCount += 1;
    shared.ip = `198.51.100.${ipCount}`;
  });

  it(`aceita ${STORE_LIMITS.perHour} flores do mesmo IP por hora e recusa a seguinte`, async () => {
    for (let i = 0; i < STORE_LIMITS.perHour; i++) expect(await createGift(sealed())).toMatchObject({ ok: true });
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY });

    // outro IP tem a sua própria conta
    shared.ip = "192.0.2.200";
    expect(await createGift(sealed())).toMatchObject({ ok: true });
  });

  it("conta a faixa /64 do IPv6 junto, e outra faixa à parte", async () => {
    for (let i = 0; i < STORE_LIMITS.perHour; i++) {
      shared.ip = `2001:db8:aa:1::${(i + 1).toString(16)}`;
      expect(await createGift(sealed())).toMatchObject({ ok: true });
    }
    shared.ip = "2001:db8:aa:1:ffff::1";
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY });
    shared.ip = "2001:db8:aa:2::1";
    expect(await createGift(sealed())).toMatchObject({ ok: true });
  });

  it("depois que a hora vence, a conta recomeça do 1", async () => {
    for (let i = 0; i < STORE_LIMITS.perHour; i++) await createGift(sealed());
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY });

    await client.query(`UPDATE rate_limits SET reset_at = now() - interval '1 second'`);
    expect(await createGift(sealed())).toMatchObject({ ok: true });
    // a chave do IP e a do site todo recomeçaram, com uma janela nova de uma hora
    expect(await rows(`SELECT hits, reset_at = now() + interval '1 hour' AS fresh FROM rate_limits WHERE reset_at > now()`)).toEqual([
      { hits: 1, fresh: true },
      { hits: 1, fresh: true },
    ]);
  });

  it("o teto do site todo recusa até quem ainda não criou nenhuma", async () => {
    await client.query(`UPDATE rate_limits SET hits = ${STORE_LIMITS.allPerHour} WHERE key = 'all'`);
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY });
    await client.query(`UPDATE rate_limits SET hits = 0 WHERE key = 'all'`);
    expect(await createGift(sealed())).toMatchObject({ ok: true });
  });

  it("com GIFT_RATE_LIMIT=off, não conta nada", async () => {
    vi.stubEnv("GIFT_RATE_LIMIT", "off");
    const [{ total: before }] = await rows(`SELECT sum(hits)::int AS total FROM rate_limits`);
    expect(await createGift(sealed())).toMatchObject({ ok: true });
    const [{ total: after }] = await rows(`SELECT sum(hits)::int AS total FROM rate_limits`);
    expect(after).toBe(before);
  });

  it("a faxina tira links vencidos e contagens com mais de um dia", async () => {
    await client.query(
      `INSERT INTO gifts (id, ciphertext, iv, expires_at) VALUES ('vencida', 'x', 'y', now() - interval '1 minute')`,
    );
    await client.query(`INSERT INTO rate_limits (key, hits, reset_at) VALUES ('velha', 3, now() - interval '2 days')`);
    const result = await createGift(sealed());
    expect(result).toMatchObject({ ok: true });

    expect(await rows(`SELECT id FROM gifts WHERE id = 'vencida'`)).toEqual([]);
    expect(await rows(`SELECT key FROM rate_limits WHERE key = 'velha'`)).toEqual([]);
    // a flor nova fica, com o hash do token e 90 dias de prazo
    const [gift] = await rows(
      `SELECT delete_token_hash IS NOT NULL AS has_hash, expires_at = now() + interval '${STORE_LIMITS.days} days' AS expires
       FROM gifts WHERE id = '${(result as { id: string }).id}'`,
    );
    expect(gift).toEqual({ has_hash: true, expires: true });
  });

  it("apaga a flor só com o token certo", async () => {
    const input = sealed();
    const created = await createGift(input);
    if (!created.ok) throw new Error(created.error);

    expect(await deleteGift(created.id, newDeleteToken())).toEqual({ ok: false, error: "Esta flor já foi apagada ou venceu." });
    expect(await deleteGift(created.id, input.deleteToken)).toEqual({ ok: true });
    expect(await rows(`SELECT id FROM gifts WHERE id = '${created.id}'`)).toEqual([]);
  });

  it(`aceita ${STORE_LIMITS.deletesPerHour} pedidos para apagar por hora, numa conta à parte das criações`, async () => {
    const id = newGiftId();
    for (let i = 0; i < STORE_LIMITS.deletesPerHour; i++) {
      expect(await deleteGift(id, newDeleteToken())).toMatchObject({ ok: false, error: "Esta flor já foi apagada ou venceu." });
    }
    expect(await deleteGift(id, newDeleteToken())).toEqual({
      ok: false,
      error: "Muitos pedidos em pouco tempo. Espere um pouco e tente de novo.",
    });
    // as exclusões não gastaram o limite de criar
    expect(await createGift(sealed())).toMatchObject({ ok: true });
  });
});

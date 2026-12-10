// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CLEANUP_EVERY_MS, purgeExpired, purgeExpiredSometimes, resetCleanupClock } from "@/lib/data/cleanup";
import * as schema from "@/lib/db/schema";
import { assertDevDatabase } from "@/lib/dev-database";

/*
 * A faxina contra um Postgres de verdade (o service do CI), num schema próprio, dentro de uma
 * transação desfeita no fim: nada fica no banco. Sem DATABASE_URL, é pulado.
 */

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
const testSchema = `cleanup_test_${Date.now().toString(36)}`;
const shared = vi.hoisted(() => ({ db: null as unknown as object }));

vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_, key) => Reflect.get(shared.db, key) }),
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

describe.skipIf(!url)("faxina do banco", () => {
  const client = new Client({ connectionString: url });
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

  beforeEach(async () => {
    resetCleanupClock();
    await client.query("DELETE FROM gifts");
    await client.query("DELETE FROM rate_limits");
    await client.query(`
      INSERT INTO gifts (id, ciphertext, iv, expires_at) VALUES
        ('vencida', 'x', 'y', now() - interval '1 minute'),
        ('viva', 'x', 'y', now() + interval '1 day')`);
    await client.query(`
      INSERT INTO rate_limits (key, hits, reset_at) VALUES
        ('velha', 3, now() - interval '2 days'),
        ('de-ontem', 3, now() - interval '1 hour'),
        ('aberta', 1, now() + interval '1 hour')`);
  });

  const left = async () => ({
    gifts: (await rows("SELECT id FROM gifts ORDER BY id")).map((r) => r.id),
    counts: (await rows("SELECT key FROM rate_limits ORDER BY key")).map((r) => r.key),
  });

  it("apaga as flores vencidas e as contagens vencidas há mais de um dia", async () => {
    await purgeExpired();
    expect(await left()).toEqual({ gifts: ["viva"], counts: ["aberta", "de-ontem"] });
  });

  it("a faxina oportunista roda uma vez a cada intervalo", async () => {
    expect(await purgeExpiredSometimes(1_000_000)).toBe(true);
    expect(await left()).toEqual({ gifts: ["viva"], counts: ["aberta", "de-ontem"] });

    await client.query(`INSERT INTO gifts (id, ciphertext, iv, expires_at) VALUES ('outra', 'x', 'y', now() - interval '1 minute')`);
    expect(await purgeExpiredSometimes(1_000_000 + CLEANUP_EVERY_MS - 1)).toBe(false);
    expect((await left()).gifts).toContain("outra");

    expect(await purgeExpiredSometimes(1_000_000 + CLEANUP_EVERY_MS)).toBe(true);
    expect((await left()).gifts).toEqual(["viva"]);
  });
});

describe("purgeExpiredSometimes com o banco fora do ar", () => {
  const original = shared.db;
  beforeEach(() => {
    resetCleanupClock();
    shared.db = {
      delete: () => ({
        where: async () => {
          throw new Error("sem conexão");
        },
      }),
    };
  });
  afterEach(() => {
    shared.db = original;
    vi.restoreAllMocks();
  });

  it("só registra o erro, sem derrubar a página que a chamou", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(purgeExpiredSometimes(5)).resolves.toBe(true);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: "sem conexão" }));
  });
});

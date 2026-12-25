// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createGift, deleteGift } from "@/lib/data/actions";
import { resetCleanupClock } from "@/lib/data/cleanup";
import * as schema from "@/lib/db/schema";
import { newDeleteToken } from "@/lib/delete-token";
import { assertDevDatabase } from "@/lib/dev-database";
import { giftIdFor } from "@/lib/gift-id";
import { type RateLimitScope, rateLimitKey } from "@/lib/rate-limit";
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

// segredo fixo, para o teste saber qual é a chave de cada contagem (lido no import das ações)
const SECRET = vi.hoisted(() => (process.env.RATE_LIMIT_SECRET = "segredo-do-teste"));
const shared = vi.hoisted(() => ({
  db: null as unknown as object,
  ip: "203.0.113.1",
  after: [] as (() => Promise<unknown>)[],
}));

// `db` aponta para a conexão do teste, aberta só no beforeAll
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_, key) => Reflect.get(shared.db, key) }),
}));
// o que a ação deixa para depois da resposta (`after`) fica guardado para o teste rodar
vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => shared.after.push(task) }));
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
const TOO_MANY_TODAY = "Muitas flores saíram desta rede hoje. Tente de novo amanhã.";
const FULL = "O jardim está cheio agora e não cabe mais nenhuma flor. Tente de novo mais tarde.";

const keyOf = (scope: RateLimitScope, ip = shared.ip) => rateLimitKey(SECRET, ip, scope);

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

  /** Põe a contagem da chave num valor, como se as flores já tivessem saído. */
  const setHits = (key: string, hits: number) => client.query(`UPDATE rate_limits SET hits = $1 WHERE key = $2`, [hits, key]);

  // cada teste fala de um IP novo, num bloco /24 só dele
  beforeEach(() => {
    vi.stubEnv("GIFT_RATE_LIMIT", "");
    ipCount += 1;
    shared.ip = `198.51.${100 + ipCount}.1`;
  });

  it(`aceita ${STORE_LIMITS.perHour} flores do mesmo IP por hora e recusa a seguinte`, async () => {
    for (let i = 0; i < STORE_LIMITS.perHour; i++) expect(await createGift(sealed())).toMatchObject({ ok: true });
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY });

    // a recusa da hora não gastou o limite do dia
    expect(await rows(`SELECT hits FROM rate_limits WHERE key = '${keyOf("create-day")}'`)).toEqual([
      { hits: STORE_LIMITS.perHour },
    ]);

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
    // as chaves da hora (IP e site todo) e as do dia (IP e bloco) recomeçaram, cada uma com a sua janela
    expect(
      await rows(
        `SELECT hits, extract(epoch FROM reset_at - now())::int AS seconds FROM rate_limits WHERE reset_at > now() ORDER BY seconds`,
      ),
    ).toEqual([
      { hits: 1, seconds: 3600 },
      { hits: 1, seconds: 3600 },
      { hits: 1, seconds: 86400 },
      { hits: 1, seconds: 86400 },
    ]);
  });

  it("o teto do site todo recusa até quem ainda não criou nenhuma", async () => {
    await client.query(`UPDATE rate_limits SET hits = ${STORE_LIMITS.allPerHour} WHERE key = 'all'`);
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY });
    await client.query(`UPDATE rate_limits SET hits = 0 WHERE key = 'all'`);
    expect(await createGift(sealed())).toMatchObject({ ok: true });
  });

  it(`aceita ${STORE_LIMITS.perDay} flores da mesma rede por dia e recusa a seguinte, mesmo com a hora livre`, async () => {
    expect(await createGift(sealed())).toMatchObject({ ok: true });
    await setHits(keyOf("create-day"), STORE_LIMITS.perDay);
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY_TODAY });

    // a faixa /64 do IPv6 conta junto no dia
    shared.ip = "2001:db8:cc:1::1";
    expect(await createGift(sealed())).toMatchObject({ ok: true });
    await setHits(keyOf("create-day"), STORE_LIMITS.perDay);
    shared.ip = "2001:db8:cc:1:ffff::9";
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY_TODAY });
    // outra /64 do mesmo bloco ainda cria
    shared.ip = "2001:db8:cc:2::1";
    expect(await createGift(sealed())).toMatchObject({ ok: true });
  });

  it(`aceita ${STORE_LIMITS.blockPerDay} flores por dia de um bloco /48 do IPv6, somando todas as faixas /64 dele`, async () => {
    shared.ip = "2001:db8:dd:1::1";
    expect(await createGift(sealed())).toMatchObject({ ok: true });
    await setHits(keyOf("create-block-day"), STORE_LIMITS.blockPerDay);

    // uma /64 nova, que ainda não criou nada, cai no mesmo bloco cheio
    shared.ip = "2001:db8:dd:ffff::1";
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY_TODAY });
    // outro bloco segue livre
    shared.ip = "2001:db8:de:1::1";
    expect(await createGift(sealed())).toMatchObject({ ok: true });
  });

  it(`aceita ${STORE_LIMITS.blockPerDay} flores por dia de um bloco /24 do IPv4`, async () => {
    shared.ip = "203.0.113.10";
    expect(await createGift(sealed())).toMatchObject({ ok: true });
    await setHits(keyOf("create-block-day"), STORE_LIMITS.blockPerDay);
    shared.ip = "203.0.113.250";
    expect(await createGift(sealed())).toEqual({ ok: false, error: TOO_MANY_TODAY });
  });

  it(`guarda no máximo ${STORE_LIMITS.stored} flores vivas e recusa a seguinte, mesmo sem limite de ritmo`, async () => {
    const alive = async () => (await rows(`SELECT count(*)::int AS n FROM gifts WHERE expires_at > now()`))[0].n as number;
    // enche o banco até faltar uma vaga, mais uma flor vencida que não conta
    await client.query(
      `INSERT INTO gifts (id, ciphertext, iv, expires_at)
       SELECT 'cheia' || g, 'x', 'y', now() + interval '1 day' FROM generate_series(1, $1::int) g`,
      [STORE_LIMITS.stored - 1 - (await alive())],
    );
    await client.query(`INSERT INTO gifts (id, ciphertext, iv, expires_at) VALUES ('vencida2', 'x', 'y', now())`);

    expect(await createGift(sealed())).toMatchObject({ ok: true });
    expect(await alive()).toBe(STORE_LIMITS.stored);

    vi.stubEnv("GIFT_RATE_LIMIT", "off");
    expect(await createGift(sealed())).toEqual({ ok: false, error: FULL });
    // a flor recusada não ficou no banco
    expect(await alive()).toBe(STORE_LIMITS.stored);

    // quando uma vence ou é apagada, abre a vaga
    await client.query(`DELETE FROM gifts WHERE id = 'cheia1'`);
    expect(await createGift(sealed())).toMatchObject({ ok: true });
    await client.query(`DELETE FROM gifts WHERE id LIKE 'cheia%'`);
  });

  it("com GIFT_RATE_LIMIT=off, não conta nada", async () => {
    vi.stubEnv("GIFT_RATE_LIMIT", "off");
    const [{ total: before }] = await rows(`SELECT sum(hits)::int AS total FROM rate_limits`);
    expect(await createGift(sealed())).toMatchObject({ ok: true });
    const [{ total: after }] = await rows(`SELECT sum(hits)::int AS total FROM rate_limits`);
    expect(after).toBe(before);
  });

  it("em produção na Vercel, GIFT_RATE_LIMIT=off é ignorado e a flor conta", async () => {
    vi.stubEnv("GIFT_RATE_LIMIT", "off");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(await createGift(sealed())).toMatchObject({ ok: true });
    expect(await rows(`SELECT hits FROM rate_limits WHERE key = '${keyOf("create")}'`)).toEqual([{ hits: 1 }]);
    vi.stubEnv("VERCEL_ENV", "");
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

  it("apagar uma flor também faz a faxina, depois da resposta", async () => {
    resetCleanupClock();
    shared.after = [];
    await client.query(
      `INSERT INTO gifts (id, ciphertext, iv, expires_at) VALUES ('vencida-2', 'x', 'y', now() - interval '1 minute')`,
    );
    const input = sealed();
    const created = await createGift(input);
    if (!created.ok) throw new Error(created.error);
    await client.query(
      `INSERT INTO gifts (id, ciphertext, iv, expires_at) VALUES ('vencida-3', 'x', 'y', now() - interval '1 minute')`,
    );

    expect(await deleteGift(created.id, input.deleteToken)).toEqual({ ok: true });
    expect(await rows(`SELECT id FROM gifts WHERE id = 'vencida-3'`)).toEqual([{ id: "vencida-3" }]);
    expect(shared.after).toHaveLength(1);
    await shared.after[0]();
    expect(await rows(`SELECT id FROM gifts WHERE id = 'vencida-3'`)).toEqual([]);
  });

  it("o mesmo pedido repetido devolve o mesmo código, deixa uma linha e não gasta o limite de novo", async () => {
    const input = sealed();
    const created = await createGift(input);
    if (!created.ok) throw new Error(created.error);
    // mesmo com o limite da hora cheio: a flor já está guardada
    await setHits(keyOf("create"), STORE_LIMITS.perHour);

    expect(await createGift(input)).toEqual(created);
    expect(await rows(`SELECT count(*)::int AS n FROM gifts WHERE id = '${created.id}'`)).toEqual([{ n: 1 }]);
    expect(await rows(`SELECT hits FROM rate_limits WHERE key = '${keyOf("create")}'`)).toEqual([{ hits: STORE_LIMITS.perHour }]);
  });

  it("o mesmo token com outro texto não devolve nem troca a flor guardada", async () => {
    const input = sealed();
    const created = await createGift(input);
    if (!created.ok) throw new Error(created.error);

    expect(await createGift({ ...input, ciphertext: "c".repeat(40) })).toMatchObject({ ok: false });
    expect(await rows(`SELECT ciphertext FROM gifts WHERE id = '${created.id}'`)).toEqual([{ ciphertext: input.ciphertext }]);
  });

  it("apaga a flor só com o token certo", async () => {
    const input = sealed();
    const created = await createGift(input);
    if (!created.ok) throw new Error(created.error);

    expect(await deleteGift(created.id, newDeleteToken())).toEqual({
      ok: false,
      gone: true,
      error: "Esta flor já foi apagada ou venceu.",
    });
    expect(await deleteGift(created.id, input.deleteToken)).toEqual({ ok: true });
    expect(await rows(`SELECT id FROM gifts WHERE id = '${created.id}'`)).toEqual([]);
  });

  it(`aceita ${STORE_LIMITS.deletesPerHour} pedidos para apagar por hora, numa conta à parte das criações`, async () => {
    const id = await giftIdFor(newDeleteToken());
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

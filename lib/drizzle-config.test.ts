// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

// sem o .env.local de quem roda o teste: só valem as variáveis daqui
vi.mock("node:fs", () => ({ existsSync: () => false }));

const POOLED = "postgres://localhost:5432/app";
const DIRECT = "postgres://localhost:5432/direct";

/** A URL que as migrações usam com estas variáveis. */
const migrationUrl = async (unpooled: string) => {
  vi.stubEnv("DATABASE_URL", POOLED);
  vi.stubEnv("DATABASE_URL_UNPOOLED", unpooled);
  const { default: config } = await import("@/drizzle.config");
  return (config as { dbCredentials: { url: string } }).dbCredentials.url;
};

beforeEach(() => void vi.resetModules());
afterEach(() => void vi.unstubAllEnvs());

it("as migrações usam a conexão direta", async () => {
  expect(await migrationUrl(DIRECT)).toBe(DIRECT);
});

it("com a conexão direta vazia, como no .env.example, usam a DATABASE_URL", async () => {
  expect(await migrationUrl("")).toBe(POOLED);
});

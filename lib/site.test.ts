import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => void vi.resetModules());
afterEach(() => void vi.unstubAllEnvs());

it.each([
  ["vazia", "", "https://mimoflor.vercel.app"],
  ["com barra no final", "https://exemplo.com/", "https://exemplo.com"],
])("com NEXT_PUBLIC_SITE_URL %s, o endereço do site continua válido", async (_, value, expected) => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", value);
  expect((await import("@/lib/site")).SITE_URL).toBe(expected);
});

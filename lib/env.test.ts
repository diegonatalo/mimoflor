import { describe, expect, it } from "vitest";
import { assertProductionSecrets, missingProductionSecrets } from "@/lib/env";

const build = { NEXT_PHASE: "phase-production-build", VERCEL_ENV: "production" };

describe("segredos de produção", () => {
  it("lista o que falta só no build de produção da Vercel", () => {
    expect(missingProductionSecrets(build, ["A", "B"])).toEqual(["A", "B"]);
    expect(missingProductionSecrets({ ...build, A: "x" }, ["A", "B"])).toEqual(["B"]);
    expect(missingProductionSecrets({ VERCEL_ENV: "production" }, ["A"])).toEqual([]);
    expect(missingProductionSecrets({ ...build, VERCEL_ENV: "preview" }, ["A"])).toEqual([]);
  });

  it("interrompe o build com o nome do que falta", () => {
    expect(() => assertProductionSecrets(["RATE_LIMIT_SECRET"], build)).toThrow("RATE_LIMIT_SECRET");
    expect(() => assertProductionSecrets(["RATE_LIMIT_SECRET"], { ...build, RATE_LIMIT_SECRET: "x" })).not.toThrow();
  });
});

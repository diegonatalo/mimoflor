import { lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { gifts, rateLimits } from "@/lib/db/schema";
import { STORE_LIMITS } from "@/lib/sealed";

/** Intervalo mínimo entre duas faxinas oportunistas na mesma instância do servidor. */
export const CLEANUP_EVERY_MS = STORE_LIMITS.cleanupMinutes * 60 * 1000;

let lastRun = Number.NEGATIVE_INFINITY;

/** Faxina: apaga as flores vencidas e as contagens paradas há mais de um dia depois de vencer. */
export const purgeExpired = async () => {
  await db.delete(gifts).where(lt(gifts.expiresAt, sql`now()`));
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, sql`now() - interval '1 day'`));
};

/**
 * A faxina que roda depois de ações comuns (abrir ou apagar uma flor), sem cron nem segredo:
 * assim o prazo da política vale mesmo quando ninguém cria flores. No máximo uma vez a cada
 * `CLEANUP_EVERY_MS` por instância, para não pesar em cada visita. Um erro só vai para o log.
 * Devolve se rodou.
 */
export const purgeExpiredSometimes = async (now = Date.now()): Promise<boolean> => {
  if (now - lastRun < CLEANUP_EVERY_MS) return false;
  lastRun = now;
  try {
    await purgeExpired();
  } catch (error) {
    console.error(error);
  }
  return true;
};

/** Só para os testes: esquece a última faxina. */
export const resetCleanupClock = () => {
  lastRun = Number.NEGATIVE_INFINITY;
};

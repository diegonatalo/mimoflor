/** Limites do que o servidor aceita guardar. */
export const STORE_LIMITS = {
  /** O maior presente (nome e bilhete cheios, até com emoji) cifrado cabe com folga. */
  ciphertext: 4096,
  /** Por quantos dias o link funciona. */
  days: 90,
  /** Depois de abrir ou apagar uma flor, a limpeza das vencidas roda no máximo a cada tantos minutos. */
  cleanupMinutes: 10,
  /** Quantas flores um mesmo IP (ou faixa /64 de IPv6) cria por hora. */
  perHour: 30,
  /** Quantas flores um mesmo IP (ou faixa /64 de IPv6) cria por dia. */
  perDay: 100,
  /**
   * Quantas flores um bloco inteiro cria por dia: /24 no IPv4 e /48 no IPv6 (65 mil faixas /64).
   * Sem ele, quem tem um bloco ganharia um limite novo a cada rede de dentro dele.
   */
  blockPerDay: 300,
  /**
   * Quantas flores o site todo aceita por hora. Segura o ritmo de quem troca de IP para encher o
   * banco; fica bem acima do uso normal e, se chegar nele, atrasa novas flores até a hora virar.
   * Os limites por dia acima fazem com que poucos IPs não consigam mantê-lo esgotado.
   */
  allPerHour: 1000,
  /**
   * Quantas flores vivas (ainda dentro dos 90 dias) o banco guarda no total. Conta o volume, que
   * o teto por hora não controla. A maior flor ocupa cerca de 4,5 KB no Postgres (texto cifrado de
   * até 4 KB, que não comprime por ser aleatório, mais código, IV, hash, datas, cabeçalho e índices):
   * 40 mil flores dão cerca de 180 MB, com folga nos 0,5 GB do plano gratuito do Neon.
   */
  stored: 40_000,
  /** Quantos pedidos para apagar uma flor um mesmo IP (ou faixa /64) faz por hora. */
  deletesPerHour: 30,
} as const;

/** Quando a limpeza (lib/data/cleanup.ts) roda, com as mesmas palavras na Privacidade, nos Termos e no FAQ. */
export const CLEANUP_SCHEDULE = `Ela roda a cada flor enviada e, no máximo a cada ${STORE_LIMITS.cleanupMinutes} minutos, quando alguém abre ou apaga uma flor.`;

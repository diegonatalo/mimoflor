import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations, expectNoHorizontalScroll } from "./axe";
import { createFlower, title } from "./fixtures";

type Scheme = "light" | "dark";

const NOTE = "Lembrei de você hoje cedo e quis te mandar alguma coisa bonita.";

/** Espera o título da tela e confere o tema antes de rodar o axe. */
const check = async (page: Page, heading: string | RegExp, colorScheme: Scheme) => {
  await expect(title(page, heading)).toBeVisible();
  const html = expect(page.locator("html"));
  await (colorScheme === "dark" ? html.toHaveClass(/dark/) : html.not.toHaveClass(/dark/));
  await expectNoA11yViolations(page);
};

const PAGES = [
  { path: "/", heading: /Mande uma flor que/ },
  { path: "/app", heading: "Escolha uma flor para alguém" },
  { path: "/privacidade", heading: "Privacidade" },
  { path: "/termos", heading: "Termos de uso" },
  { path: "/nao-existe", heading: "Esta flor ainda não brotou" },
];

// Sem escolha salva, o tema segue o sistema: o colorScheme do navegador escolhe o tema.
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`tema ${colorScheme === "dark" ? "escuro" : "claro"}`, () => {
    test.use({ colorScheme });

    for (const { path, heading } of PAGES) {
      test(`${path} sem violações de acessibilidade`, async ({ page }) => {
        await page.goto(path);
        await check(page, heading, colorScheme);
      });
    }

    test("envio e recebimento de uma flor sem violações de acessibilidade", async ({ page, browser }) => {
      const link = await createFlower(page, { flower: "Lírio", to: "Ana", note: NOTE });
      await check(page, "Agora, a melhor parte.", colorScheme);

      // quem recebe abre num navegador limpo, no mesmo tema
      const context = await browser.newContext({ colorScheme });
      const other = await context.newPage();
      await test.step("convite", async () => {
        await other.goto(link);
        await check(other, "chegou uma flor pra você", colorScheme);
      });
      await test.step("flor aberta, com o bilhete", async () => {
        await other.getByRole("button", { name: "Abrir a flor" }).click();
        await expect(other.getByText(NOTE)).toBeVisible({ timeout: 8_000 });
        await check(other, "Para Ana", colorScheme);
      });
      await test.step("link sem a chave", async () => {
        await other.goto(link.split("#")[0]);
        await check(other, "Este link está incompleto", colorScheme);
      });
      await context.close();
    });
  });
}

// Movimento que começa sozinho ao lado do formulário para em até 5 s (WCAG 2.2.2).
test("a prévia da flor termina de se mover em até 5 s", async ({ page }) => {
  await page.goto("/app");
  const choices = [["Rosa", "Nacional"], ["Rosa", "Colombiana"], ["Girassol"], ["Hortênsia"], ["Lírio"], ["Buquê"]];
  for (const names of choices) {
    for (const name of names) await page.getByRole("radio", { name, exact: true }).check();
    const end = await page
      .getByRole("region", { name: "Prévia da flor" })
      .evaluate((preview) => Math.max(...preview.getAnimations({ subtree: true }).map((item) => Number(item.effect?.getComputedTiming().endTime))));
    expect(end, names.join(", ")).toBeGreaterThan(1_000);
    expect(end, names.join(", ")).toBeLessThanOrEqual(5_000);
  }
});

// Reflow (WCAG 1.4.10): a 320 px (zoom de 400%) nenhuma tela rola para o lado.
test.describe("320×640 sem rolagem horizontal", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  for (const { path, heading } of PAGES) {
    test(path, async ({ page }) => {
      await page.goto(path);
      await expect(title(page, heading)).toBeAttached();
      await expectNoHorizontalScroll(page);
    });
  }

  test("painel de envio, convite e flor aberta", async ({ page, browser }) => {
    // /app começa com a Rosa, que mostra o tipo e as cores na mesma linha
    await page.goto("/app");
    await expect(page.getByRole("group", { name: "Cor da rosa" })).toBeVisible();
    await expectNoHorizontalScroll(page);

    const link = await createFlower(page, { to: "Ana", note: NOTE });
    await expectNoHorizontalScroll(page);

    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    const other = await context.newPage();
    await other.goto(link);
    await expect(title(other, "chegou uma flor pra você")).toBeVisible();
    await expectNoHorizontalScroll(other);
    await other.getByRole("button", { name: "Abrir a flor" }).click();
    await expect(other.getByText(NOTE)).toBeVisible({ timeout: 8_000 });
    await expectNoHorizontalScroll(other);
    await context.close();
  });
});

// Celulares estreitos: o nome de cada flor cabe no cartão dela.
for (const width of [320, 360, 390, 412, 430]) {
  test(`a ${width} px o nome de cada flor fica dentro do cartão`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/app");
    const cards = page.getByRole("group", { name: "Escolha uma flor" }).locator("label");
    await expect(cards).toHaveCount(5);
    await page.evaluate(() => document.fonts.ready);
    const overflowing = await cards.evaluateAll((labels) =>
      labels
        .filter((label) => {
          const text = document.createRange();
          text.selectNodeContents(label.lastChild!);
          const [name, card] = [text.getBoundingClientRect(), label.getBoundingClientRect()];
          return name.left < card.left + label.clientLeft || name.right > card.right - label.clientLeft;
        })
        .map((label) => label.textContent),
    );
    expect(overflowing).toEqual([]);
  });
}

test("no celular, a criação e a flor recebida levam a Privacidade e Termos", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app");
  await expect(page.getByRole("link", { name: "Privacidade" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Termos de uso" })).toBeVisible();

  const link = await createFlower(page, { to: "Ana" });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const other = await context.newPage();
  await other.goto(link);
  await expect(title(other, "chegou uma flor pra você")).toBeVisible();
  await expect(other.getByRole("link", { name: "Termos de uso" })).toBeVisible();
  await other.getByRole("link", { name: "Privacidade" }).click();
  await expect(title(other, "Privacidade")).toBeVisible();
  await context.close();
});

test.describe("foco", () => {
  test("Mudar a flor e Criar outra flor levam o foco à flor marcada", async ({ page }) => {
    await createFlower(page, { flower: "Lírio" });
    await page.getByRole("button", { name: "Mudar a flor" }).click();
    await expect(page.getByRole("radio", { name: "Lírio" })).toBeFocused();

    await page.getByRole("button", { name: "Enviar flor" }).click();
    await page.getByRole("button", { name: "Criar outra flor" }).click();
    // o link não foi copiado: a tela pergunta antes
    await page.getByRole("button", { name: "Criar outra", exact: true }).click();
    await expect(page.getByRole("radio", { name: "Rosa" })).toBeFocused();
  });

  test("com a rede falhando, o foco fica no botão de enviar", async ({ page }) => {
    await page.goto("/app");
    await page.route("**/app", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
    const button = page.getByRole("button", { name: "Enviar flor" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "Não deu para enviar agora" })).toBeVisible();
    await expect(button).toBeFocused();
  });

  test("com a rede falhando ao apagar, o foco fica no botão e Esc fecha a confirmação", async ({ page }) => {
    await createFlower(page);
    await page.route("**/app", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
    await page.getByRole("button", { name: "Apagar esta flor" }).click();
    const button = page.getByRole("button", { name: "Sim, apagar" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "Não deu para apagar agora" })).toBeVisible();
    await expect(button).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("group", { name: "Apagar esta flor de vez?" })).toHaveCount(0);
  });
});

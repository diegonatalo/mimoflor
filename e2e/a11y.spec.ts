import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./axe";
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

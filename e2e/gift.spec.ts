import { expect, test, type Page } from "@playwright/test";
import { createFlower, fillFlower, title } from "./fixtures";

const NOTE = "Lembrei de você hoje cedo e quis te mandar alguma coisa bonita.";

test("a flor chega inteira em outro navegador e o bilhete aparece depois que ela abre", async ({ page, browser }) => {
  const link = await createFlower(page, { flower: "Lírio", to: "Ana", note: NOTE });

  // curto e sem spoiler: só o código e a chave
  const url = new URL(link);
  expect(url.pathname).toMatch(/^\/app\/f\/[0-9A-Za-z]{10}$/);
  expect(url.hash).toMatch(/^#[A-Za-z0-9_-]{22}$/);
  expect(link).not.toContain("Ana");
  expect(link.length).toBeLessThan(80);

  // quem recebe abre num navegador limpo, sem nada de quem enviou
  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto(link);
  await expect(title(other, "chegou uma flor pra você")).toBeVisible();
  await expect(other.getByText("Ana,")).toBeVisible();
  await expect(other).toHaveTitle("Chegou uma flor pra você · Mimoflor");

  // o convite continua lá depois de recarregar: a flor está no banco
  await other.reload();
  await other.getByRole("button", { name: "Abrir a flor" }).click();
  await expect(title(other, "Para Ana")).toBeVisible();
  await expect(other.getByRole("img", { name: "Lírio branco" })).toBeVisible();
  await expect(other.getByText(NOTE)).toBeHidden();
  await expect(other.getByText(NOTE)).toBeVisible({ timeout: 8_000 });

  await other.getByRole("link", { name: "Responder com uma flor" }).click();
  await expect(other).toHaveURL(/\/app$/);
  await context.close();
});

test("a chave nunca sai do navegador de quem recebe", async ({ page }) => {
  const link = await createFlower(page, { to: "Bia" });
  const key = new URL(link).hash.slice(1);

  const sent: string[] = [];
  page.on("request", (request) => sent.push(request.url(), request.postData() ?? ""));
  await page.goto(link);
  await expect(title(page, "chegou uma flor pra você")).toBeVisible();

  expect(sent.some((entry) => entry.includes(key))).toBe(false);
});

test("sem a chave, o link avisa que está incompleto", async ({ page }) => {
  const link = await createFlower(page);
  await page.goto(link.split("#")[0]);
  await expect(title(page, "Este link está incompleto")).toBeVisible();
});

test("antes do JavaScript carregar, o link diz que está abrindo, e não que está incompleto", async ({ page, browser }) => {
  const link = await createFlower(page);
  const context = await browser.newContext({ javaScriptEnabled: false });
  const other = await context.newPage();
  await other.goto(link);
  await expect(other.getByText("Abrindo a flor…")).toBeVisible();
  await expect(title(other, "Este link está incompleto")).toHaveCount(0);
  await context.close();
});

test("a prévia do link é a mesma para toda flor e tem imagem", async ({ page, request }) => {
  const link = await createFlower(page);
  const html = await (await request.get(link.split("#")[0], { headers: { "User-Agent": "WhatsApp/2.24" } })).text();
  expect(html).toMatch(/<meta property="og:image" content="[^"]+\/opengraph-image/);
  expect(html).toMatch(/<meta name="twitter:image" content="[^"]+\/opengraph-image/);
  expect(html).toContain('<meta property="og:title" content="Chegou uma flor pra você 🌸"/>');
});

test("com a chave errada, a flor não abre", async ({ page }) => {
  const link = await createFlower(page);
  const [base, key] = link.split("#");
  await page.goto(`${base}#${key[0] === "A" ? "B" : "A"}${key.slice(1)}`);
  await expect(title(page, "Não deu para abrir esta flor")).toBeVisible();
});

test("um código que não existe leva à página da flor perdida", async ({ page }) => {
  await page.goto("/app/f/AAAAAAAAAA#chave");
  await expect(title(page, "Esta flor não está mais aqui")).toBeVisible();
  await expect(page).toHaveTitle("Esta flor não está mais aqui · Mimoflor");
  await page.getByRole("link", { name: "Voltar para o app" }).click();
  await expect(page).toHaveURL(/\/app$/);
});

test("um endereço cortado também diz no título da aba que a flor não está lá", async ({ page }) => {
  await page.goto("/app/f/AAAA");
  await expect(title(page, "Esta flor não está mais aqui")).toBeVisible();
  await expect(page).toHaveTitle("Esta flor não está mais aqui · Mimoflor");
});

test("dá para voltar e mudar a flor sem perder o que foi escrito", async ({ page }) => {
  await createFlower(page, { to: "Caio", flower: "Girassol" });
  await page.getByRole("button", { name: "Mudar a flor" }).click();
  await expect(page.getByRole("textbox", { name: "Para" })).toHaveValue("Caio");
  await expect(page.getByRole("radio", { name: "Girassol" })).toBeChecked();
});

test("mudar a flor depois de enviar apaga o link anterior e só o novo abre", async ({ page, browser }) => {
  const first = await createFlower(page, { to: "Caio" });
  await page.getByRole("button", { name: "Mudar a flor" }).click();
  await expect(page.getByRole("checkbox", { name: "Apagar a versão anterior ao enviar" })).toBeChecked();
  await page.getByRole("textbox", { name: "Para" }).fill("Cauã");
  await page.getByRole("button", { name: "Enviar flor" }).click();
  await expect(page.getByRole("heading", { name: "Agora, a melhor parte." })).toBeVisible();
  const second = await page.getByRole("textbox", { name: "Link da flor" }).inputValue();
  expect(second).not.toBe(first);

  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto(first);
  await expect(title(other, "Esta flor não está mais aqui")).toBeVisible();
  await other.goto(second);
  await expect(other.getByText("Cauã,")).toBeVisible();
  await context.close();
});

test("o link novo aparece mesmo se o pedido para apagar o anterior nunca tem resposta", async ({ page }) => {
  const first = await createFlower(page, { to: "Caio" });
  await page.getByRole("button", { name: "Mudar a flor" }).click();

  // dos pedidos daqui em diante, o primeiro guarda a flor nova e o segundo apaga a anterior
  let posts = 0;
  await page.route("**/app", async (route) => {
    if (route.request().method() === "POST" && ++posts > 1) return;
    await route.continue();
  });
  await page.getByRole("button", { name: "Enviar flor" }).click();
  await expect(page.getByRole("heading", { name: "Agora, a melhor parte." })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("textbox", { name: "Link da flor" })).not.toHaveValue(first);
  await expect.poll(() => posts).toBe(2);
});

test("o buquê chega com a cor das rosas escolhida", async ({ page, browser }) => {
  await page.goto("/app");
  await page.getByRole("radio", { name: "Buquê" }).check();
  await page.getByRole("radio", { name: "Azul" }).check();
  await page.getByRole("button", { name: "Enviar flor" }).click();
  await expect(page.getByRole("heading", { name: "Agora, a melhor parte." })).toBeVisible();
  const link = await page.getByRole("textbox", { name: "Link da flor" }).inputValue();

  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto(link);
  await other.getByRole("button", { name: "Abrir a flor" }).click();
  await expect(other.getByRole("img", { name: "Buquê com rosas azuis" })).toBeVisible();
  await context.close();
});

test("nome e bilhete com palavra longa não criam rolagem horizontal no celular", async ({ page, browser }) => {
  const to = "C".repeat(40);
  const note = `Olha isso: https://exemplo.com.br/${"x".repeat(240)}`;
  const noHorizontalScroll = (target: typeof page) =>
    target.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

  await page.setViewportSize({ width: 375, height: 812 });
  const link = await createFlower(page, { to, note });
  expect(await noHorizontalScroll(page)).toBe(true);

  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });
  const other = await context.newPage();
  await other.goto(link);
  await expect(other.getByText(`${to},`)).toBeVisible();
  expect(await noHorizontalScroll(other)).toBe(true);

  await other.getByRole("button", { name: "Abrir a flor" }).click();
  await expect(other.getByText(note)).toBeVisible();
  expect(await noHorizontalScroll(other)).toBe(true);
  await context.close();
});

test("quem enviou apaga a flor e o link passa a dizer que ela não existe", async ({ page, browser }) => {
  const link = await createFlower(page, { to: "Duda" });

  await page.getByRole("button", { name: "Apagar esta flor" }).click();
  await expect(page.getByRole("group", { name: "Apagar esta flor de vez?" })).toBeVisible();
  await page.getByRole("button", { name: "Sim, apagar" }).click();
  await expect(title(page, "A flor foi apagada")).toBeVisible();

  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto(link);
  await expect(title(other, "Esta flor não está mais aqui")).toBeVisible();
  await context.close();
});

test("só o navegador de quem enviou vê como apagar a flor pelo link", async ({ page, browser }) => {
  const link = await createFlower(page, { to: "Edu" });

  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto(link);
  await expect(title(other, "chegou uma flor pra você")).toBeVisible();
  await expect(other.getByRole("button", { name: "Apagar esta flor" })).toHaveCount(0);
  await context.close();

  // quem enviou abre o próprio link depois, no mesmo navegador, e apaga dali
  await page.goto(link);
  await page.reload();
  await page.getByRole("button", { name: "Apagar esta flor" }).click();
  await page.getByRole("button", { name: "Sim, apagar" }).click();
  await expect(title(page, "A flor foi apagada")).toBeVisible();
  await page.reload();
  await expect(title(page, "Esta flor não está mais aqui")).toBeVisible();
});

/** Recarrega, cancela se o navegador perguntar antes, e diz se ele perguntou. */
const asksOnReload = async (page: Page) => {
  let asked = false;
  page.once("dialog", async (dialog) => {
    asked = dialog.type() === "beforeunload";
    await dialog.dismiss();
  });
  // cancelada, a recarga não acontece: o Playwright espera a página nova até o limite ou acusa o cancelamento
  await page.reload({ timeout: 3_000 }).catch(() => {});
  page.removeAllListeners("dialog");
  return asked;
};

test("com texto digitado, recarregar pede confirmação e, se a pessoa fica, o texto continua lá", async ({ page }) => {
  await fillFlower(page, { flower: "Lírio", to: "Ana", note: NOTE });
  expect(await asksOnReload(page)).toBe(true);
  await expect(page.getByRole("textbox", { name: "Bilhete surpresa" })).toHaveValue(NOTE);

  await page.getByRole("textbox", { name: "Para" }).fill("");
  await page.getByRole("textbox", { name: "Bilhete surpresa" }).fill("");
  expect(await asksOnReload(page)).toBe(false);
});

test("em outra página do site, recarregar ainda pede confirmação, e o texto espera a volta", async ({ page }) => {
  await fillFlower(page, { to: "Ana", note: NOTE });
  const footer = page.getByRole("navigation", { name: "Rodapé" });
  await footer.getByRole("link", { name: "Privacidade" }).click();
  await expect(title(page, "Privacidade")).toBeVisible();
  expect(await asksOnReload(page)).toBe(true);

  // o Next guarda só 3 telas escondidas: na volta, a de criação já foi descartada e nasce de novo
  await footer.getByRole("link", { name: "Termos de uso" }).click();
  await expect(title(page, "Termos de uso")).toBeVisible();
  await page.getByRole("banner").getByRole("link", { name: "Mimoflor, página inicial" }).click();
  await expect(title(page, /Mande uma flor que/)).toBeVisible();
  await footer.getByRole("link", { name: "Abrir o app" }).click();
  await expect(page.getByRole("textbox", { name: "Para" })).toHaveValue("Ana");
  await expect(page.getByRole("textbox", { name: "Bilhete surpresa" })).toHaveValue(NOTE);
});

test("recarregar antes de copiar o link pede confirmação; depois de copiar, não", async ({ page }) => {
  // sem tocar na área de transferência de quem roda o teste
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} }, configurable: true }),
  );
  const link = await createFlower(page);
  expect(await asksOnReload(page)).toBe(true);
  await expect(page.getByRole("textbox", { name: "Link da flor" })).toHaveValue(link);

  await page.getByRole("button", { name: "Copiar" }).click();
  await expect(page.getByRole("button", { name: "Copiado" })).toBeVisible();
  expect(await asksOnReload(page)).toBe(false);
});

test("o que a pessoa escolhe antes de a página carregar não se perde", async ({ page }) => {
  // Internet lenta: o HTML chega antes do JavaScript.
  let release = () => {};
  const loaded = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\.js(\?|$)/, async (route) => {
    await loaded;
    await route.continue();
  });

  await page.goto("/app", { waitUntil: "commit" });
  const lily = page.getByRole("radio", { name: "Lírio" });
  const to = page.getByRole("textbox", { name: "Para" });
  await lily.check();
  await to.fill("Ana");
  release();
  await page.waitForLoadState("networkidle");
  const note = page.getByRole("textbox", { name: "Bilhete surpresa" });
  await note.fill(NOTE);
  // o contador só anda com a página carregada
  await expect(page.getByText(`${NOTE.length}/`)).toBeVisible();
  await expect(lily).toBeChecked();
  await expect(to).toHaveValue("Ana");
});

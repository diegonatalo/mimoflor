import { expect, type Page } from "@playwright/test";

export type FlowerOptions = {
  /** nome do item no seletor (Rosa, Girassol, Hortênsia, Lírio) */
  flower?: string;
  to?: string;
  note?: string;
};

/** Preenche a tela de criação, sem enviar. */
export const fillFlower = async (page: Page, { flower, to, note }: FlowerOptions = {}) => {
  await page.goto("/app");
  if (flower) await page.getByRole("radio", { name: flower }).check();
  if (to) await page.getByRole("textbox", { name: "Para" }).fill(to);
  if (note) await page.getByRole("textbox", { name: "Bilhete surpresa" }).fill(note);
};

/** Cria uma flor pela interface e devolve o link para enviar. */
export const createFlower = async (page: Page, options: FlowerOptions = {}) => {
  await fillFlower(page, options);
  await page.getByRole("button", { name: "Enviar flor" }).click();
  // guardar a flor vai ao banco de dev (remoto): com vários workers ao mesmo tempo passa dos 5 s
  await expect(page.getByRole("heading", { name: "Agora, a melhor parte." })).toBeVisible({ timeout: 15_000 });
  return page.getByRole("textbox", { name: "Link da flor" }).inputValue();
};

/** Título da página (o `<h1>`), como a pessoa vê. */
export const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReceivedGift } from "@/components/received/received-gift";
import { rememberSentGift } from "@/hooks/use-sent-gifts";
import { deleteGift } from "@/lib/data/actions";
import { newDeleteToken } from "@/lib/delete-token";
import type { Gift } from "@/lib/gift";
import { sealGift } from "@/lib/gift-crypto";

vi.mock("@/lib/data/actions", () => ({ deleteGift: vi.fn() }));

const ID = "abcDEF1234";

const GIFT: Gift = {
  flower: { kind: "lily", color: "red" },
  to: "Ana",
  note: "Lembrei de você hoje cedo.",
};

const openWith = async (gift: Gift, hash?: (key: string) => string) => {
  const { key, ...sealed } = await sealGift(gift);
  window.location.hash = hash ? hash(key) : key;
  render(<ReceivedGift id={ID} sealed={sealed} expiresAt={new Date("2027-04-01T01:30:00Z")} />);
};

const reduceMotion = (reduce: boolean) =>
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({ matches: reduce, media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
  );

describe("ReceivedGift", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(deleteGift).mockReset();
    localStorage.clear();
    window.location.hash = "";
  });

  it("quem recebe não vê a opção de apagar", async () => {
    reduceMotion(false);
    await openWith(GIFT);
    expect(await screen.findByRole("heading", { name: "chegou uma flor pra você" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apagar esta flor" })).not.toBeInTheDocument();
  });

  it("quem enviou, neste navegador, consegue apagar a flor pelo próprio link", async () => {
    reduceMotion(false);
    vi.mocked(deleteGift).mockResolvedValue({ ok: true });
    const token = newDeleteToken();
    rememberSentGift(ID, token);
    const user = userEvent.setup();
    await openWith(GIFT);

    await user.click(await screen.findByRole("button", { name: "Apagar esta flor" }));
    await user.click(screen.getByRole("button", { name: "Sim, apagar" }));

    expect(deleteGift).toHaveBeenCalledWith(ID, token);
    expect(await screen.findByRole("heading", { name: "A flor foi apagada" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Apagar esta flor" })).not.toBeInTheDocument();
  });

  it.each([
    ["sem a chave", () => "", "Este link está incompleto"],
    ["com a chave cortada", (key: string) => key.slice(0, -4), "Não deu para abrir esta flor"],
  ])("quem enviou consegue apagar também pelo link %s", async (_, hash, heading) => {
    rememberSentGift(ID, newDeleteToken());
    await openWith(GIFT, hash);
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apagar esta flor" })).toBeInTheDocument();
  });

  it("diz até que dia o link abre a flor, no dia do Brasil", async () => {
    const user = userEvent.setup();
    await openWith(GIFT);
    await user.click(await screen.findByRole("button", { name: "Abrir a flor" }));
    expect(screen.getByText("Este link abre a flor até 31 de março de 2027.")).toBeInTheDocument();
  });

  it("mostra o convite e, ao tocar, a flor e a mensagem", async () => {
    reduceMotion(false);
    const user = userEvent.setup();
    await openWith(GIFT);

    expect(await screen.findByRole("heading", { name: "chegou uma flor pra você" })).toBeInTheDocument();
    expect(screen.getByText("Ana,")).toBeInTheDocument();
    // quem recebe encontra a política e os termos (com o contato) já no convite
    expect(screen.getByRole("link", { name: "Privacidade" })).toHaveAttribute("href", "/privacidade");
    expect(screen.getByRole("link", { name: "Termos de uso" })).toHaveAttribute("href", "/termos");
    await user.click(screen.getByRole("button", { name: "Abrir a flor" }));

    expect(screen.getByRole("heading", { name: "Para Ana" })).toHaveFocus();
    expect(screen.getByRole("img", { name: "Lírio branco" })).toBeInTheDocument();
    // o bilhete espera a flor terminar de abrir
    expect(screen.queryByText(GIFT.note)).not.toBeInTheDocument();
  });

  it("com menos movimento, o bilhete aparece logo", async () => {
    reduceMotion(true);
    const user = userEvent.setup();
    await openWith(GIFT);
    await user.click(await screen.findByRole("button", { name: "Abrir a flor" }));
    expect(await screen.findByText(GIFT.note)).toBeInTheDocument();
  });

  it("sem nome, o convite começa com maiúscula e a flor é \"pra você\"", async () => {
    const user = userEvent.setup();
    await openWith({ ...GIFT, to: "" });
    expect(await screen.findByRole("heading", { name: "Chegou uma flor pra você" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Abrir a flor" }));
    expect(screen.getByRole("heading", { name: "Pra você" })).toBeInTheDocument();
  });

  it("quebra nome e bilhete com uma palavra longa, sem estourar a largura", async () => {
    reduceMotion(true);
    const user = userEvent.setup();
    const to = "A".repeat(40);
    const note = `Olha isso: https://exemplo.com.br/${"x".repeat(200)}`;
    await openWith({ ...GIFT, to, note });

    expect(await screen.findByText(`${to},`)).toHaveClass("wrap-anywhere");
    await user.click(screen.getByRole("button", { name: "Abrir a flor" }));
    expect(screen.getByRole("heading", { name: `Para ${to}` })).toHaveClass("wrap-anywhere");
    expect(await screen.findByText(note)).toHaveClass("wrap-anywhere");
  });

  it("até o JavaScript carregar, só diz que está abrindo: o servidor não vê a chave", async () => {
    const { ciphertext, iv } = await sealGift(GIFT);
    const html = renderToString(<ReceivedGift id={ID} sealed={{ ciphertext, iv }} expiresAt={new Date()} />);
    expect(html).toContain("Abrindo a flor…");
    expect(html).not.toContain("Este link está incompleto");
  });

  it("avisa quando falta a chave no link", async () => {
    await openWith(GIFT, () => "");
    expect(screen.getByRole("heading", { name: "Este link está incompleto" })).toBeInTheDocument();
  });

  it("avisa quando a chave não abre a flor", async () => {
    await openWith(GIFT, (key) => `${key[0] === "A" ? "B" : "A"}${key.slice(1)}`);
    expect(await screen.findByRole("heading", { name: "Não deu para abrir esta flor" })).toBeInTheDocument();
  });
});

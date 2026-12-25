import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SharePanel } from "@/components/creator/share-panel";
import { newDeleteToken } from "@/lib/delete-token";

vi.mock("@/lib/data/actions", () => ({ deleteGift: vi.fn() }));

const LINK = "https://mimoflor.test/app/f/abcDEF1234#chave";
const writeText = vi.fn();

const setNavigator = (key: "clipboard" | "share", value: unknown) => Object.defineProperty(navigator, key, { value, configurable: true });

const setup = () =>
  render(
    <SharePanel
      gift={{ flower: { kind: "lily", color: "red" }, to: "Ana", note: "" }}
      link={LINK}
      id="abcDEF1234"
      deleteToken={newDeleteToken()}
      onBack={() => {}}
      onRestart={() => {}}
    />,
  );

/** Clica e espera a promessa da cópia ou do compartilhar. */
const click = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

const expectLinkSelected = () => {
  const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Link da flor" });
  expect(field).toHaveFocus();
  expect(field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0)).toBe(LINK);
};

/** O navegador perguntaria antes de recarregar ou fechar a aba? */
const asksBeforeLeaving = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

describe("SharePanel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    writeText.mockReset();
    setNavigator("clipboard", { writeText });
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (navigator as { clipboard?: unknown }).clipboard;
    delete (navigator as { share?: unknown }).share;
  });

  it("copia o link, avisa e depois volta a oferecer a cópia", async () => {
    writeText.mockResolvedValue(undefined);
    setup();
    await click("Copiar");
    expect(writeText).toHaveBeenCalledWith(LINK);
    expect(screen.getByRole("button", { name: "Copiado" })).toBeInTheDocument();
    expect(screen.getByText("Link copiado")).toHaveAttribute("aria-live", "polite");

    act(() => vi.advanceTimersByTime(5_000));
    expect(screen.getByRole("button", { name: "Copiar" })).toBeInTheDocument();
    expect(screen.queryByText("Link copiado")).not.toBeInTheDocument();
  });

  it("com a cópia negada, avisa e deixa o link selecionado", async () => {
    writeText.mockRejectedValue(new DOMException("negado", "NotAllowedError"));
    setup();
    await click("Copiar");
    expect(screen.getByText(/Não deu para copiar/)).toHaveAttribute("aria-live", "polite");
    expectLinkSelected();
  });

  it("sem área de transferência no navegador, avisa do mesmo jeito", async () => {
    setNavigator("clipboard", undefined);
    setup();
    await click("Copiar");
    expect(screen.getByText(/Não deu para copiar/)).toBeInTheDocument();
    expectLinkSelected();
  });

  it("fechar a folha de compartilhar não mostra erro; uma falha de verdade mostra", async () => {
    const share = vi.fn().mockRejectedValueOnce(new DOMException("cancelado", "AbortError"));
    setNavigator("share", share);
    setup();
    await click("Enviar pelo WhatsApp ou outro app");
    expect(share).toHaveBeenCalledOnce();
    expect(screen.queryByText(/Não deu para/)).not.toBeInTheDocument();

    share.mockRejectedValueOnce(new DOMException("negado", "NotAllowedError"));
    await click("Enviar pelo WhatsApp ou outro app");
    expect(screen.getByText(/Não deu para compartilhar/)).toBeInTheDocument();
    expectLinkSelected();
  });

  it("pergunta antes de sair até o link ser copiado", async () => {
    writeText.mockRejectedValueOnce(new DOMException("negado", "NotAllowedError")).mockResolvedValue(undefined);
    setup();
    expect(asksBeforeLeaving()).toBe(true);
    await click("Copiar");
    expect(asksBeforeLeaving()).toBe(true);

    await click("Copiar");
    expect(asksBeforeLeaving()).toBe(false);
    // continua valendo depois que o botão volta a "Copiar"
    act(() => vi.advanceTimersByTime(5_000));
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("copiar à mão, pelo campo do link, também conta", () => {
    setup();
    fireEvent.copy(screen.getByRole("textbox", { name: "Link da flor" }));
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("compartilhar para de perguntar; fechar a folha sem escolher ninguém, não", async () => {
    const share = vi.fn().mockRejectedValueOnce(new DOMException("cancelado", "AbortError")).mockResolvedValue(undefined);
    setNavigator("share", share);
    setup();
    await click("Enviar pelo WhatsApp ou outro app");
    expect(asksBeforeLeaving()).toBe(true);
    await click("Enviar pelo WhatsApp ou outro app");
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("abrir o WhatsApp pelo wa.me também conta como compartilhar", () => {
    setup();
    fireEvent.click(screen.getByRole("link", { name: "WhatsApp" }));
    expect(asksBeforeLeaving()).toBe(false);
  });
});

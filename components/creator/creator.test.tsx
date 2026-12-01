import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Creator } from "@/components/creator/creator";
import { createGift, deleteGift } from "@/lib/data/actions";
import { isDeleteToken } from "@/lib/delete-token";
import { openGift } from "@/lib/gift-crypto";
import { SENT_GIFTS_KEY } from "@/lib/storage-keys";

vi.mock("@/lib/data/actions", () => ({ createGift: vi.fn(), deleteGift: vi.fn() }));

const send = vi.mocked(createGift);
const remove = vi.mocked(deleteGift);

describe("Creator", () => {
  beforeEach(() => {
    send.mockReset();
    remove.mockReset();
    localStorage.clear();
  });

  it("o bilhete surpresa conta os caracteres", async () => {
    const user = userEvent.setup();
    render(<Creator />);
    await user.type(screen.getByRole("textbox", { name: "Bilhete surpresa" }), "Oi");
    expect(screen.getByText(/2\/280/)).toBeInTheDocument();
  });

  it("tipo e cor só aparecem para a rosa", async () => {
    const user = userEvent.setup();
    render(<Creator />);
    expect(screen.getByRole("group", { name: "Tipo de rosa" })).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Girassol" }));
    expect(screen.queryByRole("group", { name: "Tipo de rosa" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Girassol" })).toBeInTheDocument();
  });

  it("o buquê pede só a cor das rosas", async () => {
    const user = userEvent.setup();
    render(<Creator />);
    await user.click(screen.getByRole("radio", { name: "Buquê" }));
    expect(screen.queryByRole("group", { name: "Tipo de rosa" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Azul" }));
    expect(screen.getByRole("group", { name: "Cor das rosas do buquê" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Buquê com rosas azuis" })).toBeInTheDocument();
  });

  it("envia só o presente cifrado e mostra o link com a chave", async () => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    const user = userEvent.setup();
    render(<Creator />);

    await user.type(screen.getByRole("textbox", { name: "Para" }), "Ana");
    await user.type(screen.getByRole("textbox", { name: "Bilhete surpresa" }), "Lembrei de você.");
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    expect(await screen.findByRole("heading", { name: "Agora, a melhor parte." })).toBeInTheDocument();
    const { deleteToken, ...sealed } = send.mock.calls[0][0] as { ciphertext: string; iv: string; deleteToken: string };
    expect(Object.keys(sealed).sort()).toEqual(["ciphertext", "iv"]);
    expect(JSON.stringify(sealed)).not.toContain("Ana");
    expect(isDeleteToken(deleteToken)).toBe(true);
    // o token fica com quem enviou, para apagar a flor depois
    expect(JSON.parse(localStorage.getItem(SENT_GIFTS_KEY) ?? "{}").abcDEF1234.token).toBe(deleteToken);

    const link = (screen.getByRole("textbox", { name: "Link da flor" }) as HTMLInputElement).value;
    expect(link).toMatch(/\/app\/f\/abcDEF1234#[A-Za-z0-9_-]{22}$/);
    const gift = await openGift(sealed, link.split("#")[1]);
    expect(gift).toMatchObject({ to: "Ana", note: "Lembrei de você.", flower: { kind: "colombian", color: "red" } });
    expect(screen.getByText("Com bilhete surpresa")).toBeInTheDocument();
  });

  it("apaga a flor recém-criada depois de confirmar", async () => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    remove.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<Creator />);
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    await user.click(await screen.findByRole("button", { name: "Apagar esta flor" }));
    await user.click(screen.getByRole("button", { name: "Sim, apagar" }));

    const { deleteToken } = send.mock.calls[0][0] as { deleteToken: string };
    expect(remove).toHaveBeenCalledWith("abcDEF1234", deleteToken);
    expect(await screen.findByRole("heading", { name: "A flor foi apagada" })).toHaveFocus();
    expect(screen.queryByRole("textbox", { name: "Link da flor" })).not.toBeInTheDocument();
    expect(localStorage.getItem(SENT_GIFTS_KEY)).toBe("{}");
  });

  it("sem a folha de compartilhar, o botão do WhatsApp usa o wa.me", async () => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    const user = userEvent.setup();
    render(<Creator />);
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    const whatsapp = await screen.findByRole("link", { name: "WhatsApp" });
    expect(new URL(whatsapp.getAttribute("href") ?? "").hostname).toBe("wa.me");
    expect(screen.queryByRole("button", { name: /Enviar pelo WhatsApp/ })).not.toBeInTheDocument();
  });

  it("com a folha de compartilhar, o link vai direto ao app escolhido, sem wa.me", async () => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    try {
      const user = userEvent.setup();
      render(<Creator />);
      await user.click(screen.getByRole("button", { name: "Enviar flor" }));
      await user.click(await screen.findByRole("button", { name: "Enviar pelo WhatsApp ou outro app" }));

      const link = (screen.getByRole("textbox", { name: "Link da flor" }) as HTMLInputElement).value;
      expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: link }));
      expect(screen.queryByRole("link", { name: "WhatsApp" })).not.toBeInTheDocument();
    } finally {
      delete (navigator as { share?: unknown }).share;
    }
  });

  it("na prévia, um nome com palavra longa quebra a linha", async () => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    const user = userEvent.setup();
    render(<Creator />);
    const to = "B".repeat(40);

    await user.type(screen.getByRole("textbox", { name: "Para" }), to);
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    expect(await screen.findByText(`Para ${to}`)).toHaveClass("wrap-anywhere");
    expect(screen.getByRole("link", { name: `Ver como ${to} vai receber` })).toHaveClass("wrap-anywhere");
  });

  it("mostra o erro do servidor e deixa tentar de novo", async () => {
    send.mockResolvedValue({ ok: false, error: "Muitas flores em pouco tempo. Espere um pouco e tente de novo." });
    const user = userEvent.setup();
    render(<Creator />);
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Muitas flores em pouco tempo");
    expect(screen.getByRole("button", { name: "Enviar flor" })).toBeEnabled();
  });
});

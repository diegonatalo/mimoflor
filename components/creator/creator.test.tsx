import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Creator } from "@/components/creator/creator";
import { CreatorProvider } from "@/components/creator/creator-provider";
import { fromBase64Url } from "@/lib/base64url";
import { createGift, deleteGift } from "@/lib/data/actions";
import { isDeleteToken } from "@/lib/delete-token";
import { openGift } from "@/lib/gift-crypto";
import { SENT_GIFTS_KEY } from "@/lib/storage-keys";

vi.mock("@/lib/data/actions", () => ({ createGift: vi.fn(), deleteGift: vi.fn() }));

const send = vi.mocked(createGift);
const remove = vi.mocked(deleteGift);

/**
 * Cola o texto de uma vez. `user.type` re-renderiza o Creator inteiro a cada tecla, e um texto
 * longo passa do timeout de 5 s numa máquina ocupada (o teste ficava instável).
 */
const fill = async (user: ReturnType<typeof userEvent.setup>, name: string, text: string) => {
  await user.click(screen.getByRole("textbox", { name }));
  await user.paste(text);
};

/** O navegador perguntaria antes de recarregar ou fechar a aba? */
const asksBeforeLeaving = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

describe("Creator", () => {
  beforeEach(() => {
    send.mockReset();
    remove.mockReset();
    localStorage.clear();
  });

  it("o bilhete surpresa conta os caracteres", async () => {
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.type(screen.getByRole("textbox", { name: "Bilhete surpresa" }), "Oi");
    expect(screen.getByText(/2\/280/)).toBeInTheDocument();
  });

  it.each([
    ["Para", 40],
    ["Bilhete surpresa", 280],
  ])("colar em %s mais do que cabe avisa que o fim ficou de fora, até o texto mudar", async (name, limit) => {
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    const field = screen.getByRole("textbox", { name });
    const notice = `O texto colado não coube inteiro: o limite é de ${limit} caracteres, e o fim dele ficou de fora.`;
    for (const region of screen.getAllByRole("status")) expect(region).toBeEmptyDOMElement();

    // o que cabe justo (a quebra de linha no fim não conta) não avisa
    await fill(user, name, `${"a".repeat(limit)}\n`);
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
    await user.clear(field);

    await fill(user, name, "a".repeat(limit - 1));
    await user.paste("bc");
    expect(field).toHaveValue(`${"a".repeat(limit - 1)}b`);
    expect(screen.getByText(notice)).toHaveAttribute("role", "status");
    await user.type(field, "{Backspace}");
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
  });

  it.each(["Para", "Bilhete surpresa"])("com texto em %s, pergunta antes de sair, e não guarda nada no aparelho", async (name) => {
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    expect(asksBeforeLeaving()).toBe(false);
    await fill(user, name, "Ana");
    expect(asksBeforeLeaving()).toBe(true);
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);

    await user.clear(screen.getByRole("textbox", { name }));
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("com a flor enviada, pergunta antes de sair até copiar o link; apagada a flor, não há o que perder", async () => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    remove.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await fill(user, "Para", "Ana");
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    const copy = await screen.findByRole("button", { name: "Copiar" });
    expect(asksBeforeLeaving()).toBe(true);
    await user.click(copy);
    expect(asksBeforeLeaving()).toBe(false);

    await user.click(screen.getByRole("button", { name: "Criar outra flor" }));
    expect(asksBeforeLeaving()).toBe(false);
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name: "Apagar esta flor" }));
    expect(asksBeforeLeaving()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Sim, apagar" }));
    await screen.findByRole("heading", { name: "A flor foi apagada" });
    expect(asksBeforeLeaving()).toBe(false);
  });

  /** O site com a tela de criação à vista, escondida (como o Next faz ao navegar) ou descartada. */
  const Site = ({ creator }: { creator: "visible" | "hidden" | "gone" }) => (
    <CreatorProvider>
      {creator !== "gone" && (
        <Activity mode={creator}>
          <Creator />
        </Activity>
      )}
    </CreatorProvider>
  );

  it.each(["hidden", "gone"] as const)("em outra página do site (tela %s), ainda pergunta antes de sair, e o texto continua lá na volta", async (creator) => {
    const user = userEvent.setup();
    const { rerender } = render(<Site creator="visible" />);
    await fill(user, "Para", "Ana");
    await fill(user, "Bilhete surpresa", "Lembrei de você.");
    rerender(<Site creator={creator} />);
    expect(asksBeforeLeaving()).toBe(true);
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);

    rerender(<Site creator="visible" />);
    expect(screen.getByRole("textbox", { name: "Para" })).toHaveValue("Ana");
    expect(screen.getByRole("textbox", { name: "Bilhete surpresa" })).toHaveValue("Lembrei de você.");
  });

  it.each(["hidden", "gone"] as const)("o link que chega com a pessoa em outra página do site (tela %s) espera por ela", async (creator) => {
    let finish: (result: { ok: true; id: string }) => void = () => {};
    send.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    const { rerender } = render(<Site creator="visible" />);
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await waitFor(() => expect(send).toHaveBeenCalled());
    rerender(<Site creator={creator} />);
    await act(async () => finish({ ok: true, id: "abcDEF1234" }));
    expect(asksBeforeLeaving()).toBe(true);

    rerender(<Site creator="visible" />);
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Link da flor" }).value).toContain("/app/f/abcDEF1234#");
    await user.click(screen.getByRole("button", { name: "Copiar" }));
    rerender(<Site creator={creator} />);
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("tipo e cor só aparecem para a rosa", async () => {
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    expect(screen.getByRole("group", { name: "Tipo de rosa" })).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Girassol" }));
    expect(screen.queryByRole("group", { name: "Tipo de rosa" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Girassol" })).toBeInTheDocument();
  });

  it("o buquê pede só a cor das rosas", async () => {
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("radio", { name: "Buquê" }));
    expect(screen.queryByRole("group", { name: "Tipo de rosa" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Azul" }));
    expect(screen.getByRole("group", { name: "Cor das rosas do buquê" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Buquê com rosas azuis" })).toBeInTheDocument();
  });

  it("envia só o presente cifrado e mostra o link com a chave", async () => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });

    await user.type(screen.getByRole("textbox", { name: "Para" }), "Ana");
    await fill(user, "Bilhete surpresa", "Lembrei de você.");
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    expect(await screen.findByRole("heading", { name: "Agora, a melhor parte." })).toBeInTheDocument();
    const { deleteToken, ...sealed } = send.mock.calls[0][0] as { ciphertext: string; iv: string; deleteToken: string };
    expect(Object.keys(sealed).sort()).toEqual(["ciphertext", "iv"]);
    // o nome e o bilhete não saem em claro (nos bytes, não no Base64URL, onde "Ana" pode aparecer por acaso)
    const bytes = new TextDecoder().decode(fromBase64Url(sealed.ciphertext)!);
    expect(bytes).not.toContain('"Ana"');
    expect(bytes).not.toContain("Lembrei de você.");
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
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    await user.click(await screen.findByRole("button", { name: "Apagar esta flor" }));
    await user.click(screen.getByRole("button", { name: "Sim, apagar" }));

    const { deleteToken } = send.mock.calls[0][0] as { deleteToken: string };
    expect(remove).toHaveBeenCalledWith("abcDEF1234", deleteToken);
    expect(await screen.findByRole("heading", { name: "A flor foi apagada" })).toHaveFocus();
    expect(screen.queryByRole("textbox", { name: "Link da flor" })).not.toBeInTheDocument();
    expect(localStorage.getItem(SENT_GIFTS_KEY)).toBe("{}");
  });

  it("mudar a flor depois de enviar apaga a versão anterior, só depois que a nova está guardada", async () => {
    send.mockResolvedValueOnce({ ok: true, id: "abcDEF1234" }).mockResolvedValueOnce({ ok: true, id: "ghiJKL5678" });
    remove.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await fill(user, "Para", "Ana");
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name: "Mudar a flor" }));

    expect(screen.getByRole("checkbox", { name: "Apagar a versão anterior ao enviar" })).toBeChecked();
    await user.clear(screen.getByRole("textbox", { name: "Para" }));
    await fill(user, "Para", "Bia");
    expect(remove).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    expect(await screen.findByText("Para Bia")).toBeInTheDocument();
    const firstToken = (send.mock.calls[0][0] as { deleteToken: string }).deleteToken;
    expect(remove).toHaveBeenCalledWith("abcDEF1234", firstToken);
    expect(send.mock.invocationCallOrder[1]).toBeLessThan(remove.mock.invocationCallOrder[0]);
    // o navegador esquece a anterior e lembra só a nova
    expect(Object.keys(JSON.parse(localStorage.getItem(SENT_GIFTS_KEY) ?? "{}"))).toEqual(["ghiJKL5678"]);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("dá para manter a versão anterior ao mudar a flor", async () => {
    send.mockResolvedValueOnce({ ok: true, id: "abcDEF1234" }).mockResolvedValueOnce({ ok: true, id: "ghiJKL5678" });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name: "Mudar a flor" }));
    await user.click(screen.getByRole("checkbox", { name: "Apagar a versão anterior ao enviar" }));
    expect(screen.getByText(/O link anterior continua funcionando/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    expect(await screen.findByRole("heading", { name: "Agora, a melhor parte." })).toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
    expect(Object.keys(JSON.parse(localStorage.getItem(SENT_GIFTS_KEY) ?? "{}")).sort()).toEqual(["abcDEF1234", "ghiJKL5678"]);
  });

  it("se a nova versão não for guardada, a anterior continua no ar", async () => {
    send.mockResolvedValueOnce({ ok: true, id: "abcDEF1234" }).mockResolvedValueOnce({ ok: false, error: "Erro" });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name: "Mudar a flor" }));
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Erro");
    expect(remove).not.toHaveBeenCalled();
    // continua valendo para o próximo envio
    expect(screen.getByRole("checkbox", { name: "Apagar a versão anterior ao enviar" })).toBeChecked();
  });

  it("sem ter copiado o link da anterior, o aviso não manda abrir um link que a pessoa não tem", async () => {
    send.mockResolvedValueOnce({ ok: true, id: "abcDEF1234" }).mockResolvedValueOnce({ ok: true, id: "ghiJKL5678" });
    remove.mockResolvedValue({ ok: false, error: "Muitos pedidos em pouco tempo." });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name: "Mudar a flor" }));
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("ela some sozinha depois de 90 dias"));
  });

  describe("quando a resposta de apagar a versão anterior não chega", () => {
    beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout"] }));
    afterEach(() => {
      // o requestAnimationFrame do jsdom também espera um setTimeout: sem soltá-lo, ele para nos testes seguintes
      act(() => void vi.runOnlyPendingTimers());
      vi.useRealTimers();
    });

    /** Envia, copia o link, muda a flor e envia de novo: aqui a anterior é apagada. */
    const resend = async () => {
      send.mockResolvedValueOnce({ ok: true, id: "abcDEF1234" }).mockResolvedValueOnce({ ok: true, id: "ghiJKL5678" });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<Creator />, { wrapper: CreatorProvider });
      await user.click(screen.getByRole("button", { name: "Enviar flor" }));
      await user.click(await screen.findByRole("button", { name: "Copiar" }));
      await user.click(await screen.findByRole("button", { name: "Mudar a flor" }));
      await user.click(screen.getByRole("button", { name: "Enviar flor" }));
      await screen.findByRole("textbox", { name: "Link da flor" });
      return user;
    };
    const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    const remembered = () => Object.keys(JSON.parse(localStorage.getItem(SENT_GIFTS_KEY) ?? "{}"));

    it.each([
      ["demora sem fim", () => new Promise<never>(() => {})],
      ["falha", () => Promise.reject(new Error("rede"))],
    ])("o link novo aparece mesmo quando apagar a versão anterior %s", async (_, answer) => {
      remove.mockImplementation(answer);
      const user = await resend();
      const link = screen.getByRole<HTMLInputElement>("textbox", { name: "Link da flor" });
      expect(link.value).toMatch(/\/app\/f\/ghiJKL5678#[A-Za-z0-9_-]{22}$/);
      expect(remove).toHaveBeenCalled();
      // e dá para voltar e enviar outra: a tela não ficou presa em "Guardando a flor…"
      await user.click(screen.getByRole("button", { name: "Mudar a flor" }));
      expect(screen.getByRole("button", { name: "Enviar flor" })).toHaveAttribute("aria-disabled", "false");
    });

    it("repete o pedido uma vez, e a flor que já saiu conta como apagada", async () => {
      remove.mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce({ ok: false, gone: true, error: "Esta flor já foi apagada ou venceu." });
      await resend();
      await wait(3_000);
      expect(remove).toHaveBeenCalledTimes(2);
      expect(remove.mock.calls[1]).toEqual(remove.mock.calls[0]);
      expect(screen.queryByText(/Não deu para confirmar/)).not.toBeInTheDocument();
      expect(remembered()).toEqual(["ghiJKL5678"]);
    });

    it("depois da segunda falha, para e diz que não deu para confirmar", async () => {
      remove.mockRejectedValue(new Error("rede"));
      await resend();
      await wait(60_000);
      expect(remove).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("status")).toHaveTextContent("o link dela pode continuar funcionando");
      expect(remembered().sort()).toEqual(["abcDEF1234", "ghiJKL5678"]);
    });

    it("sem resposta nenhuma, avisa depois de um tempo; a confirmação atrasada tira o aviso", async () => {
      let answer: (result: { ok: true }) => void = () => {};
      remove.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      await resend();
      // a região do aviso já existe, vazia: é nela que o texto chega, para o leitor de tela o anunciar
      const region = screen.getByRole("status");
      expect(region).toBeEmptyDOMElement();
      await wait(11_000);
      expect(region).toHaveTextContent("Não deu para confirmar");
      await act(async () => answer({ ok: true }));
      expect(screen.queryByText(/Não deu para confirmar/)).not.toBeInTheDocument();
      expect(remembered()).toEqual(["ghiJKL5678"]);
    });
  });

  it("avisa quando não deu para apagar a versão anterior", async () => {
    send.mockResolvedValueOnce({ ok: true, id: "abcDEF1234" }).mockResolvedValueOnce({ ok: true, id: "ghiJKL5678" });
    remove.mockResolvedValue({ ok: false, error: "Muitos pedidos em pouco tempo." });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name: "Copiar" }));
    await user.click(await screen.findByRole("button", { name: "Mudar a flor" }));
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("o link dela pode continuar funcionando"));
    // o token da anterior fica guardado, para apagar depois pelo link antigo
    expect(Object.keys(JSON.parse(localStorage.getItem(SENT_GIFTS_KEY) ?? "{}")).sort()).toEqual(["abcDEF1234", "ghiJKL5678"]);
  });

  it("se a versão anterior já não existe, não avisa e o navegador a esquece", async () => {
    send.mockResolvedValueOnce({ ok: true, id: "abcDEF1234" }).mockResolvedValueOnce({ ok: true, id: "ghiJKL5678" });
    remove.mockResolvedValue({ ok: false, gone: true, error: "Esta flor já foi apagada ou venceu." });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name: "Mudar a flor" }));
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    expect(await screen.findByRole("heading", { name: "Agora, a melhor parte." })).toBeInTheDocument();
    expect(screen.queryByText(/Não deu para confirmar/)).not.toBeInTheDocument();
    expect(Object.keys(JSON.parse(localStorage.getItem(SENT_GIFTS_KEY) ?? "{}"))).toEqual(["ghiJKL5678"]);
  });

  it("se a resposta se perde, tentar de novo repete o mesmo pedido; mudar a flor faz um novo", async () => {
    send
      .mockRejectedValueOnce(new Error("rede"))
      .mockRejectedValueOnce(new Error("rede"))
      .mockResolvedValueOnce({ ok: true, id: "abcDEF1234" });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para enviar agora");
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(send.mock.calls[1][0]).toEqual(send.mock.calls[0][0]);

    await fill(user, "Para", "Ana");
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    expect(await screen.findByText("Para Ana")).toBeInTheDocument();
    const [first, , third] = send.mock.calls.map(([input]) => input as { iv: string; ciphertext: string; deleteToken: string });
    expect(third.deleteToken).not.toBe(first.deleteToken);
    expect(third.ciphertext).not.toBe(first.ciphertext);
  });

  it.each(["hidden", "gone"] as const)("sair e voltar (tela %s) antes de tentar de novo também repete o mesmo pedido", async (creator) => {
    send.mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce({ ok: true, id: "abcDEF1234" });
    const user = userEvent.setup();
    const { rerender } = render(<Site creator="visible" />);
    await fill(user, "Para", "Ana");
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await screen.findByRole("alert");
    rerender(<Site creator={creator} />);
    rerender(<Site creator="visible" />);
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    expect(await screen.findByText("Para Ana")).toBeInTheDocument();
    expect(send.mock.calls[1][0]).toEqual(send.mock.calls[0][0]);
  });

  it("mostra Privacidade e Termos na tela de criação", () => {
    render(<Creator />, { wrapper: CreatorProvider });
    expect(screen.getByRole("link", { name: "Privacidade" })).toHaveAttribute("href", "/privacidade");
    expect(screen.getByRole("link", { name: "Termos de uso" })).toHaveAttribute("href", "/termos");
  });

  it("sem copiar o link, criar outra flor pergunta antes, e voltar mantém o link na tela", async () => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await fill(user, "Bilhete surpresa", "Oi");
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name: "Criar outra flor" }));
    expect(screen.getByRole("group", { name: "Sair sem copiar o link?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Voltar ao link" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.getByRole("textbox", { name: "Link da flor" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Criar outra flor" })).toHaveFocus());

    await user.click(screen.getByRole("button", { name: "Criar outra flor" }));
    await user.click(screen.getByRole("button", { name: "Criar outra" }));
    expect(screen.getByRole("textbox", { name: "Bilhete surpresa" })).toHaveValue("");
  });

  it("enquanto a flor é guardada, o texto não muda: ele ficaria fora dela", async () => {
    let finish: (result: { ok: false; error: string }) => void = () => {};
    send.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await fill(user, "Para", "Ana");
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await fill(user, "Bilhete surpresa", "Atrasado");
    await user.click(screen.getByRole("radio", { name: "Girassol" }));
    expect(screen.getByRole("textbox", { name: "Bilhete surpresa" })).toHaveValue("");
    expect(screen.getByRole("radio", { name: "Girassol" })).not.toBeChecked();

    await act(async () => finish({ ok: false, error: "Tente de novo." }));
    await fill(user, "Bilhete surpresa", "Agora sim");
    expect(screen.getByRole("textbox", { name: "Bilhete surpresa" })).toHaveValue("Agora sim");
  });

  it("criar outra flor não apaga a anterior", async () => {
    send.mockResolvedValueOnce({ ok: true, id: "abcDEF1234" }).mockResolvedValueOnce({ ok: true, id: "ghiJKL5678" });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name: "Copiar" }));
    await user.click(await screen.findByRole("button", { name: "Criar outra flor" }));
    expect(screen.queryByRole("checkbox", { name: "Apagar a versão anterior ao enviar" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    expect(await screen.findByRole("heading", { name: "Agora, a melhor parte." })).toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
  });

  it("sem a folha de compartilhar, o botão do WhatsApp usa o wa.me", async () => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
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
      render(<Creator />, { wrapper: CreatorProvider });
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
    render(<Creator />, { wrapper: CreatorProvider });
    const to = "B".repeat(40);

    await fill(user, "Para", to);
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));

    expect(await screen.findByText(`Para ${to}`)).toHaveClass("wrap-anywhere");
    expect(screen.getByRole("link", { name: `Ver como ${to} vai receber` })).toHaveClass("wrap-anywhere");
  });

  it("mostra o erro do servidor e deixa tentar de novo", async () => {
    send.mockResolvedValue({ ok: false, error: "Muitas flores em pouco tempo. Espere um pouco e tente de novo." });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Muitas flores em pouco tempo");
    const button = screen.getByRole("button", { name: "Enviar flor" });
    expect(button).toHaveAttribute("aria-disabled", "false");
    // o botão nunca fica disabled durante o envio, então o foco continua nele
    expect(button).toHaveFocus();
  });

  it("enquanto envia, o botão fica aria-disabled e ignora um segundo envio", async () => {
    let finish: (value: { ok: true; id: string }) => void = () => {};
    send.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    const busy = await screen.findByRole("button", { name: "Guardando a flor…" });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(busy).toHaveFocus();
    await user.click(busy);
    expect(send).toHaveBeenCalledTimes(1);
    finish({ ok: true, id: "abcDEF1234" });
    expect(await screen.findByRole("heading", { name: "Agora, a melhor parte." })).toBeInTheDocument();
  });

  it.each(["Mudar a flor", "Criar outra flor"])("%s leva o foco à flor marcada no formulário", async (name) => {
    send.mockResolvedValue({ ok: true, id: "abcDEF1234" });
    const user = userEvent.setup();
    render(<Creator />, { wrapper: CreatorProvider });
    await user.click(screen.getByRole("radio", { name: "Lírio" }));
    await user.click(screen.getByRole("button", { name: "Enviar flor" }));
    await user.click(await screen.findByRole("button", { name }));
    // sem o link copiado, "Criar outra flor" pergunta antes
    if (name === "Criar outra flor") await user.click(screen.getByRole("button", { name: "Criar outra" }));
    const expected = name === "Mudar a flor" ? "Lírio" : "Rosa";
    expect(screen.getByRole("radio", { name: expected })).toHaveFocus();
  });
});

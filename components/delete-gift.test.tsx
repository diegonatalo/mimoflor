import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeleteGift } from "@/components/delete-gift";
import { rememberSentGift } from "@/hooks/use-sent-gifts";
import { deleteGift } from "@/lib/data/actions";
import { newDeleteToken } from "@/lib/delete-token";
import { SENT_GIFTS_KEY } from "@/lib/storage-keys";

vi.mock("@/lib/data/actions", () => ({ deleteGift: vi.fn() }));

const ID = "abcDEF1234";
const remove = vi.mocked(deleteGift);

const setup = () => {
  const token = newDeleteToken();
  const onDeleted = vi.fn();
  const user = userEvent.setup();
  render(<DeleteGift id={ID} token={token} onDeleted={onDeleted} />);
  return { token, onDeleted, user };
};

describe("DeleteGift", () => {
  afterEach(() => {
    remove.mockReset();
    localStorage.clear();
  });

  it("pede confirmação na tela antes de apagar e Cancelar volta sem apagar", async () => {
    const { user, onDeleted } = setup();
    await user.click(screen.getByRole("button", { name: "Apagar esta flor" }));

    expect(screen.getByRole("group", { name: "Apagar esta flor de vez?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("Esc fecha a confirmação", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Apagar esta flor" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("apaga com o código e o token, e esquece a flor neste navegador", async () => {
    remove.mockResolvedValue({ ok: true });
    const { user, token, onDeleted } = setup();
    rememberSentGift(ID, token);

    await user.click(screen.getByRole("button", { name: "Apagar esta flor" }));
    await user.click(screen.getByRole("button", { name: "Sim, apagar" }));

    expect(remove).toHaveBeenCalledWith(ID, token);
    expect(onDeleted).toHaveBeenCalledOnce();
    expect(JSON.parse(localStorage.getItem(SENT_GIFTS_KEY) ?? "{}")).toEqual({});
  });

  it("mostra o erro do servidor e deixa tentar de novo", async () => {
    remove.mockResolvedValue({ ok: false, error: "Muitos pedidos em pouco tempo." });
    const { user, onDeleted } = setup();

    await user.click(screen.getByRole("button", { name: "Apagar esta flor" }));
    await user.click(screen.getByRole("button", { name: "Sim, apagar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Muitos pedidos em pouco tempo.");
    // o foco continua no botão, e Esc ainda fecha a confirmação
    const button = screen.getByRole("button", { name: "Sim, apagar" });
    expect(button).toHaveAttribute("aria-disabled", "false");
    expect(button).toHaveFocus();
    expect(onDeleted).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("enquanto apaga, o botão mantém o foco e ignora outro Enter, Esc e Cancelar", async () => {
    let finish: (value: { ok: true }) => void = () => {};
    remove.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { user, onDeleted } = setup();

    await user.click(screen.getByRole("button", { name: "Apagar esta flor" }));
    screen.getByRole("button", { name: "Sim, apagar" }).focus();
    await user.keyboard("{Enter}");
    const busy = screen.getByRole("button", { name: "Apagando…" });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(busy).toHaveFocus();

    await user.keyboard("{Enter}{Escape}");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("group")).toBeInTheDocument();
    expect(remove).toHaveBeenCalledTimes(1);
    finish({ ok: true });
    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
  });

  it("se a flor já não existe, conta como apagada e o navegador a esquece", async () => {
    remove.mockResolvedValue({ ok: false, gone: true, error: "Esta flor já foi apagada ou venceu." });
    const { user, token, onDeleted } = setup();
    rememberSentGift(ID, token);

    await user.click(screen.getByRole("button", { name: "Apagar esta flor" }));
    await user.click(screen.getByRole("button", { name: "Sim, apagar" }));

    expect(onDeleted).toHaveBeenCalledOnce();
    expect(JSON.parse(localStorage.getItem(SENT_GIFTS_KEY) ?? "{}")).toEqual({});
  });
});

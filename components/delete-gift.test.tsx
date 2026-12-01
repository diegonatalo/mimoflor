import { render, screen } from "@testing-library/react";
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
    remove.mockResolvedValue({ ok: false, error: "Esta flor já foi apagada ou venceu." });
    const { user, onDeleted } = setup();

    await user.click(screen.getByRole("button", { name: "Apagar esta flor" }));
    await user.click(screen.getByRole("button", { name: "Sim, apagar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Esta flor já foi apagada ou venceu.");
    expect(screen.getByRole("button", { name: "Sim, apagar" })).toBeEnabled();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});

import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { INITIAL_DRAFT } from "@/lib/creator";
import { FlowerForm } from "./flower-form";

const Screen = () => {
  const [draft, setDraft] = useState(INITIAL_DRAFT);
  return (
    <FlowerForm
      draft={draft}
      onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
      onSubmit={vi.fn()}
      sending={false}
      error={null}
    />
  );
};

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

it("guarda a flor, a cor e o nome escolhidos antes de a página carregar", () => {
  const container = document.createElement("div");
  container.innerHTML = renderToString(<Screen />);
  document.body.append(container);
  screen.getByRole<HTMLInputElement>("radio", { name: /Buquê/ }).checked = true;
  screen.getByRole<HTMLInputElement>("radio", { name: "Azul" }).checked = true;
  screen.getByLabelText<HTMLInputElement>("Para").value = "Ana";

  act(() => {
    root = hydrateRoot(container, <Screen />);
  });
  fireEvent.change(screen.getByLabelText("Bilhete surpresa"), { target: { value: "Oi" } });

  expect(screen.getByRole("radio", { name: /Buquê/ })).toBeChecked();
  expect(screen.getByRole("radio", { name: "Azul" })).toBeChecked();
  expect(screen.getByLabelText("Para")).toHaveValue("Ana");
});

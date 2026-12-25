"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { GHOST_BUTTON } from "@/components/ui";
import { forgetSentGift } from "@/hooks/use-sent-gifts";
import { cn } from "@/lib/cn";
import { deleteGift } from "@/lib/data/actions";

type DeleteGiftProps = {
  id: string;
  /** token de exclusão que o navegador de quem enviou guardou */
  token: string;
  onDeleted: () => void;
  className?: string;
};

const LINK_BUTTON = "min-h-11 cursor-pointer text-sm text-muted underline underline-offset-4 hover:text-ink";

/** "Apagar esta flor", com uma confirmação na própria tela (sem `window.confirm`). */
export const DeleteGift = ({ id, token, onDeleted, className }: DeleteGiftProps) => {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const questionId = useId();
  const opener = useRef<HTMLButtonElement>(null);

  // Durante o pedido os botões ficam `aria-disabled` (não `disabled`): o foco continua neles, e
  // depois de um erro a pessoa tenta de novo ou sai com Esc. O clique repetido é ignorado.
  const cancel = () => {
    if (deleting) return;
    setConfirming(false);
    setError(null);
    // a pessoa volta para o botão que abriu a confirmação
    requestAnimationFrame(() => opener.current?.focus());
  };

  const confirm = async () => {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      const result = await deleteGift(id, token);
      // já não existia (apagada em outra aba ou vencida): dá no mesmo para quem pediu
      if (result.ok || result.gone) {
        forgetSentGift(id);
        onDeleted();
        return;
      }
      setError(result.error);
    } catch {
      setError("Não deu para apagar agora. Confira a internet e tente de novo.");
    }
    setDeleting(false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") cancel();
  };

  if (!confirming) {
    return (
      <button ref={opener} type="button" onClick={() => setConfirming(true)} className={cn(LINK_BUTTON, className)}>
        Apagar esta flor
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby={questionId}
      onKeyDown={onKeyDown}
      className={cn("w-full rounded-2xl border border-line bg-surface p-4 text-left", className)}
    >
      <p id={questionId} className="text-[15px] font-semibold">
        Apagar esta flor de vez?
      </p>
      <p className="mt-1 text-sm leading-snug text-muted">
        Quem abrir o link vai ver que ela não está mais aqui. Não dá para desfazer.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <button type="button" onClick={cancel} aria-disabled={deleting} autoFocus className={cn(GHOST_BUTTON, "min-h-11 px-4 text-[15px]")}>
          Cancelar
        </button>
        <button
          type="button"
          onClick={confirm}
          aria-disabled={deleting}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-ink px-4 text-[15px] font-semibold text-bg aria-disabled:cursor-wait aria-disabled:opacity-70"
        >
          {deleting ? "Apagando…" : "Sim, apagar"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  );
};

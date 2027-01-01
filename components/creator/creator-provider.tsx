"use client";

import { createContext, use, useState, type ReactNode } from "react";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { INITIAL_DRAFT, type Draft } from "@/lib/creator";
import type { Gift } from "@/lib/gift";
import type { Sealed } from "@/lib/gift-crypto";

export type Sent = {
  gift: Gift;
  link: string;
  id: string;
  deleteToken: string;
  /** o link já foi copiado ou compartilhado: antes disso, sair da página o perde de vez */
  linkTaken: boolean;
  deleted: boolean;
  /** aviso sobre a versão anterior, quando não deu para confirmar que ela foi apagada */
  notice?: string;
};
/** A flor já enviada que a nova versão substitui (depois de "Mudar a flor"). */
export type Previous = Pick<Sent, "id" | "deleteToken" | "linkTaken">;
/** O último envio que não teve resposta boa, para repetir o mesmo pedido se nada mudou. */
export type Attempt = { draft: Draft; gift: Gift; key: string; sealed: Sealed; deleteToken: string };

const useCreatorStates = () => {
  const [draft, setDraft] = useState<Draft>(INITIAL_DRAFT);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [previous, setPrevious] = useState<Previous | null>(null);
  const [replacePrevious, setReplacePrevious] = useState(true);
  const [attempt, setAttempt] = useState<Attempt | null>(null);

  // nada disso fica guardado no aparelho (é promessa da política): recarregar perderia o texto
  // ou, com a flor enviada, o link que ainda não saiu daqui
  useLeaveWarning(sent ? !sent.linkTaken && !sent.deleted : Boolean(draft.to.trim() || draft.note.trim()));

  return {
    draft, setDraft, sending, setSending, error, setError, sent, setSent,
    previous, setPrevious, replacePrevious, setReplacePrevious, attempt, setAttempt,
  };
};

const CreatorContext = createContext<ReturnType<typeof useCreatorStates> | null>(null);

/**
 * O que está na tela de criação, só na memória da aba. Fica no layout raiz porque o Next esconde
 * a tela quando a pessoa abre outra página do site (os efeitos dela param, e com eles o aviso de
 * saída) e, depois de mais algumas, a descarta com tudo o que ela guardava.
 */
export const CreatorProvider = ({ children }: { children: ReactNode }) => (
  <CreatorContext value={useCreatorStates()}>{children}</CreatorContext>
);

export const useCreatorState = () => {
  const state = use(CreatorContext);
  if (!state) throw new Error("useCreatorState precisa do CreatorProvider");
  return state;
};

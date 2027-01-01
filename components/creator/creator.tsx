"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Flower } from "@/components/flower";
import { LegalLinks } from "@/components/legal-links";
import { INITIAL_DRAFT, choiceOf, giftFromDraft, type Draft } from "@/lib/creator";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { forgetSentGift, rememberSentGift } from "@/hooks/use-sent-gifts";
import { createGift, deleteGift } from "@/lib/data/actions";
import { newDeleteToken } from "@/lib/delete-token";
import { flowerName } from "@/lib/flowers";
import type { Gift } from "@/lib/gift";
import { sealGift, type Sealed } from "@/lib/gift-crypto";
import { STORE_LIMITS } from "@/lib/sealed";
import { giftUrl } from "@/lib/share";
import { FlowerForm } from "./flower-form";
import { SharePanel } from "./share-panel";

type Sent = { gift: Gift; link: string; id: string; deleteToken: string; notice?: string };
/** A flor já enviada que a nova versão substitui (depois de "Mudar a flor"). */
type Previous = { id: string; deleteToken: string; linkTaken: boolean };
/** O último envio que não teve resposta boa, para repetir o mesmo pedido se nada mudou. */
type Attempt = { draft: Draft; gift: Gift; key: string; sealed: Sealed; deleteToken: string };

const KEPT_PREVIOUS =
  "Não deu para apagar a versão anterior: o link dela continua funcionando. Para apagá-la, abra esse link neste navegador.";
const KEPT_UNSHARED = `Não deu para apagar a versão anterior. O link dela não foi copiado nem enviado, e ela some sozinha depois de ${STORE_LIMITS.days} dias.`;

/**
 * Apaga a versão anterior com o token que só este navegador tem (o mesmo de "Apagar esta flor").
 * Devolve um aviso quando ela continua no ar.
 */
const removePrevious = async (previous: Previous): Promise<string | undefined> => {
  const kept = previous.linkTaken ? KEPT_PREVIOUS : KEPT_UNSHARED;
  try {
    const result = await deleteGift(previous.id, previous.deleteToken);
    // se ela já não existe (apagada em outra aba ou vencida), não há o que avisar
    if (!result.ok && !result.gone) return kept;
    forgetSentGift(previous.id);
    return undefined;
  } catch {
    return kept;
  }
};

/** Tela do app: monta a flor, cifra no aparelho, guarda e mostra o link. */
export const Creator = () => {
  const [draft, setDraft] = useState<Draft>(INITIAL_DRAFT);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [previous, setPrevious] = useState<Previous | null>(null);
  const [replacePrevious, setReplacePrevious] = useState(true);
  // depois de voltar do painel, o formulário leva o foco à flor marcada
  const [returned, setReturned] = useState(false);
  const attempt = useRef<Attempt | null>(null);

  const flower = choiceOf(draft);
  // o texto não fica guardado no aparelho (é promessa da política): recarregar o perderia. Com a
  // flor enviada, quem cuida do aviso é o SharePanel, enquanto o link não sai daqui.
  useLeaveWarning(!sent && Boolean(draft.to.trim() || draft.note.trim()));
  // durante o envio a flor já foi cifrada: uma mudança ficaria fora dela, sem aviso
  const change = (patch: Partial<Draft>) => {
    if (!sending) setDraft((current) => ({ ...current, ...patch }));
  };

  /** Apaga a versão anterior com o link da nova já na tela; o aviso, se houver, chega depois. */
  const replace = async (old: Previous, id: string) => {
    const notice = await removePrevious(old);
    if (notice) setSent((current) => (current?.id === id ? { ...current, notice } : current));
  };

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      // A resposta pode ter se perdido com a flor já guardada: sem mudança no rascunho, vai o mesmo
      // pedido de novo, e o servidor devolve essa flor em vez de criar outra.
      if (attempt.current?.draft !== draft) {
        const gift = giftFromDraft(draft);
        const { key, ...sealed } = await sealGift(gift);
        // só quem tem este token consegue apagar a flor depois; o servidor guarda só o hash dele
        attempt.current = { draft, gift, key, sealed, deleteToken: newDeleteToken() };
      }
      const { gift, key, sealed, deleteToken } = attempt.current;
      const result = await createGift({ ...sealed, deleteToken });
      if (result.ok) {
        attempt.current = null;
        // O link leva a única cópia da chave: ele aparece assim que a flor está guardada, e nada do
        // que vem depois (lembrar a flor, apagar a anterior) pode atrasá-lo ou impedi-lo.
        setSent({ gift, link: giftUrl(window.location.origin, result.id, key), id: result.id, deleteToken });
        setPrevious(null);
        rememberSentGift(result.id, deleteToken);
        if (previous && replacePrevious) void replace(previous, result.id);
      } else setError(result.error);
    } catch {
      setError("Não deu para enviar agora. Confira a internet e tente de novo.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader>
        <Link href="/" className="hidden text-[15px] font-medium text-muted hover:text-ink sm:block">
          Sobre o projeto
        </Link>
      </AppHeader>
      <main id="conteudo" className="flex flex-1 flex-col lg:justify-center">
        {sent ? (
          <SharePanel
            key={sent.id}
            gift={sent.gift}
            link={sent.link}
            id={sent.id}
            deleteToken={sent.deleteToken}
            notice={sent.notice}
            onBack={(linkTaken) => {
              setPrevious({ id: sent.id, deleteToken: sent.deleteToken, linkTaken });
              setReplacePrevious(true);
              setReturned(true);
              setSent(null);
            }}
            onRestart={() => {
              setSent(null);
              setPrevious(null);
              setDraft(INITIAL_DRAFT);
              setReturned(true);
            }}
          />
        ) : (
          <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 px-5 pb-2 lg:flex-row lg:justify-center lg:gap-12 lg:pb-12">
            <section aria-label="Prévia da flor" className="relative flex flex-col items-center gap-2.5 lg:flex-1">
              <div className="halo w-[300px] max-w-[100vw] lg:w-[620px]" aria-hidden="true" />
              <Flower
                key={`${flower.kind}-${flower.color}`}
                flower={flower}
                className="relative w-[136px] lg:w-[400px]"
              />
              <p className="relative font-serif text-[17px] italic text-muted lg:text-xl">
                {flowerName(flower)}
              </p>
            </section>
            <FlowerForm
              draft={draft}
              onChange={change}
              onSubmit={send}
              sending={sending}
              error={error}
              replacePrevious={previous ? replacePrevious : undefined}
              onReplacePreviousChange={(replace) => !sending && setReplacePrevious(replace)}
              focusOnMount={returned}
            />
          </div>
        )}
      </main>
      <LegalLinks />
    </div>
  );
};

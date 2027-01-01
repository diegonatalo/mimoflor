"use client";

import Link from "next/link";
import { useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Flower } from "@/components/flower";
import { LegalLinks } from "@/components/legal-links";
import { INITIAL_DRAFT, choiceOf, giftFromDraft, type Draft } from "@/lib/creator";
import { forgetSentGift, rememberSentGift } from "@/hooks/use-sent-gifts";
import { createGift, deleteGift } from "@/lib/data/actions";
import { newDeleteToken } from "@/lib/delete-token";
import { flowerName } from "@/lib/flowers";
import { serializeGift } from "@/lib/gift";
import { sealGift } from "@/lib/gift-crypto";
import { STORE_LIMITS } from "@/lib/sealed";
import { giftUrl } from "@/lib/share";
import { useCreatorState, type Previous, type Sent } from "./creator-provider";
import { FlowerForm } from "./flower-form";
import { SharePanel } from "./share-panel";

// Sem a confirmação do servidor não dá para saber: a flor pode ter saído e só a resposta ter se perdido.
const UNCONFIRMED =
  "Não deu para confirmar que a versão anterior foi apagada: o link dela pode continuar funcionando. Para conferir ou apagar, abra esse link neste navegador.";
const UNCONFIRMED_UNSHARED = `Não deu para confirmar que a versão anterior foi apagada. O link dela não foi copiado nem enviado, e ela some sozinha depois de ${STORE_LIMITS.days} dias.`;

/** Espera antes da segunda e última tentativa de apagar, para uma queda rápida da rede passar. */
const RETRY_MS = 2_000;
/** Sem resposta em tanto tempo, a tela avisa. A confirmação que chegar depois tira o aviso. */
const CONFIRM_MS = 10_000;

/** Pede para apagar com o token que só este navegador tem (o mesmo de "Apagar esta flor"). */
const requestRemoval = async ({ id, deleteToken }: Previous): Promise<boolean> => {
  const result = await deleteGift(id, deleteToken);
  // se ela já não existe (apagada em outra aba ou vencida), dá no mesmo
  if (!result.ok && !result.gone) return false;
  forgetSentGift(id);
  return true;
};

/**
 * Apaga a versão anterior e diz se isso foi confirmado. Se a chamada falha, repete uma vez: quando
 * só a resposta se perdeu, o servidor responde que a flor já não existe.
 */
const removePrevious = async (previous: Previous): Promise<boolean> => {
  try {
    return await requestRemoval(previous);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    return requestRemoval(previous).catch(() => false);
  }
};

/** Tela do app: monta a flor, cifra no aparelho, guarda e mostra o link. */
export const Creator = () => {
  const {
    draft, setDraft, sending, setSending, error, setError, sent, setSent,
    previous, setPrevious, replacePrevious, setReplacePrevious, attempt, setAttempt,
  } = useCreatorState();
  // depois de voltar do painel, o formulário leva o foco à flor marcada
  const [returned, setReturned] = useState(false);

  const flower = choiceOf(draft);
  // durante o envio a flor já foi cifrada: uma mudança ficaria fora dela, sem aviso
  const change = (patch: Partial<Draft>) => {
    if (!sending) setDraft((current) => ({ ...current, ...patch }));
  };

  /** Muda a flor enviada, se ela ainda é a que está na tela. */
  const updateSent = (id: string, patch: Partial<Sent>) =>
    setSent((current) => (current?.id === id ? { ...current, ...patch } : current));

  /** Apaga a versão anterior com o link da nova já na tela; o aviso, se houver, chega depois. */
  const replace = async (old: Previous, id: string) => {
    const unconfirmed = old.linkTaken ? UNCONFIRMED : UNCONFIRMED_UNSHARED;
    const slow = setTimeout(() => updateSent(id, { notice: unconfirmed }), CONFIRM_MS);
    const removed = await removePrevious(old);
    clearTimeout(slow);
    updateSent(id, { notice: removed ? undefined : unconfirmed });
  };

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      // A resposta pode ter se perdido com a flor já guardada: sem mudança no que vai cifrado, sai o
      // mesmo pedido de novo, e o servidor devolve essa flor em vez de criar outra. Vale o conteúdo:
      // sair da tela e voltar cria outro objeto com o mesmo rascunho.
      const gift = giftFromDraft(draft);
      let current = attempt;
      if (!current || serializeGift(current.gift) !== serializeGift(gift)) {
        const { key, ...sealed } = await sealGift(gift);
        // só quem tem este token consegue apagar a flor depois; o servidor guarda só o hash dele
        current = { gift, key, sealed, deleteToken: newDeleteToken() };
        setAttempt(current);
      }
      const { key, sealed, deleteToken } = current;
      const result = await createGift({ ...sealed, deleteToken });
      if (result.ok) {
        setAttempt(null);
        // O link leva a única cópia da chave: ele aparece assim que a flor está guardada, e nada do
        // que vem depois (lembrar a flor, apagar a anterior) pode atrasá-lo ou impedi-lo.
        setSent({ gift, link: giftUrl(window.location.origin, result.id, key), id: result.id, deleteToken, linkTaken: false, deleted: false });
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
            linkTaken={sent.linkTaken}
            onLinkTaken={() => updateSent(sent.id, { linkTaken: true })}
            deleted={sent.deleted}
            onDeleted={() => updateSent(sent.id, { deleted: true })}
            onBack={() => {
              setPrevious(sent);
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

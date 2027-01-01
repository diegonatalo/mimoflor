"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DeleteGift } from "@/components/delete-gift";
import { Flower } from "@/components/flower";
import { BackIcon, ChatIcon, CheckIcon, CopyIcon, ShareIcon } from "@/components/icons";
import { GHOST_BUTTON, PRIMARY_BUTTON } from "@/components/ui";
import { useCanShare } from "@/hooks/use-browser";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { cn } from "@/lib/cn";
import type { Gift } from "@/lib/gift";
import { SHARE_TEXT, whatsappUrl } from "@/lib/share";
import { STORE_LIMITS } from "@/lib/sealed";

type SharePanelProps = {
  gift: Gift;
  link: string;
  /** código do link */
  id: string;
  /** token de exclusão desta flor */
  deleteToken: string;
  /** aviso sobre a versão anterior, quando não deu para confirmar que ela foi apagada */
  notice?: string;
  /** volta para a criação, com tudo como estava; diz se o link já foi copiado ou compartilhado */
  onBack: (linkTaken: boolean) => void;
  /** começa uma flor nova, do zero */
  onRestart: () => void;
};

/** Por quanto tempo o botão fica em "Copiado". */
const COPIED_MS = 4000;

const COPY_FAILED = "Não deu para copiar. O link está selecionado: copie por ele.";
const SHARE_FAILED = "Não deu para compartilhar. O link está selecionado: copie e cole na conversa.";

/** A flor pronta: prévia, o link e os jeitos de enviar. */
export const SharePanel = ({ gift, link, id, deleteToken, notice, onBack, onRestart }: SharePanelProps) => {
  const [copied, setCopied] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  // a chave só existe no link: até ele ser copiado ou compartilhado, sair da página o perde de vez
  const [linkTaken, setLinkTaken] = useState(false);
  useLeaveWarning(!linkTaken && !deleted);
  // "Criar outra flor" também tira o link da tela: sem ele copiado, pergunta antes
  const [confirming, setConfirming] = useState(false);
  const restartButton = useRef<HTMLButtonElement>(null);
  const questionId = useId();
  const cancelRestart = () => {
    setConfirming(false);
    requestAnimationFrame(() => restartButton.current?.focus());
  };
  const canShare = useCanShare();
  const heading = useRef<HTMLHeadingElement>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const linkId = useId();

  // quem usa teclado ou leitor de tela chega direto no próximo passo (e no aviso, depois de apagar)
  useEffect(() => heading.current?.focus(), [deleted]);

  // "Copiado" volta a "Copiar", para uma nova cópia também ter resposta
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  /** Mostra o que falhou e deixa o link selecionado para a pessoa copiar. */
  const fail = (message: string) => {
    setCopied(false);
    setFailure(message);
    linkField.current?.focus();
    linkField.current?.select();
  };

  const copy = async () => {
    setFailure(null);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setLinkTaken(true);
    } catch {
      // sem permissão para a área de transferência, ou navegador sem ela
      fail(COPY_FAILED);
    }
  };

  // a folha de compartilhar entrega o link direto ao app escolhido (WhatsApp incluído),
  // sem passar a chave por um endereço da web como o wa.me
  const share = async () => {
    setFailure(null);
    try {
      await navigator.share({ title: "Uma flor pra você", text: SHARE_TEXT, url: link });
      setLinkTaken(true);
    } catch (error) {
      // fechar a folha sem escolher ninguém não é erro
      if (error instanceof DOMException && error.name === "AbortError") return;
      fail(SHARE_FAILED);
    }
  };

  if (deleted) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 px-5 pb-10 text-center">
        <h1 ref={heading} tabIndex={-1} className="font-serif text-[28px] font-medium tracking-[-0.01em] focus:outline-none lg:text-4xl">
          A flor foi apagada
        </h1>
        <p className="text-[15px] leading-normal text-muted">Quem abrir o link agora vai ver que ela não está mais aqui.</p>
        <button type="button" onClick={onRestart} className={cn(PRIMARY_BUTTON, "mt-3 w-full")}>
          Criar outra flor
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-5 pb-10 lg:max-w-4xl lg:flex-row lg:items-center lg:gap-12">
      <div className="relative flex flex-col items-center gap-1 overflow-hidden rounded-[32px] border border-line bg-surface px-5 pb-5 pt-[18px] shadow-soft lg:flex-1 lg:py-10">
        <div className="halo w-[320px] max-w-[100vw] lg:w-[520px]" aria-hidden="true" />
        <Flower flower={gift.flower} className="relative w-[156px] lg:w-[260px]" />
        <p className="relative mt-1 max-w-full wrap-anywhere font-serif text-2xl italic leading-tight lg:text-3xl">{gift.to ? `Para ${gift.to}` : "Pra você"}</p>
        {gift.note && (
          <span className="relative mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-[13px] font-semibold text-accent">
            <span aria-hidden="true">✦</span> Com bilhete surpresa
          </span>
        )}
      </div>

      <div className="flex flex-col lg:flex-1">
        <button type="button" onClick={() => onBack(linkTaken)} className="mb-2 inline-flex min-h-11 w-fit cursor-pointer items-center gap-1.5 rounded-full pr-3 text-[15px] text-muted hover:text-ink">
          <BackIcon /> Mudar a flor
        </button>
        <h1 ref={heading} tabIndex={-1} className="font-serif text-[28px] font-medium tracking-[-0.01em] focus:outline-none lg:text-4xl">
          Agora, a melhor parte.
        </h1>
        <p className="mb-[18px] mt-1.5 text-[15px] leading-normal text-muted">
          Envie o link e espere a reação. Quem abrir vai ver a flor nascer pétala por pétala.
        </p>
        {notice && (
          <p role="status" className="mb-[18px] rounded-[14px] bg-accent-soft px-3.5 py-2.5 text-sm font-medium text-ink">
            {notice}
          </p>
        )}

        <div className="flex items-center gap-2 rounded-2xl bg-surface-2 py-1.5 pl-3.5 pr-1.5">
          <label htmlFor={linkId} className="sr-only">
            Link da flor
          </label>
          <input
            ref={linkField}
            id={linkId}
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
            onCopy={() => setLinkTaken(true)}
            className="min-w-0 flex-1 bg-transparent text-sm text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={copy}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-ink px-3.5 text-sm font-semibold text-bg"
          >
            {copied ? <CheckIcon /> : <CopyIcon />} {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
        <p aria-live="polite" className={failure ? "mt-2 text-sm text-accent" : "sr-only"}>
          {failure ?? (copied ? "Link copiado" : "")}
        </p>

        <div className="mt-3 grid gap-2.5">
          {canShare ? (
            <button type="button" onClick={share} className={PRIMARY_BUTTON}>
              <ShareIcon /> Enviar pelo WhatsApp ou outro app
            </button>
          ) : (
            // sem a folha de compartilhar, o wa.me é o jeito: o link inteiro vai no endereço (ver a política)
            <a href={whatsappUrl(link)} target="_blank" rel="noopener noreferrer" onClick={() => setLinkTaken(true)} className={PRIMARY_BUTTON}>
              <ChatIcon /> WhatsApp
            </a>
          )}
        </div>

        <p className="mt-4 text-center text-[13px] leading-snug text-muted lg:text-left">
          O link funciona por {STORE_LIMITS.days} dias. A flor e as mensagens foram cifradas no seu aparelho: só quem tiver o link
          consegue ler.
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm lg:justify-start">
          <a href={link} target="_blank" rel="noopener" className="min-h-11 max-w-full content-center wrap-anywhere text-muted underline underline-offset-4 hover:text-ink">
            Ver como {gift.to || "a pessoa"} vai receber
          </a>
          {!confirming && (
            <button
              ref={restartButton}
              type="button"
              onClick={() => (linkTaken ? onRestart() : setConfirming(true))}
              className="min-h-11 cursor-pointer text-muted underline underline-offset-4 hover:text-ink"
            >
              Criar outra flor
            </button>
          )}
        </div>
        {confirming && (
          <div
            role="group"
            aria-labelledby={questionId}
            onKeyDown={(event) => event.key === "Escape" && cancelRestart()}
            className="mt-2 w-full rounded-2xl border border-line bg-surface p-4 text-left"
          >
            <p id={questionId} className="text-[15px] font-semibold">
              Sair sem copiar o link?
            </p>
            <p className="mt-1 text-sm leading-snug text-muted">Só este link abre a flor. Sem ele, ninguém vai conseguir vê-la.</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={cancelRestart} autoFocus className={cn(GHOST_BUTTON, "min-h-11 px-4 text-[15px]")}>
                Voltar ao link
              </button>
              <button type="button" onClick={onRestart} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-ink px-4 text-[15px] font-semibold text-bg">
                Criar outra
              </button>
            </div>
          </div>
        )}
        <DeleteGift id={id} token={deleteToken} onDeleted={() => setDeleted(true)} className="mt-2 self-center lg:self-start" />
      </div>
    </div>
  );
};

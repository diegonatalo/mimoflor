"use client";

import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type FormEvent } from "react";
import { Flower } from "@/components/flower";
import { ArrowIcon } from "@/components/icons";
import { INPUT, PRIMARY_BUTTON } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Draft } from "@/lib/creator";
import { PICKER, ROSE_COLORS, ROSE_KINDS, hasColor, type FlowerKind } from "@/lib/flowers";
import { GIFT_LIMITS } from "@/lib/gift";

const SWATCH: Record<Draft["color"], string> = {
  red: "radial-gradient(circle at 35% 30%, #FF9DB0, #B3123A 72%)",
  blue: "radial-gradient(circle at 35% 30%, #BCD6FF, #2350C8 72%)",
};

type TextField = HTMLInputElement | HTMLTextAreaElement;

/** O `maxLength` corta o fim do que é colado sem dizer nada: aqui a tela fica sabendo que cortou. */
const usePasteCut = (limit: number) => {
  const [cut, setCut] = useState(false);
  return {
    cut,
    onPaste: (event: ClipboardEvent<TextField>) => {
      const { value, selectionStart, selectionEnd, readOnly } = event.currentTarget;
      if (readOnly) return;
      // o campo conta cada quebra de linha como um caractere; espaço que sobra no fim não faz falta
      const pasted = event.clipboardData.getData("text").replace(/\r\n/g, "\n").trimEnd();
      const replaced = (selectionEnd ?? 0) - (selectionStart ?? 0);
      setCut(value.length - replaced + pasted.length > limit);
    },
    /** qualquer outra mudança no texto tira o aviso */
    onEdit: (event: ChangeEvent<TextField>) => {
      if ((event.nativeEvent as InputEvent).inputType !== "insertFromPaste") setCut(false);
    },
  };
};

/** Região sempre na tela (vazia, sem ocupar lugar), para o leitor de tela anunciar o aviso. */
const PasteNotice = ({ cut, limit }: { cut: boolean; limit: number }) => (
  <p role="status" className={cut ? "text-sm text-accent" : "sr-only"}>
    {cut && `O texto colado não coube inteiro: o limite é de ${limit} caracteres, e o fim dele ficou de fora.`}
  </p>
);

type FlowerFormProps = {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  onSubmit: () => void;
  sending: boolean;
  error: string | null;
  /**
   * Só quando a pessoa voltou para mudar uma flor já enviada: se a versão anterior
   * é apagada ao enviar esta. `undefined` esconde a opção.
   */
  replacePrevious?: boolean;
  onReplacePreviousChange?: (replace: boolean) => void;
  /**
   * Leva o foco à flor marcada ao montar. Para quando a pessoa volta do painel de envio
   * ("Mudar a flor", "Criar outra flor"): o botão que tinha o foco sumiu.
   */
  focusOnMount?: boolean;
};

/**
 * Escolha da flor, para quem é e o bilhete surpresa.
 *
 * Durante o envio o botão fica `aria-disabled` (não `disabled`): assim ele mantém o foco, e
 * a pessoa pode tentar de novo ali mesmo se der erro. O envio repetido é ignorado.
 */
export const FlowerForm = ({ draft, onChange, onSubmit, sending, error, replacePrevious, onReplacePreviousChange, focusOnMount }: FlowerFormProps) => {
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (focusOnMount) formRef.current?.querySelector<HTMLInputElement>("input[type=radio]:checked")?.focus();
    // só ao montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // ids por instância: com cacheComponents a tela escondida continua no DOM
  const id = useId();
  const ids = { flower: `${id}-flor`, kind: `${id}-tipo`, color: `${id}-cor`, to: `${id}-para`, note: `${id}-bilhete`, hint: `${id}-bilhete-dica`, replace: `${id}-substituir`, replaceHint: `${id}-substituir-dica` };
  // Quem escolhe ou escreve antes de a página terminar de carregar mexe em campos que o React ainda
  // não acompanha, e a escolha sumiria na primeira mudança. Ao carregar, ela passa para o rascunho.
  const adopt = useEffectEvent((form: HTMLFormElement) => {
    const data = new FormData(form);
    const text = (id: string) => form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${CSS.escape(id)}`)?.value ?? "";
    onChange({
      picker: PICKER.find((item) => item.id === data.get(ids.flower))?.id ?? draft.picker,
      roseKind: ROSE_KINDS.find((kind) => kind.id === data.get(ids.kind))?.id ?? draft.roseKind,
      color: ROSE_COLORS.find((color) => color.id === data.get(ids.color))?.id ?? draft.color,
      to: text(ids.to),
      note: text(ids.note),
    });
  });
  useLayoutEffect(() => {
    if (formRef.current) adopt(formRef.current);
  }, []);
  const toPaste = usePasteCut(GIFT_LIMITS.to);
  const notePaste = usePasteCut(GIFT_LIMITS.note);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!sending) onSubmit();
  };
  const thumb = (id: (typeof PICKER)[number]["id"]): FlowerKind => (id === "rose" ? draft.roseKind : id);

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      className="flex w-full max-w-md flex-col gap-3 rounded-[28px] border border-line bg-surface p-4 shadow-soft lg:gap-4 lg:p-6"
    >
      <h1 className="sr-only font-serif text-[32px] font-medium leading-tight tracking-[-0.015em] lg:not-sr-only">
        Escolha uma flor para alguém
      </h1>
      <p className="hidden text-[15px] leading-relaxed text-muted lg:block">Ela vai nascer na tela de quem receber o link.</p>

      <fieldset>
        <legend className="sr-only">Escolha uma flor</legend>
        <div className="grid grid-cols-3 gap-1.5 min-[430px]:grid-cols-5">
          {PICKER.map((item) => (
            <label
              key={item.id}
              className={cn(
                "relative flex min-h-[76px] cursor-pointer flex-col items-center gap-1 rounded-2xl border-[1.5px] px-0.5 py-2 text-xs font-semibold tracking-[-0.01em] text-ink sm:text-[13px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                draft.picker === item.id ? "border-accent bg-accent-soft" : "border-line bg-surface hover:bg-surface-2",
              )}
            >
              <input
                type="radio"
                name={ids.flower}
                value={item.id}
                checked={draft.picker === item.id}
                onChange={() => onChange({ picker: item.id })}
                className="absolute inset-0 m-0 cursor-pointer appearance-none opacity-0"
              />
              <Flower flower={{ kind: thumb(item.id), color: hasColor(thumb(item.id)) ? draft.color : "red" }} size={36} still decorative className="pointer-events-none" />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      {(draft.picker === "rose" || draft.picker === "bouquet") && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {draft.picker === "bouquet" && (
            <p className="text-sm font-semibold text-muted" aria-hidden="true">
              Cor das rosas
            </p>
          )}
          {draft.picker === "rose" && (
            <fieldset className="flex rounded-full bg-surface-2 p-1">
              <legend className="sr-only">Tipo de rosa</legend>
              {ROSE_KINDS.map((kind) => (
                <label
                  key={kind.id}
                  className={cn(
                    "relative flex min-h-10 cursor-pointer items-center rounded-full px-3 text-sm font-semibold sm:px-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                    draft.roseKind === kind.id ? "bg-ink text-bg" : "text-ink",
                  )}
                >
                  <input
                    type="radio"
                    name={ids.kind}
                    value={kind.id}
                    checked={draft.roseKind === kind.id}
                    onChange={() => onChange({ roseKind: kind.id })}
                    className="absolute inset-0 m-0 cursor-pointer appearance-none opacity-0"
                  />
                  {kind.label}
                </label>
              ))}
            </fieldset>
          )}
          <fieldset className="flex gap-1.5">
            <legend className="sr-only">{draft.picker === "bouquet" ? "Cor das rosas do buquê" : "Cor da rosa"}</legend>
            {ROSE_COLORS.map((color) => (
              <label
                key={color.id}
                title={color.label}
                className={cn(
                  "relative grid size-11 cursor-pointer place-items-center rounded-full border-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                  draft.color === color.id ? "border-ink" : "border-transparent",
                )}
              >
                <input
                  type="radio"
                  name={ids.color}
                  value={color.id}
                  checked={draft.color === color.id}
                  onChange={() => onChange({ color: color.id })}
                  className="absolute inset-0 m-0 cursor-pointer appearance-none opacity-0"
                />
                <span className="sr-only">{color.label}</span>
                <span aria-hidden="true" className="size-[30px] rounded-full" style={{ background: SWATCH[color.id] }} />
              </label>
            ))}
          </fieldset>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.to} className="text-[13px] font-semibold tracking-[0.02em] text-muted">
          Para
        </label>
        <input
          id={ids.to}
          type="text"
          value={draft.to}
          onChange={(event) => {
            toPaste.onEdit(event);
            onChange({ to: event.target.value });
          }}
          onPaste={toPaste.onPaste}
          readOnly={sending}
          maxLength={GIFT_LIMITS.to}
          placeholder="Nome de quem vai receber"
          autoComplete="off"
          className={INPUT}
        />
        <PasteNotice cut={toPaste.cut} limit={GIFT_LIMITS.to} />
      </div>

      <div className="flex flex-col gap-2 rounded-[18px] bg-surface-2 p-3 pl-3.5">
        <div>
          <label htmlFor={ids.note} className="text-[15px] font-semibold">
            Bilhete surpresa
          </label>
          <p id={ids.hint} className="mt-0.5 text-[13px] leading-snug text-muted">
            Aparece depois que a flor abrir · {draft.note.length}/{GIFT_LIMITS.note}
          </p>
        </div>
        <textarea
          id={ids.note}
          aria-describedby={ids.hint}
          rows={3}
          value={draft.note}
          onChange={(event) => {
            notePaste.onEdit(event);
            onChange({ note: event.target.value });
          }}
          onPaste={notePaste.onPaste}
          readOnly={sending}
          maxLength={GIFT_LIMITS.note}
          placeholder="Escreva o que você quer que a pessoa leia depois da flor (opcional)"
          className={cn(INPUT, "resize-none bg-surface font-serif leading-normal")}
        />
        <PasteNotice cut={notePaste.cut} limit={GIFT_LIMITS.note} />
      </div>

      {replacePrevious !== undefined && (
        <div className="flex items-start gap-2.5 rounded-[18px] border border-line p-3 pl-3.5">
          <input
            id={ids.replace}
            type="checkbox"
            checked={replacePrevious}
            onChange={(event) => onReplacePreviousChange?.(event.target.checked)}
            aria-describedby={ids.replaceHint}
            className="mt-0.5 size-5 shrink-0 cursor-pointer accent-accent"
          />
          <div>
            <label htmlFor={ids.replace} className="cursor-pointer text-[15px] font-semibold">
              Apagar a versão anterior ao enviar
            </label>
            <p id={ids.replaceHint} className="mt-0.5 text-[13px] leading-snug text-muted">
              {replacePrevious
                ? "O link que você já tinha para de funcionar e só o novo abre a flor."
                : "O link anterior continua funcionando, com a flor antiga, até vencer."}
            </p>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-[14px] bg-accent-soft px-3.5 py-2.5 text-sm font-medium text-ink">
          {error}
        </p>
      )}

      <button type="submit" aria-disabled={sending} className={cn(PRIMARY_BUTTON, "w-full")}>
        {sending ? "Guardando a flor…" : "Enviar flor"}
        {!sending && <ArrowIcon />}
      </button>
    </form>
  );
};

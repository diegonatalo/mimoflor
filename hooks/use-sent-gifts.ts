import { useSyncExternalStore } from "react";
import { addSentGift, parseSentGifts, removeSentGift, type SentGifts } from "@/lib/sent-gifts";
import { SENT_GIFTS_KEY } from "@/lib/storage-keys";

/*
 * As flores enviadas deste navegador (código e token de exclusão), no localStorage.
 * Quem enviou consegue apagar a flor depois, abrindo o próprio link aqui.
 */

const CHANGE = "mimoflor:sent-gifts-change";

const read = (): SentGifts => {
  try {
    return parseSentGifts(localStorage.getItem(SENT_GIFTS_KEY), Date.now());
  } catch {
    return {};
  }
};

const write = (gifts: SentGifts) => {
  try {
    localStorage.setItem(SENT_GIFTS_KEY, JSON.stringify(gifts));
  } catch {
    // navegador sem espaço ou em modo restrito: a flor só não fica lembrada aqui
  }
  window.dispatchEvent(new Event(CHANGE));
};

/** Lembra a flor recém-criada (e tira as vencidas). */
export const rememberSentGift = (id: string, token: string) => write(addSentGift(read(), id, token, Date.now()));

/** Esquece a flor apagada. */
export const forgetSentGift = (id: string) => write(removeSentGift(read(), id));

const subscribe = (onChange: () => void) => {
  const onStorage = (event: StorageEvent) => {
    if (event.key === SENT_GIFTS_KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE, onChange);
  };
};

/** O token de exclusão da flor, se foi este navegador que a enviou. */
export const useDeleteToken = (id: string) =>
  useSyncExternalStore(
    subscribe,
    () => read()[id]?.token ?? null,
    () => null,
  );

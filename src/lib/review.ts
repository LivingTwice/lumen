// Révision en contexte : un mot en apprentissage revient dans la phrase où on l'a
// rencontré. Rien de nouveau en base : l'échéance se déduit du niveau du mot et de sa
// dernière mise à jour, et voyage donc avec la sauvegarde et la synchronisation.
import { create } from "zustand";
import { api } from "./api";
import { tokenize } from "./tokenize";
import type { LangCode, Status, Term } from "./types";

/** Jours d'attente avant de revoir un mot, selon son niveau. */
export const WAIT_DAYS: Record<1 | 2 | 3, number> = { 1: 1, 2: 3, 3: 8 };
/** Une séance courte se finit : vingt mots au plus. */
export const SESSION = 20;

const DAY = 86400;

/** Retard d'un mot sur son échéance, en jours (négatif : pas encore dû). */
export function lateBy(w: Term, now = Date.now() / 1000): number {
  const wait = WAIT_DAYS[w.status as 1 | 2 | 3];
  // quelques heures d'avance : un mot vu hier soir se revoit ce matin
  return wait ? (now - w.updated_at) / DAY - wait + 0.35 : -Infinity;
}

/** Niveau suivant : su, il monte d'un cran ; oublié, il repart du premier. */
export function nextStatus(s: Status, knew: boolean): Status {
  return knew ? (Math.min(4, s + 1) as Status) : 1;
}

export interface Card {
  term: Term;
  /** phrase du contexte, coupée autour du mot (`hit` vide : mot introuvable, on montre le mot seul) */
  before: string;
  hit: string;
  after: string;
  /** sens : lire le mot et retrouver son sens ; trou : retrouver le mot ; écrire : le taper */
  mode: "sense" | "gap" | "type";
}

/** Coupe la phrase autour du mot ou de l'expression, sans distinguer la casse. */
export function splitContext(w: Term, lang: LangCode): Pick<Card, "before" | "hit" | "after"> {
  const text = w.context.trim();
  if (text) {
    const toks = tokenize(text, lang).filter((x) => x.w);
    const keys = w.term.split(" ");
    for (let i = 0; i + keys.length <= toks.length; i++) {
      if (keys.every((k, j) => toks[i + j].k === k)) {
        const a = toks[i].s;
        const b = toks[i + keys.length - 1].e;
        return { before: text.slice(0, a), hit: text.slice(a, b), after: text.slice(b) };
      }
    }
    const at = text.toLowerCase().indexOf(w.term.toLowerCase());
    if (at >= 0) return { before: text.slice(0, at), hit: text.slice(at, at + w.term.length), after: text.slice(at + w.term.length) };
  }
  return { before: "", hit: w.term, after: "" };
}

export function cardOf(w: Term, lang: LangCode): Card {
  const cut = splitContext(w, lang);
  const alone = !cut.before.trim() && !cut.after.trim();
  // au niveau 1 on reconnaît le mot ; au 2 on le retrouve ; au 3 on l'écrit
  const mode = w.status === 1 || alone ? "sense" : w.status === 3 && lang !== "ja" && lang !== "zh" ? "type" : "gap";
  return { term: w, ...cut, mode };
}

/** Réponse tapée : la casse, les accents oubliés et les espaces ne comptent pas. */
export function sameAnswer(a: string, b: string): boolean {
  const flat = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "'").trim().toLowerCase();
  return flat(a) === flat(b);
}

interface ReviewStore {
  lang: LangCode | null;
  /** mots à revoir aujourd'hui, du plus en retard au moins */
  due: Term[];
  /** les suivants, dans l'ordre de leur échéance */
  later: Term[];
  loaded: boolean;
  load(lang: LangCode): Promise<void>;
}

export const useReview = create<ReviewStore>((set) => ({
  lang: null,
  due: [],
  later: [],
  loaded: false,
  async load(lang) {
    try {
      const { items } = await api().termsList({ lang, filter: "learning", search: "", limit: 4000, offset: 0 });
      const now = Date.now() / 1000;
      const ready = items.filter((w) => w.translation.trim() && w.status >= 1 && w.status <= 3).sort((a, b) => lateBy(b, now) - lateBy(a, now));
      const n = ready.findIndex((w) => lateBy(w, now) < 0);
      const cut = n < 0 ? ready.length : n;
      set({ lang, due: ready.slice(0, cut), later: ready.slice(cut), loaded: true });
    } catch {
      set({ lang, due: [], later: [], loaded: true });
    }
  },
}));

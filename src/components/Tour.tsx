import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { isEn, t } from "../lib/i18n";
import { useSearch } from "../lib/search";
import { formatBytes, useApp, type View, useLang } from "../lib/store";
import type { LangCode } from "../lib/types";
import { EASE } from "./ui";

/* La visite guidée : après l'accueil, dans la première leçon. Un voile couvre l'application,
   une ouverture montre ce dont on parle, une carte l'explique à côté. Une scène, au milieu,
   montre ce que l'IA ajoute au dictionnaire. Les dernières étapes quittent la leçon pour
   Découvrir, l'import et la ville, puis la visite y revient. */

type Side = "left" | "right" | "top" | "bottom";

interface Step {
  id: "page" | "word" | "panel" | "why" | "status" | "finish" | "player" | "display" | "chat" | "discover" | "import" | "town";
  /** vue où se passe l'étape (la leçon si rien n'est dit) : la visite s'y rend */
  view?: View;
  /** élément éclairé ("word" : un mot nouveau de la page) ; sans cible, une scène au milieu */
  target?: string;
  side?: Side[];
  pad?: number;
  radius?: number;
  /** il faut toucher l'élément éclairé pour continuer */
  wait?: boolean;
  /** l'élément éclairé reste utilisable */
  pass?: boolean;
  /** l'amener à l'écran (bas du panneau du mot) */
  scroll?: boolean;
  /** le panneau montre le mot de l'étape « word » (passé sans le toucher, ou leçon rouverte en revenant en arrière) */
  word?: boolean;
  scene?: "why";
}

const STEPS: Step[] = [
  { id: "page", target: '[data-tour="page"]', side: ["right", "left", "bottom", "top"], pad: 16, radius: 18 },
  { id: "word", target: "word", side: ["bottom", "top", "right", "left"], pad: 7, radius: 10, wait: true },
  { id: "panel", target: '[data-tour="panel"]', side: ["left"], pad: -8, radius: 18, word: true },
  { id: "why", scene: "why" },
  { id: "status", target: '[data-tour="status"]', side: ["left"], pad: 8, radius: 14, pass: true, scroll: true, word: true },
  { id: "finish", target: '[data-tour="finish"]', side: ["top", "left", "right"], pad: 8, radius: 16 },
  { id: "player", target: '[data-tour="player"]', side: ["top"], pad: 8, radius: 18, pass: true },
  { id: "display", target: '[data-tour="display"]', side: ["bottom", "left"], pad: 6, radius: 12 },
  { id: "chat", target: '[data-tour="chat-tab"]', side: ["bottom", "left"], pad: 6, radius: 12 },
  { id: "discover", view: "discover", target: '[data-tour="search"]', side: ["bottom", "top"], pad: 10, radius: 20 },
  { id: "import", view: "discover", target: '[data-tour="import"]', side: ["bottom", "top"], pad: 6, radius: 14 },
  { id: "town", view: "home", target: '[data-tour="town"]', side: ["right", "bottom"], pad: 16, radius: 20 },
];

const viewOf = (s: Step): View => s.view ?? "reader";

/** Montre la vue de l'étape : la leçon de la visite (toujours ouverte dans le store), Découvrir ou l'accueil. */
function show(view: View) {
  const app = useApp.getState();
  if (app.view === view) return;
  // une recherche restée ouverte cacherait ce que la visite montre dans Découvrir
  if (view === "discover" && useSearch.getState().query) useSearch.getState().clear();
  app.go(view);
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function visible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
}

/** Un mot nouveau à toucher : de quatre lettres au moins, en minuscules (pas un nom propre), en haut de la page. */
function pickWord(page: Element): HTMLElement | null {
  const words = [...page.querySelectorAll<HTMLElement>(".w.s0")].filter(visible);
  const text = (w: HTMLElement) => w.textContent ?? "";
  const long = (w: HTMLElement) => text(w).length >= 4;
  const common = (w: HTMLElement) => /^\p{L}{4,}$/u.test(text(w)) && text(w)[0] === text(w)[0].toLowerCase();
  return words.find(common) ?? words.find(long) ?? words[0] ?? null;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Place la carte à côté de la lumière, du premier côté où elle tient. */
function placeCard(h: Box, vw: number, vh: number, cw: number, ch: number, sides: Side[]): { x: number; y: number } {
  const gap = 18;
  const m = 16;
  const fits: Record<Side, boolean> = {
    right: vw - (h.x + h.w) - gap - cw >= m,
    left: h.x - gap - cw >= m,
    bottom: vh - (h.y + h.h) - gap - ch >= m,
    top: h.y - gap - ch >= m,
  };
  const side = [...sides, "right", "left", "bottom", "top"].find((x) => fits[x as Side]) as Side | undefined;
  const cy = clamp(h.y + h.h / 2 - ch / 2, m, vh - ch - m);
  const cx = clamp(h.x + h.w / 2 - cw / 2, m, vw - cw - m);
  if (side === "right") return { x: h.x + h.w + gap, y: cy };
  if (side === "left") return { x: h.x - gap - cw, y: cy };
  if (side === "bottom") return { x: cx, y: h.y + h.h + gap };
  if (side === "top") return { x: cx, y: h.y - gap - ch };
  // nulle part : en bas à droite, par-dessus
  return { x: vw - cw - m * 2, y: vh - ch - m * 2 };
}

/** Le modèle de traduction choisi : prêt, en téléchargement, ou à installer. */
function useLlm() {
  const models = useApp((s) => s.models);
  const chosen = useApp((s) => s.settings.llm_model);
  const downloads = useApp((s) => s.downloads);
  const ready = models.find((m) => m.kind === "llm" && m.installed && m.id === chosen) ?? models.find((m) => m.kind === "llm" && m.installed);
  const m = ready ?? models.find((x) => x.id === chosen) ?? models.find((x) => x.kind === "llm");
  const dl = m && !ready ? downloads[m.id] : undefined;
  return { m, ready: !!ready, dl: dl && !dl.error ? dl : undefined };
}

export function Tour() {
  const step = useApp((s) => s.tour);
  return <AnimatePresence>{step !== null && STEPS[step] && <TourLayer key="tour" step={step} />}</AnimatePresence>;
}

function TourLayer({ step }: { step: number }) {
  const s = STEPS[step];
  const setStep = useApp((x) => x.setTourStep);
  const endTour = useApp((x) => x.endTour);
  const still = !!useReducedMotion();
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [rect, setRect] = useState<Box | null>(null);
  // "wait" : on cherche encore l'élément ; "ok" : éclairé ; "none" : introuvable, carte au milieu.
  // L'état vaut pour une étape : à l'étape suivante, on recommence à chercher dès le premier rendu.
  const [found, setFound] = useState<{ step: number; status: "wait" | "ok" | "none" }>({ step, status: "wait" });
  const status = found.step === step ? found.status : s.target ? "wait" : "none";
  const [shown, setShown] = useState(false);
  const [ch, setCh] = useState(220);
  const elRef = useRef<HTMLElement | null>(null);
  const wordRef = useRef<string | null>(null);
  // vue de l'étape d'où l'on vient : en changer replie la lumière le temps que la nouvelle vue s'affiche
  const fromView = useRef(viewOf(s));

  const find = useCallback((): HTMLElement | null => {
    if (!s.target) return null;
    if (s.target === "word") {
      const page = document.querySelector('[data-tour="page"]');
      if (!page) return null;
      if (wordRef.current) {
        const el = page.querySelector<HTMLElement>(`.w[data-i="${wordRef.current}"]`);
        if (el && visible(el)) return el;
      }
      const el = pickWord(page);
      wordRef.current = el?.dataset.i ?? null;
      return el;
    }
    // le premier visible (« Terminer la page » existe dans les deux mises en page)
    for (const el of document.querySelectorAll<HTMLElement>(s.target)) if (visible(el)) return el;
    return null;
  }, [s]);

  // suit l'élément éclairé à chaque image : la page se compose, le panneau glisse, la fenêtre change
  useEffect(() => {
    // une scène au milieu, ou une autre vue : la lumière se replie, et repartira du centre vers l'élément suivant
    const moved = fromView.current !== viewOf(s);
    if (!s.target || moved) setRect(null);
    let raf = 0;
    let seen = performance.now();
    let scrolled = false;
    let asked = -Infinity;
    // la première leçon, ou une autre vue, peut mettre un moment à s'ouvrir
    const grace = step === 0 || moved ? 5000 : 1200;
    const tick = () => {
      const now = performance.now();
      // le panneau doit montrer le mot de la visite : le lecteur le sélectionne s'il n'a rien de sélectionné
      if (s.word && wordRef.current !== null && now - asked > 600 && !document.querySelector('[data-tour="status"]')) {
        asked = now;
        window.dispatchEvent(new CustomEvent("lumen:tour-word", { detail: Number(wordRef.current) }));
      }
      const el = find();
      elRef.current = el;
      if (el) {
        if (s.scroll && !scrolled) {
          scrolled = true;
          el.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
        }
        const r = el.getBoundingClientRect();
        const next = { x: r.left, y: r.top, w: r.width, h: r.height };
        setRect((p) => (p && Math.abs(p.x - next.x) < 0.5 && Math.abs(p.y - next.y) < 0.5 && Math.abs(p.w - next.w) < 0.5 && Math.abs(p.h - next.h) < 0.5 ? p : next));
        setFound((f) => (f.step === step && f.status === "ok" ? f : { step, status: "ok" }));
        seen = now;
      } else if (s.target && now - seen > grace) setFound((f) => (f.step === step && f.status === "none" ? f : { step, status: "none" }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step, s, find, still]);

  useEffect(() => {
    if (status !== "wait") setShown(true);
  }, [status]);

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // hauteur de la carte (une nouvelle à chaque étape), pour la placer à côté de la lumière
  const ro = useRef<ResizeObserver | null>(null);
  const cardRef = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    ro.current = null;
    if (!el) return;
    setCh(el.offsetHeight);
    ro.current = new ResizeObserver(() => setCh(el.offsetHeight));
    ro.current.observe(el);
  }, []);

  const go = useCallback(
    (n: number) => {
      // la lecture à voix haute lancée pendant la visite s'arrête à l'étape suivante
      if (s.id === "player") window.dispatchEvent(new Event("lumen:pause"));
      if (n >= STEPS.length) {
        show("reader");
        endTour();
      } else if (n >= 0) {
        fromView.current = viewOf(s);
        show(viewOf(STEPS[n]));
        setStep(n);
      }
    },
    [s, endTour, setStep],
  );
  // la visite finit toujours dans la leçon où elle a commencé
  const quit = useCallback(() => {
    window.dispatchEvent(new Event("lumen:pause"));
    show("reader");
    endTour();
  }, [endTour]);

  // pendant qu'on cherche l'élément suivant, la lumière reste sur le précédent (pas de retour au centre)
  const lit = status !== "none" && !!rect && !s.scene;
  const waiting = !!s.wait && status === "ok" && lit;

  // le mot éclairé, une fois touché, mène à l'étape suivante
  useEffect(() => {
    if (!waiting) return;
    let timer = 0;
    const onUp = (e: PointerEvent) => {
      const el = elRef.current;
      if (el && e.target instanceof Node && el.contains(e.target)) timer = window.setTimeout(() => go(step + 1), 650);
    };
    window.addEventListener("pointerup", onUp, true);
    return () => {
      window.removeEventListener("pointerup", onUp, true);
      window.clearTimeout(timer);
    };
  }, [waiting, step, go]);

  // la visite est modale : le lecteur derrière n'entend pas le clavier
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) return;
      e.stopPropagation();
      const onButton = !!(e.target as HTMLElement).closest?.("button");
      if (e.key === "Escape") {
        e.preventDefault();
        quit();
      } else if ((e.key === "ArrowRight" || (e.key === "Enter" && !onButton)) && !waiting) {
        e.preventDefault();
        go(step + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(step - 1);
      } else if (e.key === " " && !onButton) e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [go, quit, step, waiting]);

  const pad = s.pad ?? 8;
  const hole = lit && rect ? { x: rect.x - pad, y: rect.y - pad, w: rect.w + 2 * pad, h: rect.h + 2 * pad } : null;
  const centered = !hole;
  const last = step === STEPS.length - 1;
  const cw = Math.min(centered && s.scene ? 560 : 336, vp.w - 32);
  const pos = hole ? placeCard(hole, vp.w, vp.h, cw, ch, s.side ?? ["right"]) : { x: (vp.w - cw) / 2, y: Math.max(16, (vp.h - ch) / 2) };
  const open = (s.pass || s.wait) && hole;
  const glide = { duration: still ? 0 : 0.42, ease: EASE };

  return (
    <motion.div className="tour" initial={{ opacity: 0 }} animate={{ opacity: shown ? 1 : 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.24 }}>
      {/* la lumière : un trou dans le voile, qui glisse d'un élément à l'autre */}
      <motion.div
        className={`tour-hole ${waiting ? "wait" : ""}`}
        initial={false}
        animate={
          hole
            ? { x: hole.x, y: hole.y, width: hole.w, height: hole.h, borderRadius: s.radius ?? 14 }
            : { x: vp.w / 2, y: vp.h / 2, width: 0, height: 0, borderRadius: 40 }
        }
        transition={glide}
      >
        <span className={`tour-ring ${hole ? "on" : ""}`} />
      </motion.div>
      <motion.div className="tour-dim" animate={{ opacity: centered && shown ? 1 : 0 }} transition={{ duration: 0.24 }} />

      {/* ce qui n'est pas éclairé ne se touche pas */}
      {open ? (
        <>
          <div className="tour-block" style={{ left: 0, top: 0, width: vp.w, height: Math.max(0, hole.y) }} />
          <div className="tour-block" style={{ left: 0, top: hole.y + hole.h, width: vp.w, height: Math.max(0, vp.h - hole.y - hole.h) }} />
          <div className="tour-block" style={{ left: 0, top: hole.y, width: Math.max(0, hole.x), height: hole.h }} />
          <div className="tour-block" style={{ left: hole.x + hole.w, top: hole.y, width: Math.max(0, vp.w - hole.x - hole.w), height: hole.h }} />
        </>
      ) : (
        <div className="tour-block" style={{ inset: 0 }} />
      )}

      <AnimatePresence mode="wait">
        {status !== "wait" && (
          <motion.div
            key={step}
            ref={cardRef}
            className={`tour-card ${centered && s.scene ? "scene" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={t("Visite guidée", "Guided tour")}
            style={{ left: pos.x, top: pos.y, width: cw }}
            initial={still ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE, delay: step === 0 ? 0.4 : 0.1 }}
          >
            {centered && s.scene === "why" && <SceneWhy still={still} />}
            <StepText step={s} found={status === "ok"} />
            <div className="tour-foot">
              <span className="tour-panes" role="img" aria-label={t(`Étape ${step + 1} sur ${STEPS.length}`, `Step ${step + 1} of ${STEPS.length}`)}>
                {STEPS.map((_, i) => (
                  <i key={i} className={i <= step ? "on" : ""} />
                ))}
              </span>
              {!last && (
                <button className="tour-skip" onClick={quit}>
                  {t("Quitter", "Quit")}
                </button>
              )}
              {waiting ? (
                <button className="btn sm soft" onClick={() => go(step + 1)}>
                  {t("Passer", "Skip")}
                </button>
              ) : (
                <button className="btn sm primary" onClick={() => go(step + 1)} autoFocus>
                  {last ? t("Commencer à lire", "Start reading") : t("Suivant", "Next")}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** Titre et texte de chaque étape ; certains disent l'état réel de ce Mac. */
function StepText({ step, found }: { step: Step; found: boolean }) {
  const { m, ready, dl } = useLlm();
  const download = useApp((s) => s.download);
  const goal = Number(useApp((s) => s.settings.daily_goal)) || 10;
  const name = m?.name ?? "Qwen3.5";

  const texts: Record<Step["id"], [string, string]> = {
    page: [t("La couleur dit ce que vous savez", "Color shows what you know"), ""],
    word: found
      ? [t("Touchez ce mot", "Tap this word"), t("Il est bleu : vous ne l'avez jamais rencontré", "It's blue: you've never met it")]
      : [t("Touchez un mot bleu", "Tap a blue word"), t("Son sens s'affiche à droite", "Its meaning appears on the right")],
    panel: [
      t("Son sens dans cette phrase", "Its meaning in this sentence"),
      ready || !m
        ? t("Le dictionnaire, puis l'IA. Pour une expression, glissez sur plusieurs mots.", "The dictionary, then the AI. For a phrase, drag across several words.")
        : t("Le dictionnaire répond déjà, l'IA suivra quand son modèle sera là. Pour une expression, glissez sur plusieurs mots.", "The dictionary already answers, the AI follows once its model is here. For a phrase, drag across several words."),
    ],
    why: [t("Le dictionnaire donne tous les sens, l'IA choisit le bon", "The dictionary gives every meaning, the AI picks the right one"), t("Elle travaille sur ce Mac, sans Internet.", "It works on this Mac, offline.")],
    status: [t("Où en êtes-vous avec ce mot ?", "How well do you know this word?"), t("De 1 à 3, vous l'apprenez. Connu, sa fenêtre s'allume.", "From 1 to 3, you're learning it. Known, its window lights up.")],
    finish: [t("Terminez la page", "Finish the page"), t("Les mots bleus restants deviennent connus : vous les avez compris sans aide.", "The remaining blue words become known: you understood them without help.")],
    player: [t("Écoutez en lisant", "Listen as you read"), t("La lanterne suit chaque mot prononcé", "The lantern follows every spoken word")],
    display: [t("Votre page", "Your page"), t("Police, taille, couleur, et la place du panneau du mot", "Font, size, color, and where the word panel sits")],
    chat: [t("Une question sur le texte ?", "A question about the text?"), t("Demandez-la ici. Écrivez dans la langue, vos fautes sont corrigées.", "Ask it here. Write in the language, your mistakes are corrected.")],
    discover: [t("Trouvez votre prochaine leçon", "Find your next lesson"), t("Vidéos, chansons, podcasts et articles à votre niveau. Cherchez, ou collez un lien.", "Videos, songs, podcasts and articles at your level. Search, or paste a link.")],
    import: [t("Ou apportez la vôtre", "Or bring your own"), t("Un livre, un PDF, un fichier audio, une vidéo. Déposer un fichier dans la fenêtre suffit.", "A book, a PDF, an audio file, a video. Dropping a file on the window is enough.")],
    town: [t("Votre ville", "Your town"), t(`Chaque mot connu allume une fenêtre. ${goal} minutes de lecture par jour allument le phare.`, `Every known word lights a window. ${goal} minutes of reading a day light the lighthouse.`)],
  };
  const [title, body] = texts[step.id];

  const modelState: ReactNode = ready || !m ? null : dl ? (
    <div className="tour-model">
      <span>
        {t(`${name} arrive`, `${name} is on its way`)}
        <span className="num">
          {formatBytes(dl.received)} / {formatBytes(dl.total)}
        </span>
      </span>
      <div className="bar">
        <i style={{ width: `${(dl.received / Math.max(1, dl.total)) * 100}%` }} />
      </div>
    </div>
  ) : (
    <button className="btn sm soft" onClick={() => void download(m.id)}>
      {t(`Télécharger ${name} (${formatBytes(m.size)})`, `Download ${name} (${formatBytes(m.size)})`)}
    </button>
  );

  return (
    <div className="tour-text">
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {step.id === "page" && (
        <ul className="tour-legend">
          <li>
            <span className="g-w s0">{t("bleu", "blue")}</span> {t("nouveau", "new")}
          </li>
          <li>
            <span className="g-w s1">{t("jaune", "yellow")}</span> {t("à l'étude", "learning")}
          </li>
          <li>
            <span className="g-w s4">{t("sans couleur", "plain")}</span> {t("connu", "known")}
          </li>
        </ul>
      )}
      {step.id === "why" && modelState}
    </div>
  );
}

// ---------- la scène ----------

interface Why {
  text: string;
  word: string;
  senses: { fr: string[]; en: string[] };
  pick: number;
  ctx: { fr: string; en: string };
}

/** Un mot à plusieurs sens, dans la langue étudiée si possible. */
const WHY: Partial<Record<LangCode, Why>> = {
  it: {
    text: "Il gatto entra piano nella stanza.",
    word: "piano",
    senses: { fr: ["piano (l'instrument)", "étage", "plan, projet", "doucement"], en: ["piano (the instrument)", "floor, storey", "plan, project", "softly, slowly"] },
    pick: 3,
    ctx: { fr: "doucement", en: "softly" },
  },
  es: {
    text: "Hoy hace un tiempo precioso.",
    word: "tiempo",
    senses: { fr: ["temps (qui passe)", "temps (qu'il fait)", "époque", "mi-temps"], en: ["time", "weather", "era", "half (of a match)"] },
    pick: 1,
    ctx: { fr: "le temps qu'il fait", en: "the weather" },
  },
  de: {
    text: "Die Bank ist heute geschlossen.",
    word: "Bank",
    senses: { fr: ["banc", "banque", "banc de sable"], en: ["bench", "bank", "sandbank"] },
    pick: 1,
    ctx: { fr: "la banque", en: "the bank" },
  },
  pt: {
    text: "O banco fecha às cinco.",
    word: "banco",
    senses: { fr: ["banc", "banque", "tabouret"], en: ["bench", "bank", "stool"] },
    pick: 1,
    ctx: { fr: "la banque", en: "the bank" },
  },
  ru: {
    text: "Ключ лежит на столе.",
    word: "Ключ",
    senses: { fr: ["clé", "source (d'eau)", "clé (en musique)"], en: ["key", "spring (of water)", "clef"] },
    pick: 0,
    ctx: { fr: "la clé", en: "the key" },
  },
  fr: {
    text: "Le temps passe si vite.",
    word: "temps",
    senses: { fr: ["temps (qui passe)", "temps (qu'il fait)", "temps (grammaire)"], en: ["time", "weather", "tense (grammar)"] },
    pick: 0,
    ctx: { fr: "le temps qui passe", en: "time" },
  },
  en: {
    text: "They sat on the bank of the river.",
    word: "bank",
    senses: { fr: ["banque", "rive", "talus", "réserve"], en: ["financial institution", "riverside", "slope", "store, supply"] },
    pick: 1,
    ctx: { fr: "la rive", en: "the riverside" },
  },
};

/** Le dictionnaire donne tous les sens ; le modèle lit la phrase et choisit le bon. */
function SceneWhy({ still }: { still: boolean }) {
  const lang = useLang();
  const code: LangCode = WHY[lang] ? lang : "it";
  const w = WHY[code]!;
  const senses = isEn() ? w.senses.en : w.senses.fr;
  const ctx = t(w.ctx.fr, w.ctx.en);
  // 0 : la phrase ; 1 : le dictionnaire ; 2 : l'IA écrit ; 3 : le bon sens s'éclaire
  const [phase, setPhase] = useState(still ? 3 : 0);
  const [typed, setTyped] = useState(still ? ctx.length : 0);
  useEffect(() => {
    if (still) return;
    const timers = [window.setTimeout(() => setPhase(1), 450), window.setTimeout(() => setPhase(2), 1900), window.setTimeout(() => setPhase(3), 1900 + ctx.length * 55 + 450)];
    return () => timers.forEach((x) => window.clearTimeout(x));
  }, [still, ctx]);
  useEffect(() => {
    if (phase < 2 || typed >= ctx.length) return;
    const timer = window.setTimeout(() => setTyped((n) => n + 1), 55);
    return () => window.clearTimeout(timer);
  }, [phase, typed, ctx]);
  const [before, after] = [w.text.slice(0, w.text.indexOf(w.word)), w.text.slice(w.text.indexOf(w.word) + w.word.length)];

  return (
    <div className="tour-stage why">
      <p className="tw-line" lang={code}>
        {before}
        <span className="tw-word">{w.word}</span>
        {after}
      </p>
      <div className="tw-cols">
        <div className={`tw-col ${phase >= 1 ? "on" : ""}`}>
          <span className="tw-label">{t("Le dictionnaire", "The dictionary")}</span>
          <ol>
            {senses.map((x, i) => (
              <motion.li
                key={i}
                initial={still ? false : { opacity: 0, x: -8 }}
                animate={phase >= 1 ? { opacity: 1, x: 0 } : { opacity: 0, x: -8 }}
                transition={{ delay: still ? 0 : i * 0.14, duration: 0.4, ease: EASE }}
              >
                <span className={`tw-sense ${phase >= 3 ? (i === w.pick ? "pick" : "dim") : ""}`}>
                  <span className="n">{i + 1}</span>
                  {x}
                </span>
              </motion.li>
            ))}
          </ol>
        </div>
        <div className={`tw-col ai ${phase >= 2 ? "on" : ""}`}>
          <span className="tw-label">{t("L'IA, dans cette phrase", "The AI, in this sentence")}</span>
          <span className={`tw-ctx ${phase === 2 && typed < ctx.length ? "typing" : ""}`}>{ctx.slice(0, typed) || " "}</span>
        </div>
      </div>
    </div>
  );
}

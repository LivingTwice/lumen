import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { Town } from "../components/Town";
import { EASE, Mark } from "../components/ui";
import { api, errorText, isNoModel } from "../lib/api";
import { count, t } from "../lib/i18n";
import { langInfo } from "../lib/langs";
import { useStudyClock } from "../lib/progress";
import { preparePronunciation, pronounce, stopPronunciation } from "../lib/pronounce";
import { cardOf, lateBy, nextStatus, sameAnswer, SESSION, useReview, type Card } from "../lib/review";
import { useApp, useLang } from "../lib/store";
import type { Status, Term } from "../lib/types";

/** Une réponse donnée : ce que le mot valait, ce qu'il vaut maintenant. */
interface Done {
  term: Term;
  knew: boolean;
  to: Status;
}
type Step = "ask" | "shown";

const levelName = (s: number) => (s === 4 ? t("connu", "known") : t(`niveau ${s}`, `level ${s}`));

/**
 * Révision : chaque mot revient dans la phrase où il a été rencontré. Au niveau 1 on
 * retrouve son sens, au 2 le mot qui manque, au 3 on l'écrit. L'apprenant garde la main
 * sur le niveau (touches 1 à 4).
 */
export function Review() {
  const lang = useLang();
  const known = useApp((s) => s.knownCount);
  const settings = useApp((s) => s.settings);
  const go = useApp((s) => s.go);
  const { due, later, loaded, load, lang: ready } = useReview();
  const [queue, setQueue] = useState<Term[] | null>(null);
  const [size, setSize] = useState(0);
  const [done, setDone] = useState<Done[]>([]);
  const [step, setStep] = useState<Step>("ask");
  const [typed, setTyped] = useState("");
  const [turn, setTurn] = useState(0);
  // mots déjà manqués une fois : à leur second passage, ils ne montent pas
  const missed = useRef(new Set<string>());
  const start = useRef(known);
  useStudyClock(lang, false, undefined);

  const begin = useCallback(async () => {
    await load(lang);
    const s = useReview.getState();
    const pool = (s.due.length ? s.due : s.later).slice(0, SESSION);
    missed.current.clear();
    start.current = useApp.getState().knownCount;
    setDone([]);
    setSize(pool.length);
    setQueue(pool);
    setStep("ask");
    setTyped("");
    setTurn((n) => n + 1);
  }, [load, lang]);
  useEffect(() => {
    void begin();
    return () => stopPronunciation();
  }, [begin]);

  const word = queue?.[0];
  const card = useMemo<Card | null>(() => (word ? cardOf(word, lang) : null), [word, lang]);
  const first = !!word && !missed.current.has(word.term);
  const early = !!word && lateBy(word) < 0;
  const right = card?.mode === "type" && sameAnswer(typed, card.hit);

  useEffect(() => {
    if (word) preparePronunciation(word.term, lang);
  }, [word, lang]);

  const say = useCallback(() => word && void pronounce(word.term, lang, settings[`voice_${lang}`]), [word, lang, settings]);

  const show = useCallback(() => {
    if (step !== "ask" || !word) return;
    setStep("shown");
    if (settings.auto_pronounce !== "0") void pronounce(word.term, lang, settings[`voice_${lang}`], true);
  }, [step, word, lang, settings]);

  /** Niveau qu'aura le mot : manqué, il repart du premier ; en avance, il ne monte pas. */
  const target = useCallback((w: Term, knew: boolean): Status => (knew ? (!missed.current.has(w.term) && lateBy(w) >= 0 ? nextStatus(w.status, true) : w.status) : 1), []);

  const answer = useCallback(
    (knew: boolean, level?: Status) => {
      if (!word || !queue) return;
      const again = !knew && !missed.current.has(word.term);
      const to = level ?? target(word, knew);
      void api()
        .termSet({ lang, term: word.term, status: to })
        .then(() => useApp.getState().refreshKnown())
        .catch((e) => useApp.getState().toast(errorText(e), "error"));
      const next = { ...word, status: to, updated_at: Date.now() / 1000 };
      if (again) missed.current.add(word.term);
      else setDone((d) => [...d, { term: next, knew: knew && !missed.current.has(word.term), to }]);
      stopPronunciation();
      // un mot manqué revient une fois, en fin de séance
      setQueue(again ? [...queue.slice(1), next] : queue.slice(1));
      setStep("ask");
      setTyped("");
      setTurn((n) => n + 1);
    },
    [word, queue, lang, target],
  );

  const quit = useCallback(() => go("home"), [go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || useApp.getState().palette) return;
      if (e.key === "Escape") return quit();
      if (!word) {
        if (e.key === "Enter" && queue) quit();
        return;
      }
      const typing = card?.mode === "type" && step === "ask";
      if (typing) {
        if (e.key === "Enter") {
          e.preventDefault();
          show();
        }
        return;
      }
      if (step === "ask") {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          show();
        }
        return;
      }
      if (e.key === "ArrowLeft") answer(false);
      else if (e.key === "ArrowRight") answer(true);
      else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        answer(card?.mode === "type" ? !!right : true);
      } else if (/^[1-4]$/.test(e.key)) answer(Number(e.key) > 1, Number(e.key) as Status);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [word, queue, card, step, right, show, answer, quit]);

  if (!loaded || ready !== lang || !queue) return <div className="review" />;

  if (!size)
    return (
      <div className="review">
        <Head onQuit={quit} />
        <div className="empty" style={{ margin: "auto" }}>
          <Mark size={40} />
          <h3>{t("Aucun mot à revoir", "No words to review")}</h3>
          <p>{t("Les mots que vous touchez en lisant reviendront ici, dans leur phrase.", "Words you tap while reading come back here, in their sentence.")}</p>
          <button className="btn primary" onClick={() => go("library")}>
            {t("Lire une leçon", "Read a lesson")}
          </button>
        </div>
      </div>
    );

  if (!word || !card) return <End done={done} from={start.current} more={due.length > size} onMore={() => void begin()} onQuit={quit} later={later.length} />;

  const up = target(word, true);
  return (
    <div className="review">
      <Head onQuit={quit}>
        <div className="rv-row" role="progressbar" aria-valuemin={0} aria-valuemax={size} aria-valuenow={done.length} aria-label={t(`${done.length} mots revus sur ${size}`, `${done.length} of ${size} words reviewed`)}>
          {Array.from({ length: size }, (_, i) => (
            <span key={i} className={`rv-pane ${done[i] ? (done[i].knew ? "on" : "low") : i === done.length ? "now" : ""}`} />
          ))}
        </div>
      </Head>

      <div className="rv-stage">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={turn} className="rv-card" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28, transition: { duration: 0.16 } }} transition={{ duration: 0.36, ease: EASE }}>
            <span className="rv-task">
              {card.mode === "sense" ? t("Retrouvez le sens", "Recall the meaning") : card.mode === "gap" ? t("Retrouvez le mot", "Recall the word") : t("Écrivez le mot", "Type the word")}
              {!first && <em>{t("deuxième essai", "second try")}</em>}
              {first && early && <em>{t("en avance", "early")}</em>}
            </span>
            <p className="rv-sentence" lang={lang} dir={langInfo(lang).rtl ? "rtl" : undefined} data-long={card.before.length + card.after.length > 150 || undefined}>
              {card.before}
              {card.mode === "type" && step === "ask" ? (
                <input
                  className="rv-input"
                  autoFocus
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  style={{ width: `${Math.max(5, card.hit.length + 1.5)}ch` }}
                  aria-label={t("Le mot qui manque", "The missing word")}
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                />
              ) : card.mode !== "sense" && step === "ask" ? (
                <span className="rv-gap" style={{ width: `${Math.max(4, card.hit.length)}ch` }} />
              ) : (
                <mark className={`rv-hit s${word.status} ${step === "shown" && card.mode !== "sense" ? "found" : ""}`}>{card.hit}</mark>
              )}
              {card.after}
            </p>
            {(card.mode !== "sense" || step === "shown") && (
              <motion.div className="rv-sense" initial={card.mode === "sense" ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
                <span>{word.translation}</span>
                {word.note && step === "shown" && <span className="rv-note">{word.note}</span>}
              </motion.div>
            )}
            {step === "shown" && card.mode === "type" && !right && typed.trim() && (
              <p className="rv-wrong">
                {t("Vous avez écrit", "You typed")} <s lang={lang}>{typed.trim()}</s>
              </p>
            )}
            {step === "shown" && (
              <div className="rv-tools">
                <button className="btn sm soft" onClick={say}>
                  <Icon name="speaker" size={15} /> {t("Écouter", "Listen")}
                </button>
                {word.context && <SentenceHelp key={turn} sentence={word.context} />}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="rv-foot">
        {step === "ask" ? (
          <button className="btn primary lg" onClick={show}>
            {card.mode === "type" ? t("Vérifier", "Check") : t("Voir la réponse", "Show the answer")}
            <span className="kbd">{card.mode === "type" ? "↵" : t("Espace", "Space")}</span>
          </button>
        ) : (
          <>
            <div className="rv-answers">
              <button className="btn soft lg" onClick={() => answer(false)}>
                <span className="kbd">←</span> {t("Pas su", "Didn't know")}
              </button>
              <button className="btn lamp lg" onClick={() => answer(true)}>
                {t("Su", "Knew it")} <span className="kbd">→</span>
              </button>
            </div>
            <div className="rv-levels" role="group" aria-label={t("Choisir le niveau du mot", "Choose the word's level")}>
              <span className="muted">
                {t(`${levelName(word.status)}, puis ${up === word.status ? "inchangé" : levelName(up)}`, `${levelName(word.status)}, then ${up === word.status ? "unchanged" : levelName(up)}`)}
              </span>
              {([1, 2, 3, 4] as Status[]).map((s) => (
                <button key={s} className={`rv-level ${s === word.status ? "on" : ""}`} onClick={() => answer(s > 1, s)} title={t(`Passer au ${levelName(s)}`, `Set to ${levelName(s)}`)}>
                  <span className={`pane-glyph s${s}`} />
                  {s === 4 ? t("Connu", "Known") : s}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Head({ onQuit, children }: { onQuit(): void; children?: React.ReactNode }) {
  return (
    <header className="rv-head drag" data-tauri-drag-region>
      <button className="icon-btn no-drag" onClick={onQuit} aria-label={t("Quitter la révision", "Leave the review")} title={t("Quitter (Échap)", "Leave (Esc)")}>
        <Icon name="close" size={18} />
      </button>
      {children}
    </header>
  );
}

/** Traduction de la phrase, à la demande. */
function SentenceHelp({ sentence }: { sentence: string }) {
  const lang = useLang();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const run = async () => {
    setState("busy");
    let raw = "";
    try {
      const res = await api().aiSentence(lang, sentence, (p) => {
        raw += p;
        if (live.current) setText(raw);
      });
      if (!live.current) return;
      setText(res);
      setState("done");
    } catch (e) {
      if (!live.current) return;
      setText(isNoModel(e) ? t("Installez un modèle dans Réglages › IA pour traduire", "Install a model in Settings › AI to translate") : errorText(e));
      setState("done");
    }
  };
  if (text) return <p className="rv-translation">{text}</p>;
  return (
    <button className="btn sm soft" onClick={() => void run()} disabled={state === "busy"}>
      <Icon name="text" size={15} /> {state === "busy" ? t("Traduction…", "Translating…") : t("Traduire la phrase", "Translate the sentence")}
    </button>
  );
}

/** Fin de séance : les mots sus allument leurs fenêtres. */
function End({ done, from, more, later, onMore, onQuit }: { done: Done[]; from: number; more: boolean; later: number; onMore(): void; onQuit(): void }) {
  const lang = useLang();
  const beacon = useApp((s) => !!s.streak?.today_done);
  const lit = done.filter((d) => d.to === 4);
  const knew = done.filter((d) => d.knew).length;
  return (
    <div className="review rv-end">
      <div className="rv-town">
        <Town lang={lang} known={from} fresh={lit.length} beacon={beacon} />
      </div>
      <motion.div className="rv-sum" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.15, ease: EASE }}>
        <h1>{lit.length ? count(lit.length, "fenêtre allumée", "fenêtres allumées", "window lit", "windows lit") : t(`${knew} sur ${done.length}`, `${knew} out of ${done.length}`)}</h1>
        <p>
          {lit.length ? t(`${knew} mots sus sur ${done.length}`, `${knew} of ${done.length} words known`) : t("mots sus dans cette séance", "words known in this session")}
        </p>
        <div className="rv-list">
          {done.map((d) => (
            <button key={d.term.term} className="rv-line" onClick={() => useApp.getState().openWord(d.term.term)}>
              <span className={`pane-glyph s${d.to}`} />
              <strong lang={lang}>{d.term.term}</strong>
              <span>{d.term.translation}</span>
            </button>
          ))}
        </div>
        <div className="rv-answers">
          {(more || later > 0) && (
            <button className="btn soft lg" onClick={onMore}>
              {t("Encore une séance", "Another session")}
            </button>
          )}
          <button className="btn primary lg" onClick={onQuit}>
            {t("Terminer", "Done")}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

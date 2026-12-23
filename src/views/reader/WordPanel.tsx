import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { api, errorText, isNoModel } from "../../lib/api";
import { useOnline } from "../../lib/online";
import { askAbout } from "../../lib/chat";
import { openShortcuts } from "../../lib/menu";
import { t } from "../../lib/i18n";
import { preparePronunciation, pronounce } from "../../lib/pronounce";
import { useApp } from "../../lib/store";
import type { DictResult, LangCode, Status, Term } from "../../lib/types";

export interface Selection {
  /** texte affiché (mot ou expression) */
  surface: string;
  /** clé du terme */
  key: string;
  /** phrase de contexte */
  sentence: string;
  /** bornes de la sélection dans la phrase (pour la surligner) */
  before: string;
  after: string;
  isPhrase: boolean;
  /** nombre de mots sélectionnés */
  words: number;
  /** indice du premier jeton (pour lire depuis ce mot) */
  tokenIndex: number;
  /** expression enregistrée qui contient ce mot, s'il y en a une */
  phrase?: { key: string; a: number; b: number; surface: string; translation: string } | null;
}

/** Une expression compte 8 mots au plus ; au-delà, la sélection est un passage : traduit, pas enregistré. */
export const EXPR_MAX_WORDS = 8;
/** Jusqu'à 5 mots, l'IA donne le sens en contexte ; au-delà, elle traduit le passage entier. */
const SENSE_MAX_WORDS = 5;

/** Une sélection de quelques mots peut être une entrée du dictionnaire (« zum Beispiel »,
 *  « học sinh ») ; en japonais, découpé caractère par caractère, un mot entier. */
const dictLookable = (lang: LangCode, sel: Selection) => !sel.isPhrase || sel.words <= (lang === "ja" ? 10 : lang === "zh" ? 6 : 4);

const statusOpts = (): { s: Status; label: string; title: string }[] => [
  { s: 1, label: "1", title: t("À l'étude, niveau 1", "Learning, level 1") },
  { s: 2, label: "2", title: t("À l'étude, niveau 2", "Learning, level 2") },
  { s: 3, label: "3", title: t("À l'étude, niveau 3", "Learning, level 3") },
  { s: 4, label: t("Connu", "Known"), title: t("Connu (K)", "Known (K)") },
];

/** Les mots de la page affichée : combien de chaque sorte, et ceux à l'étude. */
export interface PageWords {
  fresh: number;
  learning: number;
  known: number;
  list: { i: number; word: string; translation: string; status: number }[];
}

interface Props {
  lang: LangCode;
  sel: Selection | null;
  term: Term | undefined;
  words: PageWords;
  onSelectWord(i: number): void;
  onStatus(key: string, status: number): void;
  onTranslation(key: string, translation: string, note: string, sentence: string): void;
  /** ouvre l'expression enregistrée [a, b] */
  onSelectPhrase(a: number, b: number): void;
  /** pose une question au chat sur la sélection */
  onAsk(question: string): void;
  onClose(): void;
}

export function WordPanel({ lang, sel, term, words, onSelectWord, onStatus, onTranslation, onSelectPhrase, onAsk, onClose }: Props) {
  const settings = useApp((s) => s.settings);
  const setSetting = useApp((s) => s.setSetting);
  const openGuide = useApp((s) => s.openGuide);
  const guideSeen = settings.guide_seen === "1";
  const openSettings = useApp((s) => s.openSettings);
  const llmReady = useApp((s) => s.models.some((m) => m.kind === "llm" && m.installed));
  const llmDownloading = useApp((s) => s.models.some((m) => m.kind === "llm" && !!s.downloads[m.id] && !s.downloads[m.id].error));
  // traduction confiée à l'IA en ligne (Réglages › IA) : fournisseur et modèle font partie de la demande
  const online = useOnline();
  const onlineKey = online.words ? `${online.provider.id}:${online.model}:${online.ready}` : "";
  const [dict, setDict] = useState<DictResult | null>(null);
  const [ai, setAi] = useState("");
  const [aiNote, setAiNote] = useState("");
  const [aiState, setAiState] = useState<"idle" | "loading" | "stream" | "done" | "nomodel" | "error">("idle");
  const [aiError, setAiError] = useState("");
  const [mine, setMine] = useState("");
  const [slow, setSlow] = useState(false);
  const reqId = useRef(0);
  const termRef = useRef(term);
  termRef.current = term;

  const key = sel?.key ?? "";
  const sentence = sel?.sentence ?? "";

  // dictionnaire + IA à chaque nouvelle sélection
  useEffect(() => {
    if (!sel) return;
    const id = ++reqId.current;
    setDict(null);
    setAi("");
    setAiNote("");
    setAiError("");
    setMine(termRef.current?.translation ?? "");
    setAiState("loading");
    setSlow(false);
    const slowTimer = window.setTimeout(() => id === reqId.current && setSlow(true), 2500);

    if (dictLookable(lang, sel)) {
      // la suite de la phrase : le mot japonais ou vietnamien qui commence ici
      api()
        .dictLookup(lang, sel.surface, sel.after)
        .then((d) => id === reqId.current && setDict(d))
        .catch(() => {});
    }

    const t = window.setTimeout(async () => {
      let raw = "";
      try {
        // passage de plus de quelques mots : une traduction globale
        if (sel.words > SENSE_MAX_WORDS) {
          const res = await api().aiSentence(lang, sel.surface, (piece) => {
            if (id !== reqId.current) return;
            raw += piece;
            setAi(raw);
            setAiState("stream");
          });
          if (id !== reqId.current) return;
          setAi(res);
          setAiState("done");
          // expression déjà enregistrée sans traduction : on la complète
          if (res && termRef.current && !termRef.current.translation) {
            onTranslation(sel.key, res, "", sel.sentence);
            setMine(res);
          }
          return;
        }
        const res = await api().aiWord(lang, sel.surface, sel.sentence, (piece) => {
          if (id !== reqId.current) return;
          raw += piece;
          // « Sens : … » (français) ou « Meaning: … » (anglais)
          const line = raw.split("\n").find((l) => /^\s*(sens|meaning)/i.test(l)) ?? raw.split("\n")[0];
          setAi(line.replace(/^\s*(sens|meaning)\s*[:：]\s*/i, ""));
          setAiState("stream");
        });
        if (id !== reqId.current) return;
        setAi(res.translation);
        setAiNote(res.note);
        setAiState("done");
        // une sélection de plusieurs mots ne devient une expression que sur demande
        if (res.translation && !termRef.current?.translation && (!sel.isPhrase || termRef.current)) {
          onTranslation(sel.key, res.translation, res.note, sel.sentence);
          setMine(res.translation);
        }
      } catch (e) {
        if (id !== reqId.current) return;
        if (isNoModel(e)) setAiState("nomodel");
        else if (String(e).includes("interrompu")) return;
        else {
          setAiState("error");
          setAiError(errorText(e));
        }
      }
    }, 90);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(slowTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, sentence, lang, llmReady, onlineKey]);

  useEffect(() => {
    setMine(term?.translation ?? "");
  }, [term?.translation]);

  // dictionnaire en téléchargement : le mot s'affiche dès qu'il arrive (une seule relecture)
  const pending = !!dict?.pending;
  useEffect(() => {
    if (!pending || !sel) return;
    const id = reqId.current;
    let alive = true;
    let unlisten: (() => void) | undefined;
    void api()
      .dictListen((l) => {
        if (l !== lang || id !== reqId.current) return;
        api()
          .dictLookup(lang, sel.surface, sel.after)
          .then((d) => id === reqId.current && setDict({ ...d, pending: false }))
          .catch(() => {});
      })
      .then((u) => (alive ? (unlisten = u) : u()));
    return () => {
      alive = false;
      unlisten?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, key, lang]);

  // la prononciation se prépare dès le toucher : le haut-parleur répond aussitôt
  const surface = sel?.surface ?? "";
  useEffect(() => {
    if (!surface) return;
    const t = window.setTimeout(() => preparePronunciation(surface, lang), 220);
    return () => window.clearTimeout(t);
  }, [surface, lang]);

  const saveMine = () => {
    if (!sel) return;
    const v = mine.trim();
    if (v !== (term?.translation ?? "")) onTranslation(sel.key, v, term?.note ?? aiNote, sel.sentence);
  };

  if (!sel) {
    return (
      <div className="wp-pane" aria-label={t("Mots de la page", "Words on this page")}>
        <div className="wp-scroll">
          {/* le décompte sert aussi de légende aux couleurs du texte */}
          <ul className="pw-counts">
            <li>
              <span className="pw-swatch s0" />
              <strong className="num">{words.fresh}</strong>
              <span>{t(words.fresh > 1 ? "nouveaux" : "nouveau", "new")}</span>
            </li>
            <li>
              <span className="pw-swatch s2" />
              <strong className="num">{words.learning}</strong>
              <span>{t("à l'étude", "learning")}</span>
            </li>
            <li>
              <span className="pw-swatch" />
              <strong className="num">{words.known}</strong>
              <span>{t(words.known > 1 ? "connus" : "connu", "known")}</span>
            </li>
          </ul>
          {words.list.length > 0 ? (
            <div className="pw-list">
              {words.list.map((w) => (
                <button key={w.i} className="pw-row" onClick={() => onSelectWord(w.i)}>
                  <span className={`pane-glyph s${w.status}`} />
                  <strong lang={lang}>{w.word}</strong>
                  <span>{w.translation}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="muted">{t("Touchez un mot pour le traduire, glissez pour un passage", "Tap a word to translate it, drag for a passage")}</p>
          )}
          {/* première visite : le petit guide se propose, une seule fois */}
          <AnimatePresence>
            {!guideSeen && (
              <motion.div className="guide-invite" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1], delay: 0.5 }}>
                <strong>{t("Lumen en quatre images", "Lumen in four pictures")}</strong>
                <span className="guide-invite-go">
                  <button className="btn sm primary" onClick={() => openGuide()}>
                    {t("Voir", "Show me")}
                  </button>
                  <button className="btn sm ghost" onClick={() => void setSetting("guide_seen", "1")}>
                    {t("Plus tard", "Later")}
                  </button>
                </span>
              </motion.div>
            )}
          </AnimatePresence>
          <div className="pw-foot">
            <button className="text-btn" onClick={openShortcuts}>
              {t("Raccourcis", "Shortcuts")}
            </button>
            {guideSeen && (
              <button className="text-btn" onClick={() => openGuide()}>
                {t("Petit guide", "Short guide")}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const status = term?.status ?? 0;
  const entries = dict?.entries ?? [];
  const lemma = dict?.lemma;
  // japonais, vietnamien : la première entrée peut être un mot plus long que le caractère
  // ou la syllabe touchés ; chinois : les parties d'un mot que le dictionnaire n'a pas. Sa
  // lecture et sa nature restent alors dans son propre titre
  const spans = (lang === "ja" || lang === "vi" || lang === "zh") && !!entries[0] && entries[0].word.toLowerCase() !== sel.surface.toLowerCase();
  const firstIpa = spans ? undefined : entries.find((e) => e.ipa)?.ipa;
  const firstPos = spans ? undefined : entries[0]?.pos;
  return (
    <div className="wp-pane" aria-label={t("Détail du mot", "Word details")}>
      <AnimatePresence mode="wait">
        <motion.div
          key={key}
          className="wp-scroll"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <div>
            <div className="wp-word">
              <h2 className={sel.surface.length > 36 ? "long" : ""} dir="auto">
                {sel.surface}
              </h2>
              <div style={{ display: "flex", gap: 2 }}>
                <button className="icon-btn" onClick={() => void pronounce(sel.surface, lang, settings[`voice_${lang}`])} aria-label={t("Prononcer", "Pronounce")}>
                  <Icon name="speaker" size={18} />
                </button>
                <button className="icon-btn" onClick={onClose} aria-label={t("Fermer", "Close")}>
                  <Icon name="close" size={16} />
                </button>
              </div>
            </div>
            <div className="wp-sub">
              {sel.isPhrase && <span>{term ? t("Expression", "Phrase") : t(`${sel.words} mots`, `${sel.words} words`)}</span>}
              {firstIpa && <span className="ipa">{lang === "ja" || lang === "zh" ? firstIpa : `/${firstIpa}/`}</span>}
              {firstPos && <span>{firstPos}</span>}
              {lemma && (
                <span>
                  {t("forme de", "form of")} <b>{lemma}</b>
                </span>
              )}
            </div>
            {dict?.form_note && <div className="wp-sub">{dict.form_note}</div>}
          </div>

          {sel.phrase && (
            <button className="wp-expr" onClick={() => onSelectPhrase(sel.phrase!.a, sel.phrase!.b)} title={t("Ouvrir l'expression", "Open the phrase")}>
              <span className="label">{t("Dans l'expression", "In the phrase")}</span>
              <strong>{sel.phrase.surface}</strong>
              {sel.phrase.translation && <span className="wp-expr-tr">{sel.phrase.translation}</span>}
            </button>
          )}

          <div className="wp-block wp-sense">
            {aiState === "nomodel" ? (
              <div className="wp-note" style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
                {llmDownloading
                  ? t(
                      "Le modèle de traduction se télécharge",
                      "The translation model is downloading",
                    )
                  : t(
                      "Pour le sens dans cette phrase, il faut un modèle de traduction",
                      "The meaning in this sentence needs a translation model",
                    )}
                {!llmDownloading && (
                  <button className="btn sm soft" onClick={() => openSettings("ai")}>
                    {t("Installer un modèle", "Install a model")}
                  </button>
                )}
              </div>
            ) : aiState === "error" ? (
              <div className="wp-note" style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
                {aiError}
                {online.words && (
                  <button className="btn sm soft" onClick={() => openSettings("ai")}>
                    {t("Réglages de l'IA", "AI settings")}
                  </button>
                )}
              </div>
            ) : aiState === "loading" ? (
              <>
                <div className="skeleton" style={{ height: 30, width: "56%" }} />
                {slow && (
                  <span className="muted" style={{ fontSize: 13 }}>
                    {online.words
                      ? t(`${online.provider.name} répond…`, `${online.provider.name} is answering…`)
                      : t("Le modèle se charge, quelques secondes", "The model is loading, a few seconds")}
                  </span>
                )}
              </>
            ) : (
              <div className={`wp-ai ${aiState === "stream" ? "stream" : ""} ${sel.words > SENSE_MAX_WORDS ? "passage" : ""}`}>{ai || "…"}</div>
            )}
            {aiNote && aiState === "done" && <div className="wp-note">{aiNote}</div>}
          </div>

          {(!sel.isPhrase || term) && (
            <div className="wp-status" data-tour="status">
              <div className="status-bar" role="radiogroup" aria-label={t("Niveau du mot", "Word level")}>
                {statusOpts().map((o) => (
                  <button key={o.s} role="radio" aria-checked={status === o.s} aria-label={o.title} title={o.title} className={status === o.s ? "on" : ""} onClick={() => onStatus(sel.key, o.s)}>
                    {status === o.s && <motion.span layoutId="st-pill" className="st-pill" transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} />}
                    <span className={`pane-glyph s${o.s}`} />
                    {o.label}
                  </button>
                ))}
              </div>
              <div className="wp-more">
                <button className={`text-btn ${status === 5 ? "on" : ""}`} onClick={() => onStatus(sel.key, status === 5 ? 0 : 5)} title={t("Nom propre, mot d'une autre langue… (X)", "Proper name, foreign word… (X)")}>
                  {status === 5 ? t("Ne plus ignorer", "Stop ignoring") : t("Ignorer", "Ignore")}
                </button>
                {status !== 0 && status !== 5 && (
                  <button className="text-btn" onClick={() => onStatus(sel.key, 0)}>
                    {t("Remettre à nouveau", "Make new again")}
                  </button>
                )}
              </div>
            </div>
          )}

          {sel.isPhrase && !term && sel.words <= EXPR_MAX_WORDS && (
            <button className="btn primary" style={{ alignSelf: "flex-start" }} onClick={() => onTranslation(sel.key, mine.trim() || (aiState === "done" ? ai : ""), aiNote, sel.sentence)}>
              {t("Créer l'expression", "Create the phrase")}
            </button>
          )}

          {dict?.pending && (
            <span className="muted" style={{ fontSize: 13 }}>
              {t("Le dictionnaire se télécharge…", "The dictionary is downloading…")}
            </span>
          )}

          {entries.length > 0 && (
            <div className="wp-block">
              <span className="label">{t("Dictionnaire", "Dictionary")}</span>
              <div className="wp-gloss">
                {entries.slice(0, 2).map((e, i) => (
                  <div key={i}>
                    {(entries.length > 1 || e.word !== sel.surface.toLowerCase()) && (
                      <div className="pos">
                        {e.word}
                        {lang === "ja" && e.ipa && e.ipa !== e.word ? `【${e.ipa}】` : ""}
                        {lang === "zh" && e.ipa ? ` ${e.ipa}` : ""}
                        {e.pos && ` · ${e.pos}`}
                      </div>
                    )}
                    {e.glosses.slice(0, 3).map((g, j) => (
                      <button key={j} onClick={() => (setMine(g), onTranslation(sel.key, g, term?.note ?? aiNote, sel.sentence))} title={t("Utiliser comme ma traduction", "Use as my translation")}>
                        <span className="n">{j + 1}</span>
                        <span>{g}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {(!sel.isPhrase || term) && (
            <div className="wp-block">
              <label className="label" htmlFor="wp-mine">
                {t("Ma traduction", "My translation")}
              </label>
              <input
                id="wp-mine"
                className="input"
                value={mine}
                onChange={(e) => setMine(e.target.value)}
                onBlur={saveMine}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  e.stopPropagation();
                }}
              />
            </div>
          )}

          {aiState !== "nomodel" && (
            <button
              className="wp-ask"
              onClick={() => {
                // la traduction déjà trouvée guide l'explication (le petit modèle invente moins)
                const sense = aiState === "done" && ai && sel.words <= SENSE_MAX_WORDS ? ai : "";
                onAsk(askAbout(sel.surface, sel.sentence, sel.words > SENSE_MAX_WORDS, sense));
              }}
            >
              <Icon name="chat" size={16} />
              {sel.words > SENSE_MAX_WORDS ? t("Expliquer ce passage", "Explain this passage") : sel.isPhrase ? t("Expliquer", "Explain") : t("Expliquer ce mot", "Explain this word")}
            </button>
          )}
        </motion.div>
      </AnimatePresence>
      {/* en ligne : ce qui part, et chez qui */}
      {online.words && aiState !== "nomodel" && (
        <div className="wp-foot" title={t("La phrase est envoyée à ce service", "The sentence is sent to this service")}>
          <span className="dot online" />
          {t(`En ligne avec ${online.provider.name}`, `Online with ${online.provider.name}`)}
        </div>
      )}
    </div>
  );
}

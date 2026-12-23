import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { useCompact } from "../components/MobileNav";
import { EASE, Mark, Segmented } from "../components/ui";
import { api, errorText, isTauri } from "../lib/api";
import { exportVocabulary } from "../lib/menu";
import { count, formatNumber, t } from "../lib/i18n";
import { splitContext, useReview } from "../lib/review";
import { useApp, useLang } from "../lib/store";
import { pronounce } from "../lib/pronounce";
import type { LangCode, Status, Term, TermQuery } from "../lib/types";

const PAGE = 60;

const levelName = (s: number) =>
  s === 4 ? t("Connu", "Known") : s === 5 ? t("Ignoré", "Ignored") : t(`Niveau ${s}`, `Level ${s}`);

export function Vocabulary() {
  const lang = useLang();
  const compact = useCompact();
  const toast = useApp((s) => s.toast);
  const go = useApp((s) => s.go);
  const refreshKnown = useApp((s) => s.refreshKnown);
  const focus = useApp((s) => s.wordFocus);
  const due = useReview((s) => (s.lang === lang ? s.due.length : 0));
  const later = useReview((s) => (s.lang === lang ? s.later.length : 0));
  const loadReview = useReview((s) => s.load);
  const [filter, setFilter] = useState<TermQuery["filter"]>(focus ? "all" : "learning");
  const [search, setSearch] = useState(focus ?? "");
  const [items, setItems] = useState<Term[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(focus);
  // une réponse plus ancienne que la dernière recherche ne s'affiche pas
  const turn = useRef(0);

  // un mot demandé d'ailleurs (ville, palette, révision) : on le montre, déplié
  useEffect(() => {
    if (!focus) return;
    setFilter("all");
    setSearch(focus);
    setOpen(focus);
    useApp.setState({ wordFocus: null });
  }, [focus]);

  useEffect(() => void loadReview(lang), [lang, loadReview]);

  const load = async (offset = 0) => {
    const mine = ++turn.current;
    setLoading(true);
    try {
      const res = await api().termsList({ lang, filter, search, limit: PAGE, offset });
      if (mine !== turn.current) return;
      setItems((prev) => (offset ? [...prev, ...res.items] : res.items));
      setTotal(res.total);
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      if (mine === turn.current) setLoading(false);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => void load(0), search ? 160 : 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, filter, search]);

  const save = async (w: Term, patch: Partial<Pick<Term, "status" | "translation" | "note">>) => {
    const next = { ...w, ...patch };
    setItems((prev) => prev.map((x) => (x.term === w.term ? next : x)));
    try {
      await api().termSet({ lang, term: w.term, status: next.status, translation: next.translation, note: next.note });
      if (next.status === 4 || w.status === 4) void refreshKnown();
      void loadReview(lang);
    } catch (e) {
      setItems((prev) => prev.map((x) => (x.term === w.term ? w : x)));
      toast(errorText(e), "error");
    }
  };

  /** Le mot redevient nouveau : sa fiche disparaît, avec de quoi revenir en arrière. */
  const remove = async (w: Term) => {
    setItems((prev) => prev.filter((x) => x.term !== w.term));
    setTotal((n) => Math.max(0, n - 1));
    setOpen(null);
    await api().termSet({ lang, term: w.term, status: 0 });
    void loadReview(lang);
    if (w.status === 4) void refreshKnown();
    toast(t(`« ${w.term} » retiré`, `“${w.term}” removed`), "info", {
      label: t("Annuler", "Undo"),
      run: () => {
        void api()
          .termSet({ lang, term: w.term, status: w.status, translation: w.translation, note: w.note, lemma: w.lemma, context: w.context })
          .then(() => {
            void load(0);
            void loadReview(lang);
            if (w.status === 4) void refreshKnown();
          });
      },
    });
  };

  return (
    <>
      <div className="titlebar drag" data-tauri-drag-region />
    <div className="view">
      <div className="view-inner vocab">
        <header className="page-head">
          <h1>{t("Mots", "Words")}</h1>
          <div className="vocab-actions">
            {isTauri && (
              <button className="text-btn" onClick={() => void exportVocabulary(lang)}>
                {t("Exporter", "Export")}
              </button>
            )}
            {due + later > 0 && (
              <button className={`btn ${due ? "primary" : "soft"}`} onClick={() => go("review")}>
                {due ? t(`Réviser ${count(due, "mot", "mots", "", "")}`, `Review ${count(due, "", "", "word", "words")}`) : t("Réviser en avance", "Review ahead")}
              </button>
            )}
          </div>
        </header>

        <div className="vocab-toolbar">
          <Segmented
            id="vocab-filter"
            label={t("Filtrer", "Filter")}
            value={filter}
            onChange={(v) => setFilter(v as TermQuery["filter"])}
            options={[
              { value: "learning", label: t("À l'étude", "Learning") },
              { value: "known", label: t("Connus", "Known") },
              { value: "phrases", label: t("Expressions", "Phrases") },
              { value: "ignored", label: t("Ignorés", "Ignored") },
              { value: "all", label: t("Tous", "All") },
            ]}
          />
          <span className="muted num vocab-total">{formatNumber(total)}</span>
          <label className="search">
            <Icon name="search" size={16} />
            <input data-find placeholder={t("Mot ou sens", "Word or meaning")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("Chercher un mot", "Search a word")} />
            {search && (
              <button className="search-x" onClick={() => setSearch("")} aria-label={t("Effacer", "Clear")}>
                <Icon name="close" size={13} />
              </button>
            )}
          </label>
        </div>

        {!loading && items.length === 0 ? (
          <div className="empty">
            <Mark size={40} />
            <h3>{search ? t(`Rien pour « ${search} »`, `Nothing for “${search}”`) : t("Aucun mot ici", "No words here")}</h3>
            {!search && filter !== "ignored" && (
              <p>{filter === "phrases" ? t("Dans une leçon, glissez sur plusieurs mots pour créer une expression", "In a lesson, drag over several words to create a phrase") : t("Touchez un mot dans une leçon pour le garder", "Tap a word in a lesson to keep it")}</p>
            )}
          </div>
        ) : (
          <motion.div className="vocab-list" key={`${lang}-${filter}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.24 }}>
            {items.map((w) => (
              <WordRow
                key={w.term}
                w={w}
                lang={lang}
                compact={compact}
                open={open === w.term}
                onToggle={() => setOpen((o) => (o === w.term ? null : w.term))}
                onSave={(p) => void save(w, p)}
                onRemove={() => void remove(w)}
              />
            ))}
          </motion.div>
        )}
        {items.length < total && (
          <div className="vocab-more">
            <button className="btn soft" onClick={() => load(items.length)} disabled={loading}>
              {t("Afficher plus", "Show more")}
            </button>
          </div>
        )}
      </div>
    </div>
    </>
  );
}

/** Le niveau, en quatre fenêtres qui s'allument l'une après l'autre. */
function LevelPanes({ status, term, onSet }: { status: number; term: string; onSet(s: Status): void }) {
  return (
    <span className="level-panes" role="radiogroup" aria-label={t(`Niveau de ${term}`, `Level of ${term}`)}>
      {([1, 2, 3, 4] as Status[]).map((s) => (
        <button key={s} role="radio" aria-checked={status === s} aria-label={levelName(s)} title={levelName(s)} className={status !== 5 && s <= status ? "on" : ""} onClick={() => onSet(s)}>
          <i />
        </button>
      ))}
    </span>
  );
}

function WordRow({ w, lang, compact, open, onToggle, onSave, onRemove }: { w: Term; lang: LangCode; compact: boolean; open: boolean; onToggle(): void; onSave(p: Partial<Pick<Term, "status" | "translation" | "note">>): void; onRemove(): void }) {
  const voice = useApp((s) => s.settings[`voice_${lang}`]);
  const cut = useMemo(() => splitContext(w, lang), [w, lang]);
  const alone = !cut.before.trim() && !cut.after.trim();
  const sentence = alone ? null : (
    <>
      {cut.before}
      <mark>{cut.hit}</mark>
      {cut.after}
    </>
  );
  return (
    <div className={`word-row ${open ? "open" : ""}`}>
      <div className="word-line" onClick={(e) => !(e.target as HTMLElement).closest("button") && onToggle()}>
        <button className="icon-btn word-say" onClick={() => void pronounce(w.term, lang, voice)} aria-label={t(`Prononcer ${w.term}`, `Pronounce ${w.term}`)}>
          <Icon name="speaker" size={16} />
        </button>
        <button className="word-term" onClick={onToggle} aria-expanded={open} dir="auto">
          {w.term}
        </button>
        <span className="word-tr">{w.translation}</span>
        {!compact && (
          <span className="word-ctx" dir="auto">
            {!open && sentence}
          </span>
        )}
        <LevelPanes status={w.status} term={w.term} onSet={(s) => onSave({ status: s })} />
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="word-more" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: EASE }}>
            <div className="word-more-in">
              {sentence && (
                <p className="word-sentence" dir="auto">
                  {sentence}
                </p>
              )}
              <div className="word-fields">
                <Line label={t("Traduction", "Translation")} value={w.translation} onSave={(translation) => onSave({ translation })} />
                <Line label={t("Note", "Note")} value={w.note} onSave={(note) => onSave({ note })} />
              </div>
              <div className="word-links">
                <button className="text-btn" onClick={() => onSave({ status: w.status === 5 ? 1 : 5 })}>
                  {w.status === 5 ? t("Ne plus ignorer", "Stop ignoring") : t("Ignorer", "Ignore")}
                </button>
                <button className="text-btn" onClick={onRemove}>
                  {t("Retirer", "Remove")}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Champ d'une ligne : enregistré par Entrée ou en quittant le champ, Échap revient en arrière. */
function Line({ label, value, onSave }: { label: string; value: string; onSave(v: string): void }) {
  const [text, setText] = useState(value);
  const drop = useRef(false);
  useEffect(() => setText(value), [value]);
  return (
    <label className="word-field">
      <span>{label}</span>
      <input
        className="input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (drop.current) setText(value);
          else if (text.trim() !== value.trim()) onSave(text.trim());
          drop.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.stopPropagation();
            drop.current = true;
            e.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

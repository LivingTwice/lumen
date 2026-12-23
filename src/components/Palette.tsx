import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { LANGS, langInfo } from "../lib/langs";
import { openShortcuts } from "../lib/menu";
import { shortcut } from "../lib/platform";
import { bookView, isBook, playPlaylist, readBook } from "../lib/playlists";
import { searchFor } from "../lib/search";
import { useApp, type SettingsTab, type View, useLang, useLangs } from "../lib/store";
import type { LessonSummary, Playlist, Term } from "../lib/types";
import { Cover } from "./Cover";
import { Icon, type IconName } from "./Icon";
import { EASE } from "./ui";

interface Hit {
  id: string;
  label: string;
  hint?: string;
  icon?: IconName;
  lesson?: LessonSummary;
  status?: number;
  /** mots qui mènent aussi à cette entrée */
  keys?: string;
  run(): void;
}
interface Group {
  title: string;
  hits: Hit[];
}

const flat = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Tous les mots tapés se retrouvent, dans n'importe quel ordre ; un début de mot vaut mieux. */
function score(q: string[], h: Hit): number {
  const label = flat(h.label);
  const all = `${label} ${flat(h.hint ?? "")} ${flat(h.keys ?? "")}`;
  let n = 0;
  for (const w of q) {
    if (!all.includes(w)) return 0;
    n += label.startsWith(w) ? 4 : label.includes(` ${w}`) ? 3 : label.includes(w) ? 2 : 1;
  }
  return n;
}

/** ⌘K : aller partout (leçons, mots, vues, réglages, langues) sans quitter le clavier. */
export function Palette() {
  const open = useApp((s) => s.palette);
  const close = () => useApp.getState().setPalette(false);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="scrim pal-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          transition={{ duration: 0.16 }}
          onMouseDown={(e) => e.target === e.currentTarget && close()}
        >
          <motion.div className="pal" role="dialog" aria-modal="true" aria-label={t("Aller à", "Go to")} initial={{ opacity: 0, y: -10, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.24, ease: EASE }}>
            <Body close={close} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Body({ close }: { close(): void }) {
  const lang = useLang();
  const langs = useLangs();
  const lessonId = useApp((s) => s.lessonId);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [words, setWords] = useState<Term[]>([]);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void api().lessonsList(lang).then(setLessons).catch(() => {});
    void api().playlistsList(lang).then(setPlaylists).catch(() => {});
  }, [lang]);

  const typed = q.trim();
  useEffect(() => {
    if (typed.length < 2) return setWords([]);
    let alive = true;
    const timer = window.setTimeout(() => {
      void api()
        .termsList({ lang, filter: "all", search: typed, limit: 5, offset: 0 })
        .then((r) => alive && setWords(r.items))
        .catch(() => {});
    }, 90);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [typed, lang]);

  const groups = useMemo<Group[]>(() => {
    const app = useApp.getState();
    const view = (v: View, label: string, icon: IconName, keys = ""): Hit => ({ id: `v-${v}`, label, icon, keys, run: () => app.go(v) });
    const setting = (tab: SettingsTab, label: string, keys: string): Hit => ({ id: `s-${tab}`, label, hint: t("Réglages", "Settings"), icon: "settings", keys, run: () => app.openSettings(tab) });
    const byId = new Map(lessons.map((l) => [l.id, l]));
    const books = playlists.filter(isBook).map((p) => bookView(p, byId)).filter((b) => !!b);
    const chapter = new Set(books.flatMap((b) => b.ls.map((l) => l.id)));
    const reads: Hit[] = [
      ...books.map((b) => ({ id: `b-${b.p.id}`, label: b.p.name, hint: t("Livre", "Book"), lesson: b.ls[0], run: () => readBook(b) })),
      ...lessons.filter((l) => !chapter.has(l.id)).map((l) => ({ id: `l-${l.id}`, label: l.title, hint: l.collection, lesson: l, run: () => app.openLesson(l.id) })),
      ...lessons.filter((l) => chapter.has(l.id)).map((l) => ({ id: `l-${l.id}`, label: l.title, hint: l.collection, lesson: l, keys: "chapitre chapter", run: () => app.openLesson(l.id) })),
      ...playlists.filter((p) => !isBook(p)).map((p) => ({ id: `p-${p.id}`, label: p.name, hint: "Playlist", icon: "playlist" as IconName, run: () => playPlaylist(p) })),
    ];
    const acts: Hit[] = [
      { id: "a-review", label: t("Réviser les mots", "Review words"), icon: "cards", keys: "revision memoire srs flashcards", run: () => app.go("review") },
      { id: "a-text", label: t("Coller un texte", "Paste a text"), icon: "text", keys: "importer import nouvelle lecon new lesson", run: () => app.openImport(null, "text") },
      { id: "a-link", label: t("Importer un lien", "Import a link"), icon: "link", keys: "youtube podcast article url web video", run: () => app.openImport(null, "link") },
      { id: "a-file", label: t("Importer un fichier", "Import a file"), icon: "file", keys: "epub pdf livre book audio mp3", run: () => app.openImport(null, "file") },
      { id: "a-podcast", label: t("Créer un podcast", "Create a podcast"), icon: "podcast", keys: "gemini sur mesure custom", run: () => app.openImport(null, "podcast") },
      { id: "a-theme", label: t("Changer de thème", "Switch theme"), icon: "moon", keys: "sombre clair dark light", run: () => void app.setSetting("theme", document.documentElement.dataset.theme === "dark" ? "light" : "dark") },
      { id: "a-keys", label: t("Raccourcis clavier", "Keyboard shortcuts"), icon: "keyboard", keys: "aide help", run: openShortcuts },
    ];
    const views: Hit[] = [
      view("home", t("Accueil", "Home"), "sun", "ville town"),
      view("library", t("Bibliothèque", "Library"), "library", "lecons lessons"),
      view("discover", t("Découvrir", "Discover"), "search", "chercher search"),
      view("vocab", t("Mots", "Words"), "cards", "vocabulaire vocabulary"),
      view("chat", "Chat", "chat", "professeur teacher ia ai"),
      view("progress", t("Progrès", "Progress"), "chart", "statistiques stats serie streak"),
      view("playlists", "Playlists", "playlist"),
    ];
    const settings: Hit[] = [
      setting("general", t("Apparence et langue de l'interface", "Appearance and interface language"), "theme sombre clair dark general"),
      setting("langs", t("Langues étudiées", "Languages you study"), "ajouter add"),
      setting("reading", t("Lecture", "Reading"), "police taille font size page"),
      setting("voice", t("Voix", "Voice"), "prononciation pronunciation supertonic"),
      setting("ai", t("IA et modèles", "AI and models"), "qwen whisper parakeet traduction translation chatgpt gemini claude"),
      setting("backup", t("Sauvegarde", "Backup"), "icloud synchronisation sync restaurer"),
      setting("storage", t("Stockage", "Storage"), "place disque alleger"),
      setting("lingq", "LingQ", "importer import"),
      setting("profile", t("Profil", "Profile"), "nom avatar name"),
      setting("about", t("À propos", "About"), "version mise a jour update nouveautes"),
    ];
    const speak: Hit[] = LANGS.filter((l) => langs.includes(l.code) && l.code !== lang).map((l) => ({ id: `g-${l.code}`, label: t(`Passer ${article(l.code, l.name)}`, `Switch to ${l.name}`), icon: "globe", keys: l.native, run: () => void app.switchLang(l.code) }));

    if (!typed) {
      const now = reads.find((h) => h.lesson?.id === lessonId) ?? reads.find((h) => h.lesson?.opened_at);
      const recent = [now, ...reads.filter((h) => h !== now && h.lesson?.opened_at)].filter((h): h is Hit => !!h).slice(0, 4);
      return [
        { title: t("Reprendre", "Resume"), hits: recent },
        { title: t("Actions", "Actions"), hits: acts.slice(0, 5) },
        { title: t("Aller à", "Go to"), hits: views },
      ].filter((g) => g.hits.length);
    }
    const parts = flat(typed).split(/\s+/);
    const best = (hits: Hit[], n: number) =>
      hits
        .map((h) => ({ h, s: score(parts, h) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, n)
        .map((x) => x.h);
    const out: Group[] = [
      { title: t("À lire et à écouter", "To read and listen to"), hits: best(reads, 6) },
      { title: t("Mots", "Words"), hits: words.map((w) => ({ id: `w-${w.term}`, label: w.term, hint: w.translation, status: w.status, run: () => app.openWord(w.term) })) },
      { title: t("Actions", "Actions"), hits: best([...acts, ...views, ...speak], 5) },
      { title: t("Réglages", "Settings"), hits: best(settings, 4) },
      {
        title: t("Sur Internet", "Online"),
        hits: [{ id: "web", label: t(`Chercher « ${typed} » dans Découvrir`, `Search Discover for “${typed}”`), icon: "search", run: () => searchFor(typed) }],
      },
    ];
    return out.filter((g) => g.hits.length);
  }, [typed, lessons, playlists, words, lang, langs.join(), lessonId]);

  const all = groups.flatMap((g) => g.hits);
  const cur = Math.min(at, all.length - 1);
  useEffect(() => setAt(0), [typed]);
  useEffect(() => {
    list.current?.querySelector(".pal-hit.on")?.scrollIntoView({ block: "nearest" });
  }, [cur]);

  const run = (h: Hit | undefined) => {
    if (!h) return;
    close();
    h.run();
  };
  const onKey = (e: React.KeyboardEvent) => {
    // la palette garde le clavier : le lecteur derrière n'entend rien
    e.stopPropagation();
    if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)) {
      e.preventDefault();
      setAt((cur + 1) % Math.max(1, all.length));
    } else if (e.key === "ArrowUp" || e.key === "Tab") {
      e.preventDefault();
      setAt((cur - 1 + all.length) % Math.max(1, all.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(all[cur]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      close();
    }
  };

  let i = -1;
  return (
    <div onKeyDown={onKey}>
      <div className="pal-top">
        <Icon name="search" size={19} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(`Une leçon, un mot en ${langInfo(lang).name.toLowerCase()}, une action`, `A lesson, a word in ${langInfo(lang).name}, an action`)} aria-label={t("Rechercher", "Search")} spellCheck={false} autoComplete="off" />
        <span className="kbd">Esc</span>
      </div>
      <div className="pal-list" ref={list} role="listbox">
        {groups.map((g) => (
          <div key={g.title} className="pal-group">
            <span className="pal-title">{g.title}</span>
            {g.hits.map((h) => {
              i++;
              const n = i;
              return (
                <button key={h.id} role="option" aria-selected={n === cur} className={`pal-hit ${n === cur ? "on" : ""}`} onMouseMove={() => n !== cur && setAt(n)} onClick={() => run(h)}>
                  {h.lesson ? (
                    <span className="pal-cover">
                      <Cover lesson={h.lesson} bare />
                    </span>
                  ) : h.status ? (
                    <span className={`pane-glyph s${h.status}`} />
                  ) : (
                    <Icon name={h.icon ?? "right"} size={17} />
                  )}
                  <span className="pal-label">{h.label}</span>
                  {h.hint && <span className="pal-hint">{h.hint}</span>}
                  {n === cur && <span className="kbd">↵</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <span className="sr-only">{t(`Ouvrir avec ${shortcut("K")}`, `Open with ${shortcut("K")}`)}</span>
    </div>
  );
}

/** « à l'espagnol », « au russe » */
function article(code: string, name: string): string {
  const n = name.toLowerCase();
  return /^[aeiouhéè]/.test(n) && code !== "hi" ? `à l'${n}` : `au ${n}`;
}

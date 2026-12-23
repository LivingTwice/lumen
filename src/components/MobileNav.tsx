import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { bloom } from "../lib/bloom";
import { useChat } from "../lib/chat";
import { useDiscoverNews } from "../lib/discover";
import { count, formatNumber, t } from "../lib/i18n";
import { LANGS, inLang } from "../lib/langs";
import { isIPad, isMobile } from "../lib/platform";
import { progressOf } from "../lib/playlists";
import { useReview } from "../lib/review";
import { useApp, type View, useLang, useLangs } from "../lib/store";
import type { LessonSummary } from "../lib/types";
import { useUserName } from "../lib/user";
import { Avatar } from "./Avatar";
import { BackupCard } from "./BackupCard";
import { Cover } from "./Cover";
import { Icon, type IconName } from "./Icon";
import { ImportQueueCard } from "./ImportQueueCard";
import { LingqCard } from "./LingqCard";
import { EASE } from "./ui";

/*
 * iPhone : la barre du haut du Mac devient une barre d'onglets en bas de l'écran, à portée
 * du pouce, l'import au centre. La leçon en cours se pose au-dessus ; « Plus » ouvre le
 * reste. Dans une leçon ou une révision, tout s'efface.
 */

/** Écran étroit d'iPhone (ou iPad partagé en deux) : navigation en bas. */
export function useCompact(): boolean {
  const [w, setW] = useState(() => (typeof window === "undefined" ? 1200 : window.innerWidth));
  useEffect(() => {
    if (!isMobile) return;
    const f = () => setW(window.innerWidth);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return isMobile && (!isIPad || w < 700);
}

type Tab = { view: View | "more"; label: string; icon: IconName };

const tabs = (): Tab[] => [
  { view: "home", label: t("Accueil", "Home"), icon: "home" },
  { view: "library", label: t("Bibliothèque", "Library"), icon: "library" },
  { view: "discover", label: t("Découvrir", "Discover"), icon: "sparkle" },
  { view: "more", label: t("Plus", "More"), icon: "more" },
];

/** Vues rangées sous « Plus » : l'onglet s'allume quand on y est. */
const MORE: View[] = ["playlists", "chat", "vocab", "progress", "settings"];

export function MobileNav() {
  const view = useApp((s) => s.view);
  const go = useApp((s) => s.go);
  const openImport = useApp((s) => s.openImport);
  const lang = useLang();
  const chatBusy = useChat((s) => !!s.pending);
  const news = useDiscoverNews(lang);
  const fresh = view === "discover" ? 0 : news.fresh;
  const [more, setMore] = useState(false);
  const away = view === "reader" || view === "review";

  const items = tabs();
  const tabButton = (tab: Tab) => {
    const on = tab.view === "more" ? more || MORE.includes(view) : !more && view === tab.view;
    return (
      <button
        key={tab.view}
        className={`m-tab ${on ? "on" : ""}`}
        onClick={() => {
          if (tab.view === "more") setMore((m) => !m);
          else {
            setMore(false);
            go(tab.view);
          }
        }}
        aria-current={on ? "page" : undefined}
      >
        <span className="m-tab-icon">
          <Icon name={tab.icon} size={22} />
          {tab.view === "discover" && fresh > 0 && <span className="m-badge num">{fresh > 99 ? "99+" : fresh}</span>}
          {tab.view === "more" && chatBusy && view !== "chat" && <span className="m-live" aria-label={t("Réponse en cours", "Answer in progress")} />}
        </span>
        <span className="m-tab-label">{tab.label}</span>
      </button>
    );
  };

  return (
    <>
      <AnimatePresence>
        {!away && (
          <motion.div key="dock" className="m-dock" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.34, ease: EASE }}>
            <NowReading />
            <nav className="m-tabs" aria-label="Navigation">
              {items.slice(0, 2).map(tabButton)}
              <button className="m-import" onClick={() => openImport()} aria-label={t("Importer", "Import")} data-tour="import">
                <Icon name="plus" size={22} stroke={2} />
              </button>
              {items.slice(2).map(tabButton)}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
      <MoreSheet open={more && !away} onClose={() => setMore(false)} />
    </>
  );
}

/** La leçon en cours, à un toucher, au-dessus des onglets (l'accueil la montre déjà en grand). */
function NowReading() {
  const lessonId = useApp((s) => s.lessonId);
  const openLesson = useApp((s) => s.openLesson);
  const lang = useLang();
  const view = useApp((s) => s.view);
  const libraryVersion = useApp((s) => s.libraryVersion);
  const [lesson, setLesson] = useState<LessonSummary | null>(null);

  useEffect(() => {
    if (!lessonId) {
      setLesson(null);
      return;
    }
    api()
      .lessonsList(lang)
      .then((l) => setLesson(l.find((x) => x.id === lessonId) ?? null))
      .catch(() => {});
  }, [lessonId, lang, libraryVersion]);

  const shown = view === "home" ? null : lesson;
  // la leçon en cours prend de la place au-dessus des onglets : le contenu s'arrête plus haut
  useEffect(() => {
    document.documentElement.classList.toggle("m-has-now", !!shown);
    return () => document.documentElement.classList.remove("m-has-now");
  }, [shown]);

  if (!shown) return null;
  return (
    <button
      className="m-now"
      onClick={(e) => {
        bloom(e.currentTarget);
        openLesson(shown.id);
      }}
      aria-label={t(`Reprendre ${shown.title}`, `Resume ${shown.title}`)}
    >
      <span className="m-now-cover">
        <Cover lesson={shown} bare />
      </span>
      <strong>{shown.kind === "book" && shown.collection ? shown.collection : shown.title}</strong>
      <span className="m-now-go">
        <Icon name="play" size={15} />
      </span>
      {progressOf(shown) > 0 && <span className="m-now-bar" style={{ width: `${Math.round(progressOf(shown) * 100)}%` }} />}
    </button>
  );
}

/** « Plus » : le reste de Lumen, et la langue étudiée. */
function MoreSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const view = useApp((s) => s.view);
  const go = useApp((s) => s.go);
  const openPlaylist = useApp((s) => s.openPlaylist);
  const openSettings = useApp((s) => s.openSettings);
  const known = useApp((s) => s.knownCount);
  const streak = useApp((s) => s.streak);
  const lang = useLang();
  const langs = useLangs();
  const switchLang = useApp((s) => s.switchLang);
  const due = useReview((s) => (s.lang === lang ? s.due.length : 0));
  const chatBusy = useChat((s) => !!s.pending);
  const name = useUserName();
  useEffect(() => {
    if (open) void useReview.getState().load(lang);
  }, [open, lang]);

  const entries: { key: string; view: View; label: string; icon: IconName; side?: string; run(): void }[] = [
    { key: "vocab", view: "vocab", label: t("Mots", "Words"), icon: "cards", side: due ? t(`${formatNumber(due)} à revoir`, `${formatNumber(due)} to review`) : undefined, run: () => go("vocab") },
    {
      key: "progress",
      view: "progress",
      label: t("Progrès", "Progress"),
      icon: "chart",
      side: streak && streak.current > 1 ? count(streak.current, "jour de suite", "jours de suite", "day in a row", "days in a row") : undefined,
      run: () => go("progress"),
    },
    { key: "chat", view: "chat", label: "Chat", icon: "chat", side: chatBusy ? t("Répond…", "Answering…") : undefined, run: () => go("chat") },
    { key: "playlists", view: "playlists", label: "Playlists", icon: "playlist", run: () => openPlaylist(null) },
    { key: "settings", view: "settings", label: t("Réglages", "Settings"), icon: "settings", run: () => openSettings() },
  ];

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="scrim" className="m-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            key="sheet"
            className="m-more"
            role="dialog"
            aria-label={t("Plus", "More")}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.34, ease: EASE }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => (i.offset.y > 90 || i.velocity.y > 500) && onClose()}
          >
            <span className="m-grabber" aria-hidden="true" />
            <button
              className="m-me"
              onClick={() => {
                onClose();
                openSettings("profile");
              }}
            >
              <Avatar size={44} />
              <span className="m-me-text">
                <strong>{name || t("Profil", "Profile")}</strong>
                <span className="num">{t(`${count(known, "mot connu", "mots connus", "", "")} ${inLang(lang)}`, `${count(known, "", "", "word", "words")} known ${inLang(lang)}`)}</span>
              </span>
            </button>

            <div className="m-langs" role="radiogroup" aria-label={t("Langue étudiée", "Language you're learning")}>
              {LANGS.filter((l) => langs.includes(l.code) || l.code === lang).map((l) => (
                <button
                  key={l.code}
                  role="radio"
                  aria-checked={l.code === lang}
                  className={`m-lang ${l.code === lang ? "on" : ""}`}
                  onClick={() => {
                    onClose();
                    void switchLang(l.code);
                  }}
                >
                  {l.name}
                </button>
              ))}
              <button
                className="m-lang"
                aria-label={t("Ajouter une langue", "Add a language")}
                onClick={() => {
                  onClose();
                  openSettings("langs");
                }}
              >
                <Icon name="plus" size={16} />
              </button>
            </div>

            <div className="m-list">
              {entries.map((e) => (
                <button
                  key={e.key}
                  className={`m-entry ${view === e.view ? "on" : ""}`}
                  onClick={() => {
                    onClose();
                    e.run();
                  }}
                >
                  <Icon name={e.icon} size={20} />
                  <span>{e.label}</span>
                  {e.side && <small className="num">{e.side}</small>}
                </button>
              ))}
            </div>

            <div className="m-cards">
              <ImportQueueCard />
              <LingqCard />
              <BackupCard />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

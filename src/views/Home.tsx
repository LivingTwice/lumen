import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Cover, BookCover } from "../components/Cover";
import { Icon } from "../components/Icon";
import { useCompact } from "../components/MobileNav";
import { Town, useHour } from "../components/Town";
import { CountUp, EASE } from "../components/ui";
import { api } from "../lib/api";
import { bloom } from "../lib/bloom";
import { cleanTitle, fits, levelRange, useDiscover, useLevel } from "../lib/discover";
import { count, formatNumber, t } from "../lib/i18n";
import { inLang, STARTERS, starterCollection } from "../lib/langs";
import { bookView, formatLength, isBook, progressOf, readBook, type BookView } from "../lib/playlists";
import { openPreviewItem } from "../lib/preview";
import { useReview } from "../lib/review";
import { formatDuration, useApp, useLang } from "../lib/store";
import { SKIES } from "../lib/town";
import { youtubeId, youtubeThumbs } from "../lib/covers";
import type { DiscoverItem, LessonSummary, Playlist, Term } from "../lib/types";
import { CoverArt } from "../components/CoverArt";

type Shelf = { key: string; l: LessonSummary; b?: BookView };

const rise = (i: number) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay: 0.05 + i * 0.05, ease: EASE } });

/** Accueil : la ville de la langue étudiée, puis ce qu'il y a à faire maintenant. */
export function Home({ onOver }: { onOver(over: boolean): void }) {
  const lang = useLang();
  const known = useApp((s) => s.knownCount);
  const streak = useApp((s) => s.streak);
  const version = useApp((s) => s.libraryVersion);
  const go = useApp((s) => s.go);
  const openLesson = useApp((s) => s.openLesson);
  const openImport = useApp((s) => s.openImport);
  const compact = useCompact();
  const [lessons, setLessons] = useState<LessonSummary[] | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [words, setWords] = useState<Term[]>([]);
  const [learning, setLearning] = useState(0);
  const { due, later, loaded, load, lang: dueLang } = useReview();
  const feed = useDiscover((s) => s.feeds[lang]);
  const { level } = useLevel(lang);
  const sky = SKIES[useHour()];
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([api().lessonsList(lang), api().playlistsList(lang)])
      .then(([ls, ps]) => {
        if (!alive) return;
        setLessons(ls);
        setPlaylists(ps);
      })
      .catch(() => {});
    void load(lang);
    void useDiscover.getState().load(lang);
    void api()
      .termsList({ lang, filter: "learning", search: "", limit: 1, offset: 0 })
      .then((r) => alive && setLearning(r.total))
      .catch(() => {});
    // les fenêtres portent les mots connus : ceux d'avant d'abord, ils ont allumé le quai
    void api()
      .termsList({ lang, filter: "known", search: "", limit: 2400, offset: 0 })
      .then((r) => alive && setWords([...r.items].reverse()))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lang, version, load, known]);

  // la barre de navigation est transparente tant que la ville est derrière elle
  useEffect(() => {
    onOver(true);
    return () => onOver(false);
  }, [onOver]);
  const onScroll = () => {
    const el = scroller.current;
    if (el) onOver(el.scrollTop < 60);
  };

  const shelf = useMemo<Shelf[]>(() => {
    if (!lessons) return [];
    const byId = new Map(lessons.map((l) => [l.id, l]));
    const of = new Map<number, BookView>();
    for (const p of playlists.filter(isBook)) {
      const b = bookView(p, byId);
      if (b) for (const l of b.ls) of.set(l.id, b);
    }
    const seen = new Set<number>();
    const out: Shelf[] = [];
    for (const l of lessons) {
      const b = of.get(l.id);
      if (!b) out.push({ key: `l${l.id}`, l });
      else if (!seen.has(b.p.id)) {
        seen.add(b.p.id);
        out.push({ key: `b${b.p.id}`, l: b.at, b });
      }
    }
    return out;
  }, [lessons, playlists]);

  const now = shelf.find((s) => (s.b ? s.b.started && !s.b.completed : s.l.opened_at && !s.l.completed));
  const rest = shelf.filter((s) => s !== now && !(s.b ? s.b.completed : s.l.completed)).slice(0, 10);
  const finds = useMemo(() => {
    const all = (feed?.items ?? []).filter((it) => it.lesson_id === null && (it.shelf === "music" ? false : fits(it, level)));
    // une source ne remplit pas toute la rangée
    const per = new Map<string, number>();
    return all
      .sort((a, b) => b.published - a.published)
      .filter((it) => {
        const n = per.get(it.source) ?? 0;
        per.set(it.source, n + 1);
        return n < 2;
      })
      .slice(0, 10);
  }, [feed, level]);

  const open = (s: Shelf, e: React.MouseEvent) => {
    bloom(e.currentTarget);
    if (s.b) readBook(s.b);
    else openLesson(s.l.id);
  };
  const starter = async () => {
    const s = STARTERS[lang];
    const id = await api().lessonCreate({ lang, title: s.title, text: s.text, collection: starterCollection(), kind: "text" });
    useApp.getState().bumpLibrary();
    openLesson(id);
  };

  const mins = Math.floor((streak?.today_secs ?? 0) / 60);
  const goal = streak?.goal_min ?? 10;
  const ready = dueLang === lang && loaded;
  const pool = due.length ? due : later;

  return (
    <div className="view home" ref={scroller} onScroll={onScroll} style={{ ["--sky-ink" as string]: sky.ink, ["--sky-paper" as string]: sky.sky[1] }}>
      <section className="home-hero">
        <Town lang={lang} known={known} learning={learning} beacon={!!streak?.today_done} words={words} onWord={(w) => useApp.getState().openWord(w.term)} />
        <div className="home-count" data-tour="town">
          <h1 className="num">
            <CountUp value={known} />
          </h1>
          <p>{t(`${known > 1 ? "mots connus" : "mot connu"} ${inLang(lang)}`, `${known === 1 ? "word" : "words"} known ${inLang(lang)}`)}</p>
          <div className="home-legend" data-tour="streak">
            {learning > 0 && (
              <button onClick={() => go("vocab")}>
                <span className="pane-glyph s2" />
                {t(`${formatNumber(learning)} à l'étude`, `${formatNumber(learning)} learning`)}
              </button>
            )}
            <button onClick={() => go("progress")}>
              <Lighthouse on={!!streak?.today_done} />
              {streak?.today_done ? t(`${mins} min aujourd'hui`, `${mins} min today`) : t(`${mins} min sur ${goal}`, `${mins} of ${goal} min`)}
              {streak && streak.current > 1 && <span className="home-days">{count(streak.current, "jour", "jours", "day", "days")}</span>}
            </button>
          </div>
        </div>
      </section>

      <div className="home-body">
        {lessons && shelf.length === 0 ? (
          <motion.section className="home-start" {...rise(0)}>
            <h2>{t("Que voulez-vous lire ?", "What would you like to read?")}</h2>
            <div className="home-start-row">
              <button className="start-card" onClick={() => void starter()}>
                <strong>{STARTERS[lang].title}</strong>
                <span>{t("Un court texte pour commencer", "A short text to begin with")}</span>
              </button>
              <button className="start-card" onClick={() => go("discover")}>
                <strong>{t("Découvrir", "Discover")}</strong>
                <span>{t("Vidéos, podcasts et articles à votre niveau", "Videos, podcasts and articles at your level")}</span>
              </button>
              <button className="start-card" onClick={() => openImport()}>
                <strong>{t("Importer", "Import")}</strong>
                <span>{t("Un lien, un livre, un fichier audio", "A link, a book, an audio file")}</span>
              </button>
            </div>
          </motion.section>
        ) : (
          <div className="home-now">
            {now && <NowCard s={now} onOpen={open} />}
            {ready && pool.length > 0 && <ReviewCard due={due.length} pool={pool} />}
          </div>
        )}

        {finds.length > 0 && (
          <motion.section {...rise(2)}>
            <div className="sec-head">
              <h2>{t("À votre niveau", "At your level")}</h2>
              <button className="text-btn" onClick={() => go("discover")}>
                {t("Tout voir", "See all")}
              </button>
            </div>
            <div className="rail">
              {finds.map((it) => (
                <FindTile key={it.id} it={it} />
              ))}
            </div>
          </motion.section>
        )}

        {rest.length > 0 && (
          <motion.section {...rise(3)}>
            <div className="sec-head">
              <h2>{t("Dans votre bibliothèque", "In your library")}</h2>
              <button className="text-btn" onClick={() => go("library")}>
                {t("Tout voir", "See all")}
              </button>
            </div>
            <div className="rail">
              {rest.map((s) => (
                <button key={s.key} className="tile" onClick={(e) => open(s, e)}>
                  {s.b ? <BookCover lesson={s.b.ls[0]} title={s.b.p.name} progress={s.b.progress} /> : <Cover lesson={s.l} progress={progressOf(s.l)} duration={s.l.has_media ? s.l.duration : 0} bare={!s.l.has_media} />}
                  <strong>{s.b ? s.b.p.name : s.l.title}</strong>
                  <span>{s.b ? count(s.b.ls.length, "chapitre", "chapitres", "chapter", "chapters") : count(s.l.new_words, "mot nouveau", "mots nouveaux", "new word", "new words")}</span>
                </button>
              ))}
            </div>
          </motion.section>
        )}
        {compact && <div style={{ height: 40 }} />}
      </div>
    </div>
  );
}

/** La lecture en cours, en grand. */
function NowCard({ s, onOpen }: { s: Shelf; onOpen(s: Shelf, e: React.MouseEvent): void }) {
  const { l, b } = s;
  const p = b ? b.progress : progressOf(l);
  const left = l.has_media && l.duration > 0 ? t(`encore ${formatLength(l.duration - l.position)}`, `${formatLength(l.duration - l.position)} left`) : count(l.new_words, "mot nouveau", "mots nouveaux", "new word", "new words");
  return (
    <motion.button className="now-card" onClick={(e) => onOpen(s, e)} {...rise(0)}>
      {b ? <BookCover lesson={b.ls[0]} title={b.p.name} bare /> : <Cover lesson={l} bare big />}
      <span className="now-body">
        <span className="now-from">{b ? b.p.name : l.collection || t("Reprendre", "Resume")}</span>
        <strong>{l.title}</strong>
        <span className="now-text">{l.excerpt}</span>
        <span className="now-foot">
          <span className="now-go">
            <Icon name="play" size={15} />
          </span>
          <span className="bar">
            <i style={{ width: `${Math.max(2, p * 100)}%` }} />
          </span>
          <span className="muted num">{left}</span>
        </span>
      </span>
    </motion.button>
  );
}

/** Les mots à revoir, avec un avant-goût. */
function ReviewCard({ due, pool }: { due: number; pool: Term[] }) {
  const go = useApp((s) => s.go);
  return (
    <motion.button className="rev-card" onClick={() => go("review")} {...rise(1)}>
      <span className="rev-head">
        <strong className="num">{due ? formatNumber(due) : t("À jour", "Up to date")}</strong>
        <span>{due ? t(due > 1 ? "mots à revoir" : "mot à revoir", due > 1 ? "words to review" : "word to review") : t("prendre de l'avance", "get ahead")}</span>
      </span>
      <span className="rev-words" aria-hidden="true">
        {pool.slice(0, 14).map((w) => (
          <span key={w.term} className={`rev-word s${w.status}`}>
            {w.term}
          </span>
        ))}
      </span>
      <span className="btn primary rev-go">{t("Réviser", "Review")}</span>
    </motion.button>
  );
}

function FindTile({ it }: { it: DiscoverItem }) {
  const yt = youtubeId(it.url);
  const src = it.image || (yt ? youtubeThumbs(yt)[1] : "");
  const [ok, setOk] = useState(true);
  const seed = [...it.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <button className="tile" onClick={() => openPreviewItem(it)}>
      <span className="cover-box">
        <span className="cover">
          {src && ok ? <img className="cover-img on" src={src} alt="" draggable={false} loading="lazy" onError={() => setOk(false)} /> : <CoverArt seed={seed} hue={seed % 360} />}
          {it.duration > 0 && <span className="cover-kind num">{formatDuration(it.duration)}</span>}
        </span>
      </span>
      <strong dir="auto">{cleanTitle(it.title)}</strong>
      <span>
        {it.source_name} · {levelRange(it)}
      </span>
    </button>
  );
}

/** Le phare, en petit : allumé quand l'objectif du jour est atteint. */
export function Lighthouse({ on, size = 18 }: { on: boolean; size?: number }) {
  return (
    <svg className={`lighthouse ${on ? "on" : ""}`} width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      {on && <path d="M9 4.4L0 .8v7.2zM9 4.4l9-3.6v7.2z" fill="var(--light-strong)" opacity=".75" />}
      <path d="M7.2 6.4h3.6l1.5 11.1H5.7z" fill="currentColor" opacity=".85" />
      <rect x="7.4" y="2.8" width="3.2" height="3" rx=".6" fill={on ? "var(--light-strong)" : "currentColor"} opacity={on ? 1 : 0.4} />
    </svg>
  );
}

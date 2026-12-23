import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CoverArt } from "../components/CoverArt";
import { Icon } from "../components/Icon";
import { prefetchStream } from "../components/Preview";
import { Menu, Mark, ScrollTop, Segmented } from "../components/ui";
import { formatWhen } from "../lib/backup";
import { youtubeId } from "../lib/covers";
import { LEVELS, ago, cleanTitle, fits, isNew, levelName, levelRange, markSeen, openSource, seenAt, unitsLabel, useDiscover, useLevel } from "../lib/discover";
import { count, t } from "../lib/i18n";
import { useImports } from "../lib/imports";
import { useLessonOf } from "../lib/known";
import { inLang } from "../lib/langs";
import { fromItem, jobOf, usePreview } from "../lib/preview";
import { activeFilters, useFilters, useSearch } from "../lib/search";
import { formatDuration, useApp, useLang } from "../lib/store";
import type { DiscoverItem, LangCode } from "../lib/types";
import { JobBadge, SearchBar, SearchResults, filterFinds, seedOf } from "./discover/Search";

type Kind = "all" | "video" | "audio" | "text";

/** Éléments au plus par rayon. */
const SHELF_MAX = 18;
/** Trouvailles filtrées affichées d'un coup, puis par « Voir plus ». */
const BROWSE_BATCH = 36;

function kindLabel(it: DiscoverItem): string {
  if (it.shelf === "music") return t("Chanson", "Song");
  if (it.kind === "video") return t("Vidéo", "Video");
  return it.kind === "audio" ? "Podcast" : "Article";
}

/** « Voir sur YouTube », « Écouter sur le site », « Lire sur le site ». */
function sourceLabel(it: DiscoverItem): string {
  if (youtubeId(it.url)) return t("Voir sur YouTube", "Watch on YouTube");
  return it.kind === "text" ? t("Lire sur le site", "Read on the site") : t("Écouter sur le site", "Listen on the site");
}

/** Toucher un élément : la leçon s'il en est déjà une, sinon l'aperçu (regarder, écouter, lire). */
function useOpenItem() {
  const openLesson = useApp((s) => s.openLesson);
  const open = usePreview((s) => s.open);
  return (it: DiscoverItem) => (it.lesson_id ? openLesson(it.lesson_id) : open(fromItem(it)));
}

/** Une vidéo survolée un instant se prépare : l'aperçu s'ouvrira aussitôt. */
function useWarm(it: DiscoverItem) {
  const timer = useRef<number | null>(null);
  return {
    onMouseEnter: () => {
      if (it.lesson_id || it.kind !== "video" || !youtubeId(it.url)) return;
      timer.current = window.setTimeout(() => void prefetchStream(it.url, false).catch(() => {}), 450);
    },
    onMouseLeave: () => timer.current !== null && window.clearTimeout(timer.current),
  };
}

/** Niveau, écrit sur l'image ; une chanson n'en a pas. */
function LevelChip({ item }: { item: Pick<DiscoverItem, "lo" | "hi" | "shelf"> }) {
  if (item.shelf === "music") return null;
  return (
    <span className="lv-chip" title={t(`Niveau ${levelRange(item)}`, `Level ${levelRange(item)}`)}>
      {levelRange(item)}
    </span>
  );
}

/** Image de l'élément : la sienne, sinon l'œuvre générée. Un podcast (image carrée) flotte sur son propre reflet flou. */
function FindThumb({ item, big = false }: { item: DiscoverItem; big?: boolean }) {
  const yt = youtubeId(item.url);
  const sources = useMemo(() => [item.image, yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : ""].filter(Boolean), [item.image, yt]);
  const [stage, setStage] = useState(0);
  const [shown, setShown] = useState<string | null>(null);
  const src = sources[stage];
  const square = item.kind === "audio";

  return (
    <div className={`find-thumb ${big ? "big" : ""} ${square ? "square" : ""}`}>
      <CoverArt seed={seedOf(item.id)} hue={seedOf(item.source) % 360} />
      {src && square && <img className={`find-backdrop ${shown === src ? "on" : ""}`} src={src} alt="" aria-hidden="true" draggable={false} />}
      {src && (
        <img
          key={src}
          className={`find-img ${shown === src ? "on" : ""}`}
          src={src}
          alt=""
          draggable={false}
          onLoad={(e) => {
            // YouTube renvoie une vignette grise de 120 px quand l'image demandée n'existe pas
            if (yt && e.currentTarget.naturalWidth < 200) setStage((s) => s + 1);
            else setShown(src);
          }}
          onError={() => setStage((s) => s + 1)}
        />
      )}
      <LevelChip item={item} />
      <span className="cover-kind num">{item.duration > 0 ? formatDuration(item.duration) : kindLabel(item)}</span>
    </div>
  );
}

function FindCard({ item, lang, index, intro, seen }: { item: DiscoverItem; lang: LangCode; index: number; intro: boolean; seen: number }) {
  const [menu, setMenu] = useState(false);
  const open = useOpenItem();
  const warm = useWarm(item);
  const hide = useDiscover((s) => s.hide);
  const enqueue = useImports((s) => s.enqueue);
  const song = item.shelf === "music" && !!item.track;
  const title = song ? item.track : cleanTitle(item.title);
  return (
    // l'enveloppe porte l'apparition (motion), la carte garde son survol en CSS
    <motion.div
      className="find-cell"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: intro ? Math.min(index, 7) * 0.035 : 0, duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className={`find-card ${item.lesson_id ? "done" : ""}`} {...warm}>
        <button className="lesson-hit" onClick={() => open(item)} aria-label={item.lesson_id ? t(`Ouvrir ${title}`, `Open ${title}`) : t(`Aperçu de ${title}`, `Preview ${title}`)} />
        <FindThumb item={item} />
        {isNew(item, seen) && <span className="find-new">{t("Nouveau", "New")}</span>}
        {item.lesson_id ? (
          <span className="find-done">
            <Icon name="check" size={12} stroke={2.4} /> {t("Dans la bibliothèque", "In your library")}
          </span>
        ) : (
          <span className="hit-badges">
            <JobBadge jobKey={item.url} />
          </span>
        )}
        <div className="find-body">
          <h3 className="find-title" dir="auto">
            {title}
          </h3>
          <p className="lesson-from">
            <span className="from-name">{song ? item.artist : item.source_name}</span>
            {item.published > 0 && <span>{ago(item.published)}</span>}
          </p>
        </div>
        <div className="lesson-menu">
          <Menu
            open={menu}
            onClose={() => setMenu(false)}
            align="right"
            anchor={
              <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label={t("Options", "Options")}>
                <Icon name="more" size={18} stroke={2.6} />
              </button>
            }
          >
            {!item.lesson_id && (
              <button className="menu-item" onClick={() => (setMenu(false), enqueue(jobOf(fromItem(item), lang)))}>
                <Icon name="plus" size={16} /> {t("En faire une leçon", "Make it a lesson")}
              </button>
            )}
            <button className="menu-item" onClick={() => (setMenu(false), void openSource(item.page || item.url))}>
              <Icon name="external" size={16} /> {sourceLabel(item)}
            </button>
            <div className="menu-sep" />
            <button className="menu-item" onClick={() => (setMenu(false), void hide(lang, item))}>
              <Icon name="ban" size={16} /> {t("Ne plus proposer", "Don't suggest again")}
            </button>
          </Menu>
        </div>
      </div>
    </motion.div>
  );
}

/** Un rayon : une rangée qui défile, avec ses flèches et ses bords fondus. */
function Shelf({ title, items, lang, seen, intro }: { title: string; items: DiscoverItem[]; lang: LangCode; seen: number; intro: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const update = () => {
    const el = track.current;
    if (el) setEdges({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  useEffect(() => {
    update();
    const el = track.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items.length]);
  const page = (dir: 1 | -1) => {
    const el = track.current;
    el?.scrollBy({ left: dir * el.clientWidth * 0.86, behavior: "smooth" });
  };
  return (
    <section className="shelf">
      <header className="shelf-head">
        <h3>{title}</h3>
        {!(edges.start && edges.end) && (
          <div className="shelf-nav">
            <button className="icon-btn" disabled={edges.start} onClick={() => page(-1)} aria-label={t("Précédents", "Previous")}>
              <Icon name="left" size={17} />
            </button>
            <button className="icon-btn" disabled={edges.end} onClick={() => page(1)} aria-label={t("Suivants", "Next")}>
              <Icon name="right" size={17} />
            </button>
          </div>
        )}
      </header>
      <div className={`shelf-track ${edges.start ? "at-start" : ""} ${edges.end ? "at-end" : ""}`} ref={track} onScroll={update}>
        {items.map((it, i) => (
          <FindCard key={it.id} item={it} lang={lang} index={i} intro={intro} seen={seen} />
        ))}
      </div>
    </section>
  );
}

/** « À la une pour vous » : la plus belle trouvaille du jour, à votre niveau. */
function FindHero({ item, lang }: { item: DiscoverItem; lang: LangCode }) {
  const open = useOpenItem();
  const warm = useWarm(item);
  const enqueue = useImports((s) => s.enqueue);
  const verb = item.kind === "text" ? t("Lire", "Read") : item.kind === "audio" ? t("Écouter", "Listen") : t("Regarder", "Watch");
  const facts = [item.source_name, item.published > 0 ? ago(item.published) : ""].filter(Boolean);
  return (
    <motion.div
      className="find-hero"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
    >
      <button className="find-hero-media" onClick={() => open(item)} aria-label={cleanTitle(item.title)} {...warm}>
        <FindThumb item={item} big />
        {!item.lesson_id && item.kind !== "text" && (
          <span className="find-hero-play" aria-hidden="true">
            <Icon name="play" size={26} />
          </span>
        )}
      </button>
      <div className="find-hero-body">
        <h2 dir="auto">{cleanTitle(item.title)}</h2>
        <p className="find-hero-facts num">{facts.join(" · ")}</p>
        {item.summary && (
          <p className="find-hero-text" dir="auto">
            {item.summary}
          </p>
        )}
        <div className="find-hero-foot">
          <button className="btn primary lg" onClick={() => open(item)}>
            {item.lesson_id ? t("Ouvrir la leçon", "Open the lesson") : verb}
          </button>
          {!item.lesson_id && (
            <button className="btn soft lg" onClick={() => enqueue(jobOf(fromItem(item), lang))}>
              {t("En faire une leçon", "Make it a lesson")}
            </button>
          )}
          <JobBadge jobKey={item.url} />
        </div>
      </div>
    </motion.div>
  );
}

/** Première lecture des sources : des cartes vides, et où on en est. */
function Searching({ progress, tools }: { progress: number; tools: boolean }) {
  return (
    <div className="disc-searching">
      <div className="disc-searching-head">
        <Mark size={24} busy />
        <strong>{tools ? t("Installation des composants vidéo, une seule fois", "Installing the video components, just once") : t("Lecture des chaînes, podcasts et journaux", "Reading channels, podcasts and newspapers")}</strong>
        <div className="bar live">
          <i style={{ width: `${Math.max(6, progress)}%` }} />
        </div>
      </div>
      <div className="shelf-track ghost" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="find-ghost">
            <div className="find-ghost-img" />
            <i />
            <i />
          </div>
        ))}
      </div>
    </div>
  );
}

export function Discover({ lang }: { lang: LangCode }) {
  const feed = useDiscover((s) => s.feeds[lang]);
  const busy = useDiscover((s) => s.busy[lang]);
  const refresh = useDiscover((s) => s.refresh);
  const ensure = useDiscover((s) => s.ensure);
  const { level, auto, estimated, estimate, setLevel } = useLevel(lang);
  const [kind, setKind] = useState<Kind>("all");
  // dernière visite : les « Nouveau » restent visibles pendant toute celle-ci
  const [seen] = useState(() => seenAt(lang));
  const [intro, setIntro] = useState(true);
  const query = useSearch((s) => s.query);
  const clearSearch = useSearch((s) => s.clear);
  const searchLang = useSearch((s) => s.lang);

  useEffect(() => {
    void ensure(lang);
  }, [lang, ensure]);
  // une recherche faite dans une autre langue ne reste pas affichée
  useEffect(() => {
    if (searchLang && searchLang !== lang) clearSearch();
  }, [lang, searchLang, clearSearch]);
  // vu : ce qui est à l'écran ne compte plus comme nouveau, ni après une lecture faite sous les yeux, ni en partant
  const refreshedAt = feed?.refreshed_at ?? 0;
  useEffect(() => {
    const timer = window.setTimeout(() => markSeen(lang), 1500);
    return () => {
      window.clearTimeout(timer);
      markSeen(lang);
    };
  }, [lang, refreshedAt]);
  useEffect(() => {
    if (!feed?.items.length || !intro) return;
    const timer = window.setTimeout(() => setIntro(false), 1200);
    return () => window.clearTimeout(timer);
  }, [feed, intro]);

  // déjà dans la bibliothèque : la leçon reliée, ou une leçon de même origine (même page,
  // même vidéo, même chanson) importée autrement ; une leçon supprimée ne compte plus
  const lessonOf = useLessonOf(lang);
  const items = useMemo(
    () =>
      (feed?.items ?? []).map((it) => {
        const song = it.shelf === "music" ? { artist: it.artist, title: it.track } : {};
        const lesson = lessonOf({ url: it.url, page: it.page, lesson: it.lesson_id, ...song });
        return lesson === it.lesson_id ? it : { ...it, lesson_id: lesson };
      }),
    [feed, lessonOf],
  );

  // une lecture d'arrière-plan sans rien à relire ne s'affiche pas
  const working = (!!busy && busy.stage !== "") || !!feed?.refreshing;
  const autoOn = useApp((s) => s.settings.discover_auto) !== "0";
  const shown = useMemo(() => items.filter((it) => kind === "all" || it.kind === kind || (kind === "audio" && it.shelf === "music")), [items, kind]);
  const atLevel = useMemo(() => shown.filter((it) => it.shelf !== "music" && fits(it, level)), [shown, level]);
  // trouvailles qui répondent à la recherche en ligne
  const q = query.trim().toLowerCase();
  const local = useMemo(
    () => (q ? items.filter((it) => [it.title, it.source_name, it.artist, it.track].some((x) => x.toLowerCase().includes(q))).slice(0, 12) : []),
    [items, q],
  );

  // à la une : une nouveauté pour apprenants, en vidéo de préférence, pas encore importée
  const hero = useMemo(() => {
    const fresh = atLevel.filter((it) => !it.lesson_id && Date.now() / 1000 - it.published < 14 * 86400);
    const score = (it: DiscoverItem) => (it.shelf === "learn" ? 2 : 0) + (it.kind === "video" ? 1 : 0) + (it.image ? 1 : 0) + it.published / 1e10;
    return [...(fresh.length ? fresh : atLevel.filter((it) => !it.lesson_id))].sort((a, b) => score(b) - score(a))[0] ?? null;
  }, [atLevel]);

  const shelves = useMemo(() => {
    const rest = atLevel.filter((it) => it.id !== hero?.id);
    const of = (shelf: DiscoverItem["shelf"]) => rest.filter((it) => it.shelf === shelf).slice(0, SHELF_MAX);
    const next = level < 5 ? shown.filter((it) => it.shelf !== "music" && it.lo === level + 1).slice(0, SHELF_MAX) : [];
    // chansons : à tous les niveaux, les plus récentes d'abord
    const songs = shown.filter((it) => it.shelf === "music").slice(0, SHELF_MAX);
    return [
      { id: "learn", title: t("Pour apprendre", "For learners"), items: of("learn") },
      {
        id: "news",
        title: t("Actualités", "News"),
        items: of("news"),
      },
      {
        id: "music",
        title: t("Chansons du moment", "Top songs"),
        items: songs,
      },
      { id: "culture", title: t("Culture", "Culture"), items: of("culture") },
      {
        id: "next",
        title: t(`Un pas plus loin : ${levelName(level + 1)}`, `One step further: ${levelName(level + 1)}`),
        items: next,
      },
    ].filter((s) => s.items.length > 0);
  }, [atLevel, shown, hero, level]);

  // tri ou filtres choisis sans recherche : toutes les trouvailles à ce niveau, en une grille
  const filters = useFilters();
  const browsing = filters.sort !== "relevance" || activeFilters(filters) > 0;
  const browsed = useMemo(
    () => (browsing ? filterFinds(shown.filter((it) => it.shelf === "music" || fits(it, level)), filters) : []),
    [browsing, shown, level, filters],
  );
  const [browseLimit, setBrowseLimit] = useState(BROWSE_BATCH);
  useEffect(() => setBrowseLimit(BROWSE_BATCH), [filters, level, kind, lang]);

  const sourceNames = useMemo(() => [...new Set((feed?.items ?? []).map((it) => it.source_name))], [feed]);
  const first = !feed || (feed.refreshed_at === 0 && feed.items.length === 0);

  const renderLocal = (items: DiscoverItem[]) => (
    <div className="shelf-track hit-row">
      {items.map((it, i) => (
        <FindCard key={it.id} item={it} lang={lang} index={i} intro={false} seen={seen} />
      ))}
    </div>
  );

  return (
    <div className="discover">
      <SearchBar lang={lang} />

      {query ? (
        <SearchResults lang={lang} local={local} onBack={clearSearch} renderLocal={renderLocal} />
      ) : (
        <>
          <div className="disc-controls" data-tour="discover">
            <div className="disc-level">
              <span className="label">{t("Niveau", "Level")}</span>
              <Segmented
                id="disc-level"
                label={t("Votre niveau", "Your level")}
                value={String(level)}
                onChange={(v) => setLevel(Number(v) === estimated ? null : Number(v))}
                options={LEVELS.map((name, i) => ({ value: String(i + 1), label: name }))}
              />
              {auto ? (
                <span className="disc-level-hint" title={t(`${estimate.forms} formes connues, regroupées par mot de base`, `${estimate.forms} known forms, grouped by base word`)}>
                  {t(`d'après ${unitsLabel(estimate)}`, `from ${unitsLabel(estimate)}`)}
                </span>
              ) : (
                <button className="text-btn" onClick={() => setLevel(null)}>
                  {t(`Revenir à ${levelName(estimated)}`, `Back to ${levelName(estimated)}`)}
                </button>
              )}
            </div>
            <div className="disc-side">
              <Segmented
                id="disc-kind"
                label={t("Type de contenu", "Kind of content")}
                value={kind}
                onChange={(v) => setKind(v as Kind)}
                options={[
                  { value: "all", label: t("Tout", "All") },
                  { value: "video", label: t("Vidéos", "Videos") },
                  { value: "audio", label: "Audio" },
                  { value: "text", label: t("Textes", "Texts") },
                ]}
              />
              <button
                className="icon-btn"
                disabled={working}
                onClick={() => void refresh(lang)}
                aria-label={t("Actualiser", "Refresh")}
                title={
                  working
                    ? busy?.stage === "tools"
                      ? t("Installation des composants vidéo…", "Installing the video components…")
                      : t("Recherche de nouveautés…", "Looking for new finds…")
                    : feed?.refreshed_at
                      ? t(`Actualiser (dernière fois ${formatWhen(feed.refreshed_at)})`, `Refresh (last time ${formatWhen(feed.refreshed_at)})`)
                      : t("Actualiser", "Refresh")
                }
              >
                <span className={`disc-refresh-icon ${working ? "turning" : ""}`}>
                  <Icon name="refresh" size={18} />
                </span>
              </button>
            </div>
          </div>

          {first ? (
            working ? (
              <Searching progress={busy?.progress ?? 0} tools={busy?.stage === "tools"} />
            ) : (
              <div className="empty disc-empty">
                <Mark size={44} />
                <h3>{autoOn ? t("Les sources n'ont pas répondu", "The sources didn't answer") : t(`Des leçons ${inLang(lang)}`, `Lessons ${inLang(lang)}`)}</h3>
                {autoOn && <p>{t("Vérifiez la connexion à Internet", "Check your Internet connection")}</p>}
                <button className="btn primary lg" onClick={() => void refresh(lang)}>
                  {autoOn ? t("Réessayer", "Try again") : t("Chercher maintenant", "Look now")}
                </button>
              </div>
            )
          ) : (
            <AnimatePresence mode="wait">
              {browsing ? (
                <motion.div
                  key={`browse-${level}-${kind}-${filters.sort}-${filters.when}-${filters.length}-${filters.hideKnown}`}
                  className="disc-results disc-browse"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <header className="shelf-head">
                    <h3 className="num">{count(browsed.length, "résultat", "résultats", "result", "results")}</h3>
                  </header>
                  {browsed.length > 0 ? (
                    <div className="hit-grid disc-browse-grid">
                      {browsed.slice(0, browseLimit).map((it, i) => (
                        <FindCard key={it.id} item={it} lang={lang} index={i % BROWSE_BATCH} intro={i < BROWSE_BATCH} seen={seen} />
                      ))}
                    </div>
                  ) : (
                    <div className="empty disc-empty">
                      <p>{t("Élargissez la période ou la durée, ou cherchez en ligne", "Widen the period or the length, or search online")}</p>
                    </div>
                  )}
                  {browsed.length > browseLimit && (
                    <div className="hit-more">
                      <button className="btn soft" onClick={() => setBrowseLimit((n) => n + BROWSE_BATCH)}>
                        {t("Voir plus", "Show more")}
                      </button>
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key={`${level}-${kind}`}
                  className="disc-results"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  {hero && <FindHero item={hero} lang={lang} />}
                  {shelves.map((s) => (
                    <Shelf key={s.id} title={s.title} items={s.items} lang={lang} seen={seen} intro={intro} />
                  ))}
                  {!hero && shelves.length === 0 && (
                    <div className="empty disc-empty">
                      <Mark size={40} />
                      <h3>{t(`Rien au niveau ${levelName(level)} aujourd'hui`, `Nothing at level ${levelName(level)} today`)}</h3>
                      <div className="empty-actions">
                        {level > 1 && (
                          <button className="btn soft" onClick={() => setLevel(level - 1)}>
                            {levelName(level - 1)}
                          </button>
                        )}
                        {level < 5 && (
                          <button className="btn soft" onClick={() => setLevel(level + 1)}>
                            {levelName(level + 1)}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          )}

          {sourceNames.length > 0 && (
            <details className="disc-credits">
              <summary className="num">{count(sourceNames.length, "source", "sources", "source", "sources")}</summary>
              {sourceNames.join(", ")}
            </details>
          )}
        </>
      )}
    </div>
  );
}

/** La vue Découvrir, à part dans la barre latérale : la recherche en ligne, puis ce que les sources proposent. */
export function DiscoverView() {
  const lang = useLang();
  const scroller = useRef<HTMLDivElement>(null);
  return (
    <>
      <div className="titlebar drag" data-tauri-drag-region />
      <div className="view" ref={scroller}>
        <div className="view-inner">
          <header className="page-head">
            <h1>{t("Découvrir", "Discover")}</h1>
          </header>
          {/* une langue, une page : filtres, « Nouveau » et arrivée des cartes repartent de zéro */}
          <Discover key={lang} lang={lang} />
        </div>
      </div>
      <ScrollTop target={scroller} />
    </>
  );
}

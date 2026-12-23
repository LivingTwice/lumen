import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Avatar } from "../components/Avatar";
import { Icon, type IconName } from "../components/Icon";
import { useCompact } from "../components/MobileNav";
import { sampleFor, splitWords } from "../components/Guide";
import { Mark, Segmented, Switch } from "../components/ui";
import { Town } from "../components/Town";
import { api, isTauri } from "../lib/api";
import { useBackup } from "../lib/backup";
import { confirmAsk } from "../lib/dialogs";
import { openShortcuts } from "../lib/menu";
import { count, formatNumber, t, type UiLang } from "../lib/i18n";
import { LANGS, STARTERS, inLang, langInfo, langLower, starterCollection, theLang } from "../lib/langs";
import { useDictStatus } from "../lib/dicts";
import { LEVELS, levelName, openSource, unitsLabel, useLevel } from "../lib/discover";
import { useLingq } from "../lib/lingq";
import { isIOS, isIPad, isWindows } from "../lib/platform";
import { PROFILES, useRecommendedProfile } from "../lib/profiles";
import { formatBytes, useApp, type SettingsTab, useLang, useLangs } from "../lib/store";
import { naturalVoiceFor, naturalVoices, naturalVoiceSpeaks, pronounce } from "../lib/pronounce";
import { loadVoices, sayWord, voicesFor } from "../lib/tts";
import { useUpdate } from "../lib/updater";
import { panelMode, panelOptions, readerLook, readFont, SIZE_MAX, SIZE_MIN } from "../lib/reading";
import { FontPicker, LayoutPicker, PaperPicker, lineHeightOptions, widthOptions } from "./reader/Display";
import type { GpuInfo, LangCode, ModelRow } from "../lib/types";
import { BackupSection } from "./BackupSection";
import { StorageSection } from "./StorageSection";
import { LingqSection } from "./LingqSection";
import { EnginePicker, OnlineSection } from "./OnlineSection";
import { useOnline } from "../lib/online";
import { PodcastSection } from "./PodcastSection";
import { ProfileSection } from "./ProfileSection";
import { useUser } from "../lib/user";
import { shortName, writerFor } from "../lib/writers";

/* Réglages : un menu de catégories à gauche, une page par catégorie à droite.
   Chaque page ne montre que son domaine ; la recherche du menu retrouve un réglage. */

const EASE = [0.22, 1, 0.36, 1] as const;
/** Dépôt public du code de Lumen (GPL-3.0). */
const SOURCE_URL = "https://github.com/LivingTwice/lumen";

interface Tab {
  id: SettingsTab;
  icon: IconName | "orb";
  label: string;
  /** mots de la recherche, dans les deux langues */
  keys: string;
}

/** Les pages, dans l'ordre du menu, rangées par groupe. */
const groups = (): { title: string | null; tabs: Tab[] }[] => [
  {
    title: null,
    tabs: [
      {
        id: "profile",
        icon: "user",
        label: t("Profil", "Profile"),
        keys: "profil nom prenom pseudo avatar photo image initiale teinte couleur motivation pourquoi apprendre centres interet passions loisirs accords feminin masculin chat icloud profile name first nickname picture photo initial hue color motivation why learning interests hobbies agreement feminine masculine gender",
      },
    ],
  },
  {
    title: null,
    tabs: [
      {
        id: "general",
        icon: "settings",
        label: t("Général", "General"),
        keys: "langue interface francais anglais theme apparence clair sombre systeme bibliotheque presentation cartes grandes petites liste finder tri language french english appearance light dark system library view cards large small list sort",
      },
    ],
  },
  {
    title: t("Apprendre", "Learning"),
    tabs: [
      {
        id: "langs",
        icon: "globe",
        label: t("Langues", "Languages"),
        keys: "langues etudiees ajouter retirer dictionnaire hors ligne languages study add remove dictionary offline",
      },
      {
        id: "reading",
        icon: "book",
        label: t("Lecture", "Reading"),
        keys:
          "lecture page pages defilement mise en page police taille texte couleur papier sepia crepuscule nuit encre interligne largeur lignes marquage teinte soulignement terminer connus traduire phrase prononcer automatique panneau mot flottant droite immersion petit ecran tourner pages audio voix suivre lanterne reading layout scroll font size color paper sepia dusk night ink line spacing width highlighting tint underline finish known translate sentence pronounce panel word floating docked immersion small screen turn pages playback audio voice follow lantern aa",
      },
      {
        id: "voice",
        icon: "speaker",
        label: t("Voix", "Voice"),
        keys: "voix naturelle supertonic systeme lecture a voix haute prononciation audio natural voice system read aloud pronunciation speech",
      },
      {
        id: "discover",
        icon: "sparkle",
        label: t("Découvrir", "Discover"),
        keys: "decouvrir sources niveau a1 a2 b1 b2 c1 chaque jour podcasts videos articles chansons musique recherche youtube lemmes mots differents discover level daily songs music search lemmas",
      },
      {
        id: "podcasts",
        icon: "podcast",
        label: t("Podcasts", "Podcasts"),
        keys: "podcasts podcast gemini notebook notebooklm google ai studio cle api voix creer sur mesure sujet niveau duree key voices create custom topic level length",
      },
    ],
  },
  {
    title: t("Sur ce Mac", "On this Mac"),
    tabs: [
      {
        id: "ai",
        icon: "cpu",
        label: t("IA", "AI"),
        keys: "ia locale modele modeles qwen whisper asr transcription interlocuteurs voix qui parle repliques conversation dialogue pyannote titanet speakers who speaks replies traduction chat profil leger equilibre maximum telecharger en ligne api cle fournisseur deepseek gemini nvidia nemotron gratuit mistral openai chatgpt claude anthropic openrouter ollama lm studio serveur abonnement carte graphique gpu vulkan processeur nvidia geforce amd radeon intel local ai model models translation profile light balanced download online key provider free server subscription graphics card processor",
      },
      {
        id: "videos",
        icon: "video",
        label: t("Vidéos en ligne", "Online videos"),
        keys: "videos en ligne youtube dailymotion navigateur cookies yt-dlp composants online videos browser components",
      },
    ],
  },
  {
    title: t("Vos données", "Your data"),
    tabs: [
      {
        id: "backup",
        icon: "cloud",
        label: t("Sauvegarde", "Backup"),
        keys: "sauvegarde icloud drive dropbox google drive onedrive box proton pcloud nextcloud nuage cloud dossier cle usb disque emplacement restaurer historique audio videos synchroniser synchronisation fusionner appareils iphone ipad mac backup folder usb disk location restore history sync merge devices",
      },
      {
        id: "storage",
        icon: "disk",
        label: t("Stockage", "Storage"),
        keys: "stockage espace disque place occupee go mo videos sons audio compression compresser alleger allegement leger lourd hevc h265 aac mono qualite originale compacte 720p 1080p modeles dictionnaires storage disk space used compress lighten lighter heavy quality original compact models dictionaries",
      },
      {
        id: "lingq",
        icon: "import",
        label: "LingQ",
        keys: "lingq import cle api vocabulaire lecons key vocabulary lessons",
      },
    ],
  },
  {
    title: null,
    tabs: [
      {
        id: "about",
        icon: "orb",
        label: t("À propos", "About"),
        keys: "a propos version mises a jour nouveautes visite guidee guide raccourcis clavier touches accueil credits dossier donnees about updates what's new whats new tour keyboard shortcuts keys welcome credits data folder code source logiciel libre licence gpl github source code free software license open source",
      },
    ],
  },
];

/** Sans accents ni majuscules, pour la recherche. */
function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function matches(tab: Tab, q: string): boolean {
  const hay = fold(`${tab.label} ${tab.keys}`);
  return fold(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

/** Petit voyant d'une catégorie : téléchargement en cours, à faire, mise à jour. */
function useBadges(): Partial<Record<SettingsTab, "busy" | "warn" | "light">> {
  const models = useApp((s) => s.models);
  const downloading = useApp((s) => Object.keys(s.downloads).length > 0);
  const backupError = useBackup((s) => !!s.status?.enabled && !!s.status.error && !s.status.running);
  const lingq = useLingq((s) => s.phase === "importing");
  const update = useUpdate((s) => s.phase === "available" || s.phase === "ready");
  const online = useOnline();
  // rien pour traduire ni converser : ni modèle sur ce Mac, ni IA en ligne prête pour les deux
  const noLlm = models.length > 0 && !models.some((m) => m.kind === "llm" && m.installed) && !(online.ready && online.words && online.chat);
  return {
    ai: downloading ? "busy" : noLlm || (online.on && !online.ready) ? "warn" : undefined,
    backup: backupError ? "warn" : undefined,
    lingq: lingq ? "busy" : undefined,
    about: update ? "light" : undefined,
  };
}

/** Le profil en tête du menu, comme le compte dans les Réglages Système : l'avatar et le nom. */
function ProfileNavItem({ on, onClick }: { on: boolean; onClick(): void }) {
  const me = useUser();
  return (
    <button data-tab="profile" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} className={`set-nav-item set-nav-me ${on ? "on" : ""}`} onClick={onClick} title={t("Profil", "Profile")}>
      {on && <motion.span layoutId="set-nav-pill" className="set-nav-pill" transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }} />}
      <Avatar size={36} className={on ? "lit" : ""} />
      <span className="set-nav-label">
        <strong>{me.name || t("Profil", "Profile")}</strong>
        {me.name && <small>{t("Profil", "Profile")}</small>}
      </span>
    </button>
  );
}

function TabIcon({ tab, size = 16 }: { tab: Tab; size?: number }) {
  return tab.icon === "orb" ? <Mark size={size - 2} /> : <Icon name={tab.icon} size={size} />;
}

export function Settings() {
  const tab = useApp((s) => s.settingsTab);
  const openSettings = useApp((s) => s.openSettings);
  // iPhone : la liste des catégories, puis la page choisie (« ‹ Réglages » y ramène)
  const compact = useCompact();
  const paneOpen = useApp((s) => s.settingsPane);
  const still = !!useReducedMotion();
  const [query, setQuery] = useState("");
  const mainRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const badges = useBadges();
  const all = groups();
  const tabs = all.flatMap((g) => g.tabs);
  const current = tabs.find((x) => x.id === tab) ?? tabs[0];
  const found = query.trim() ? tabs.filter((x) => matches(x, query)) : tabs;

  const pick = (id: SettingsTab) => {
    if (id !== tab || (compact && !paneOpen)) openSettings(id);
  };

  // la recherche ouvre d'elle-même la première page trouvée
  const first = found[0]?.id;
  const shown = found.some((x) => x.id === tab);
  useEffect(() => {
    // sur iPhone, la liste trouvée reste sous les yeux : on touche la page voulue
    if (compact) return;
    if (query.trim() && first && !shown) openSettings(first);
  }, [query, first, shown, openSettings, compact]);

  // ↑ ↓ dans le menu : page précédente ou suivante (parmi celles trouvées)
  const onNavKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if ((e.target as HTMLElement).closest("input")) return;
    e.preventDefault();
    const i = found.findIndex((x) => x.id === tab);
    const next = found[(i + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length];
    if (!next) return;
    pick(next.id);
    navRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
  };

  return (
    <>
      <div className="titlebar drag" data-tauri-drag-region />
      <div className={`settings-shell ${compact ? (paneOpen ? "m-pane" : "m-list") : ""}`}>
        <nav className="set-nav" ref={navRef} aria-label={t("Catégories des réglages", "Settings categories")} onKeyDown={onNavKey}>
          <h1 className="set-nav-title">{t("Réglages", "Settings")}</h1>
          <label className="set-search">
            <Icon name="search" size={14} />
            <input
              value={query}
              placeholder={t("Rechercher", "Search")}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
                if (e.key === "Enter" && found[0]) pick(found[0].id);
              }}
              aria-label={t("Rechercher un réglage", "Search for a setting")}
              spellCheck={false}
            />
            {query && (
              <button className="set-search-clear" onClick={() => setQuery("")} aria-label={t("Effacer la recherche", "Clear the search")}>
                <Icon name="close" size={11} stroke={2.2} />
              </button>
            )}
          </label>
          <div className="set-nav-list" role="tablist" aria-orientation="vertical">
            {all.map((g, gi) => {
              const shown = g.tabs.filter((x) => found.includes(x));
              if (!shown.length) return null;
              return (
                <Fragment key={gi}>
                  {g.title && !query.trim() && <div className="set-nav-group">{g.title}</div>}
                  {!g.title && gi > 0 && !query.trim() && <div className="set-nav-gap" />}
                  {shown.map((x) => {
                    const on = x.id === tab;
                    const badge = badges[x.id];
                    if (x.id === "profile") return <ProfileNavItem key={x.id} on={on} onClick={() => pick(x.id)} />;
                    return (
                      <button
                        key={x.id}
                        data-tab={x.id}
                        role="tab"
                        aria-selected={on}
                        tabIndex={on ? 0 : -1}
                        className={`set-nav-item ${on ? "on" : ""}`}
                        onClick={() => pick(x.id)}
                        title={x.label}
                      >
                        {on && <motion.span layoutId="set-nav-pill" className="set-nav-pill" transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }} />}
                        <TabIcon tab={x} size={17} />
                        <span className="set-nav-label">{x.label}</span>
                        {badge && <span className={`set-badge ${badge}`} />}
                      </button>
                    );
                  })}
                </Fragment>
              );
            })}
            {!found.length && <p className="set-nav-empty">{t("Aucun résultat", "No results")}</p>}
          </div>
        </nav>

        <div className="set-main" ref={mainRef} role="tabpanel" aria-label={current.label}>
          <AnimatePresence
            mode="wait"
            initial={false}
            onExitComplete={() => {
              // chaque page s'ouvre en haut
              if (mainRef.current) mainRef.current.scrollTop = 0;
            }}
          >
            <motion.div
              key={current.id}
              className="set-pane"
              initial={still ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE }}
            >
              {compact && (
                <button className="set-back" onClick={() => useApp.setState({ settingsPane: false })}>
                  <Icon name="back" size={18} /> {t("Réglages", "Settings")}
                </button>
              )}
              <header className="set-pane-head">
                <h2>{current.label}</h2>
                {current.id === "ai" && (
                  <button className="text-btn" onClick={() => useApp.getState().openGuide(3)}>
                    {t("Qu'est-ce qu'un modèle ?", "What is a model?")}
                  </button>
                )}
              </header>
              <Pane tab={current.id} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </>
  );
}

function Pane({ tab }: { tab: SettingsTab }) {
  switch (tab) {
    case "profile":
      return <ProfileSection />;
    case "general":
      return <GeneralPane />;
    case "langs":
      return <LangsPane />;
    case "reading":
      return <ReadingPane />;
    case "voice":
      return <VoicePane />;
    case "discover":
      return <DiscoverPane />;
    case "podcasts":
      return <PodcastSection />;
    case "ai":
      return <AiPane />;
    case "videos":
      return <VideosPane />;
    case "backup":
      return <BackupSection />;
    case "storage":
      return <StorageSection />;
    case "lingq":
      return <LingqSection />;
    case "about":
      return <AboutPane />;
  }
}

/** Une partie d'une page : petit titre, explication facultative, puis ses réglages. */
function Section({ title, note, children }: { title?: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="set-section">
      {title && <h3>{title}</h3>}
      {note && <p>{note}</p>}
      {children}
    </section>
  );
}

// ---------- Général ----------

function GeneralPane() {
  const settings = useApp((s) => s.settings);
  const setSetting = useApp((s) => s.setSetting);
  return (
    <>
      <Section
        title={t("Langue de l'interface", "Interface language")}
        note={t("Aussi celle des traductions, du chat et des dictionnaires", "Also used for translations, chat and dictionaries")}
      >
        <div className="set-card">
          <div className="set-row">
            <div className="grow">
              <strong>{t("Lumen en", "Lumen in")}</strong>
            </div>
            <Segmented
              id="ui-lang"
              label={t("Langue de l'interface", "Interface language")}
              value={settings.ui_lang || "fr"}
              onChange={(v) => void setSetting("ui_lang", v as UiLang)}
              options={[
                { value: "fr", label: "Français" },
                { value: "en", label: "English" },
              ]}
            />
          </div>
        </div>
      </Section>
      <Section
        title={t("Apparence", "Appearance")}
      >
        <ThemePicker value={settings.theme || "system"} onChange={(v) => void setSetting("theme", v)} />
      </Section>
      <Section
        title={t("Bibliothèque", "Library")}
      >
        <div className="set-card">
          <div className="set-row">
            <div className="grow">
              <strong>{t("Présentation", "View")}</strong>
            </div>
            <Segmented
              id="set-lib-view"
              label={t("Présentation de la bibliothèque", "Library view")}
              value={settings.library_view || "large"}
              onChange={(v) => void setSetting("library_view", v)}
              options={[
                { value: "large", label: t("Grandes cartes", "Large cards") },
                { value: "small", label: t("Petites cartes", "Small cards") },
                { value: "list", label: t("Liste", "List") },
              ]}
            />
          </div>
        </div>
      </Section>
    </>
  );
}

/** Thème : trois petites fenêtres de Lumen, en clair, en sombre, ou partagées. */
function ThemePicker({ value, onChange }: { value: string; onChange(v: string): void }) {
  const opts = [
    { v: "system", label: t("Système", "System") },
    { v: "light", label: t("Clair", "Light") },
    { v: "dark", label: t("Sombre", "Dark") },
  ];
  const lang = useLang();
  const art = (hour: "day" | "night") => <Town lang={lang} known={2600} hour={hour} still />;
  return (
    <div className="theme-picker" role="radiogroup" aria-label={t("Thème", "Theme")}>
      {opts.map((o) => (
        <button key={o.v} role="radio" aria-checked={value === o.v} className={`theme-opt ${value === o.v ? "on" : ""}`} onClick={() => onChange(o.v)}>
          {value === o.v && <motion.span layoutId="theme-ring" className="look-ring" transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }} />}
          <span className={`theme-art ${o.v}`}>
            {o.v !== "dark" && <span>{art("day")}</span>}
            {o.v !== "light" && <span>{art("night")}</span>}
          </span>
          <span className="theme-label">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

// ---------- Langues ----------

/** « · dictionnaire hors ligne inclus », « · dictionnaire en téléchargement… » */
function DictNote({ code }: { code: LangCode }) {
  const d = useDictStatus(code);
  if (!d) return null;
  if (!d.exists) return <>{t(" · sans dictionnaire", " · no dictionary")}</>;
  if (d.bundled) return <>{t(" · dictionnaire inclus", " · dictionary included")}</>;
  if (d.ready) return <>{t(" · dictionnaire prêt", " · dictionary ready")}</>;
  if (d.downloading) return <>{t(" · dictionnaire en téléchargement…", " · dictionary downloading…")}</>;
  return <>{t(" · dictionnaire à télécharger", " · dictionary to download")}</>;
}

function LangsPane() {
  const setSetting = useApp((s) => s.setSetting);
  const lang = useLang();
  const langs = useLangs();
  const refreshKnown = useApp((s) => s.refreshKnown);
  const bump = useApp((s) => s.bumpLibrary);

  const toggleLang = async (code: LangCode) => {
    const has = langs.includes(code);
    if (has && langs.length === 1) return;
    const next = has ? langs.filter((l) => l !== code) : [...langs, code];
    await setSetting("langs", next.join(","));
    if (!has) {
      // la leçon d'accueil, sans doublon si la langue avait déjà été étudiée
      const s = STARTERS[code];
      const exists = (await api().lessonsList(code)).some((x) => x.title === s.title);
      if (!exists) await api().lessonCreate({ lang: code, title: s.title, text: s.text, collection: starterCollection() });
      bump();
    }
    if (has && code === lang) {
      await setSetting("lang", next[0]);
      await refreshKnown();
    }
  };

  return (
    <>
      <Section title={t("Vos langues", "Your languages")}>
        <div className="set-card">
          {langs.map((code) => {
            const l = langInfo(code);
            return (
              <div key={l.code} className="set-row">
                <span className="lang-badge" style={{ background: l.color }}>
                  {l.badge}
                </span>
                <div className="grow">
                  <strong>{l.name}</strong>
                  <span>
                    {l.native}
                    <DictNote code={l.code} />
                  </span>
                </div>
                <Switch on onChange={() => toggleLang(l.code)} label={t(`Ne plus étudier ${langLower(l.code)}`, `Stop studying ${l.name}`)} />
              </div>
            );
          })}
        </div>
      </Section>
      <Section title={t("Ajouter une langue", "Add a language")}>
        <div className="lang-chips">
          {LANGS.filter((l) => !langs.includes(l.code)).map((l) => (
            <button key={l.code} className="lang-chip" onClick={() => toggleLang(l.code)} title={`${l.name} · ${l.native}`}>
              <span className="lang-badge" style={{ background: l.color }}>
                {l.badge}
              </span>
              {l.name}
              <Icon name="plus" size={13} stroke={2.2} />
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

// ---------- Lecture ----------

/** Aperçu de la page avec l'affichage choisi : police, taille, couleur, interligne, largeur, marquage. */
function LookPreview() {
  const settings = useApp((s) => s.settings);
  const lang = useLang();
  const look = readerLook(settings);
  const { lang: sampleLang, sample } = useMemo(() => sampleFor(lang), [lang]);
  const parts = useMemo(() => splitWords(sample.text), [sample]);
  let n = -1;
  return (
    <div className={`look-preview ${look.className}`} style={look.style} aria-hidden="true">
      <div className={`page ${settings.word_style === "line" ? "mark-line" : "mark-tint"}`} lang={sampleLang} dir={langInfo(sampleLang).rtl ? "rtl" : undefined}>
        <p>
          {parts.map((p, k) => {
            if (k % 2 === 0) return p;
            const st = sample.st[++n] ?? 4;
            return (
              <span key={k} className={`w s${st}`}>
                {p}
              </span>
            );
          })}
        </p>
      </div>
    </div>
  );
}

function ReadingPane() {
  const settings = useApp((s) => s.settings);
  const setSetting = useApp((s) => s.setSetting);
  const lang = useLang();
  return (
    <>
      <LookPreview />
      <Section title={t("La page", "The page")}>
        <div className="set-card">
          <div className="set-row set-stack">
            <div className="grow">
              <strong>{t("Mise en page", "Layout")}</strong>
            </div>
            <LayoutPicker id="set" value={settings.reader_layout === "scroll" ? "scroll" : "pages"} onChange={(v) => setSetting("reader_layout", v)} />
          </div>
          <div className="set-row set-stack">
            <div className="grow">
              <strong>{t("Police", "Font")}</strong>
            </div>
            <FontPicker id="set" lang={lang} value={settings.read_font || "literata"} onChange={(v) => setSetting("read_font", v)} />
          </div>
          <div className="set-row set-stack">
            <div className="grow">
              <strong>{t("Couleur de la page", "Page color")}</strong>
            </div>
            <PaperPicker id="set" value={settings.read_paper || "auto"} onChange={(v) => setSetting("read_paper", v)} font={readFont(settings.read_font).stack} />
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Taille du texte", "Text size")}</strong>
              <span className="num">{settings.font_size} px</span>
            </div>
            <input
              className="range"
              style={{ width: 220 }}
              type="range"
              min={SIZE_MIN}
              max={SIZE_MAX}
              value={settings.font_size}
              onChange={(e) => setSetting("font_size", e.target.value)}
              aria-label={t("Taille du texte", "Text size")}
            />
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Interligne", "Line spacing")}</strong>
            </div>
            <Segmented id="lh" value={settings.line_height} onChange={(v) => setSetting("line_height", v)} options={lineHeightOptions()} />
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Largeur des lignes", "Line width")}</strong>
            </div>
            <Segmented id="rw" value={settings.read_width || "normal"} onChange={(v) => setSetting("read_width", v)} options={widthOptions()} />
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Marquage des mots", "Word highlighting")}</strong>
            </div>
            <Segmented
              id="ws"
              value={settings.word_style}
              onChange={(v) => setSetting("word_style", v)}
              options={[
                { value: "tint", label: t("Teinte", "Tint") },
                { value: "line", label: t("Soulignement", "Underline") },
              ]}
            />
          </div>
          <div className="set-row panel-choice">
            <div className="grow">
              <strong>{t("Panneau du mot", "Word panel")}</strong>
              <span>
                {t(`Auto : flottant si la fenêtre est étroite (${isWindows ? "Ctrl+I" : "⌃⌘I"})`, `Auto: floating in a narrow window (${isWindows ? "Ctrl+I" : "⌃⌘I"})`)}
              </span>
            </div>
            <Segmented id="wp" value={panelMode(settings.word_panel)} onChange={(v) => setSetting("word_panel", v)} options={panelOptions()} />
          </div>
        </div>
      </Section>
      <Section title={t("En lisant", "While reading")}>
        <div className="set-card">
          <div className="set-row">
            <div className="grow">
              <strong>{t("Terminer la page rend connus les mots bleus", "Finishing a page makes blue words known")}</strong>
            </div>
            <Switch on={settings.finish_marks_known !== "0"} onChange={(v) => setSetting("finish_marks_known", v ? "1" : "0")} label={t("Marquer comme connus", "Mark as known")} />
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Traduire la phrase du mot touché", "Translate the sentence of the word you tap")}</strong>
            </div>
            <Switch on={settings.auto_sentence !== "0"} onChange={(v) => setSetting("auto_sentence", v ? "1" : "0")} label={t("Traduire la phrase", "Translate the sentence")} />
          </div>
          {!isIOS && (
            <div className="set-row">
              <div className="grow">
                <strong>{t("Traduction au survol des mots à l'étude", "Translation when hovering words being learned")}</strong>
              </div>
              <Switch on={settings.hover_tip !== "0"} onChange={(v) => setSetting("hover_tip", v ? "1" : "0")} label={t("Traduction au survol", "Translation on hover")} />
            </div>
          )}
          <div className="set-row">
            <div className="grow">
              <strong>{t("Lampe de lecture", "Reading lamp")}</strong>
              <span>{t("Seule la phrase lue reste éclairée", "Only the current sentence stays lit")}</span>
            </div>
            <Switch on={settings.read_lamp === "1"} onChange={(v) => setSetting("read_lamp", v ? "1" : "0")} label={t("Lampe de lecture", "Reading lamp")} />
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Prononcer le mot touché", "Pronounce the word you tap")}</strong>
              <span>{t("Quand l'audio est en pause", "When the audio is paused")}</span>
            </div>
            <Switch on={settings.auto_pronounce !== "0"} onChange={(v) => setSetting("auto_pronounce", v ? "1" : "0")} label={t("Prononcer le mot touché", "Pronounce the word you tap")} />
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Tourner les pages avec la lecture", "Turn pages with playback")}</strong>
            </div>
            <Switch on={settings.auto_turn !== "0"} onChange={(v) => setSetting("auto_turn", v ? "1" : "0")} label={t("Tourner les pages avec la lecture", "Turn pages with playback")} />
          </div>
        </div>
      </Section>
    </>
  );
}

// ---------- Voix ----------

function VoicePane() {
  const settings = useApp((s) => s.settings);
  const setSetting = useApp((s) => s.setSetting);
  const models = useApp((s) => s.models);
  const lang = useLang();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const voiceKey = `voice_${lang}`;

  useEffect(() => {
    loadVoices().then(() => setVoices(voicesFor(lang)));
  }, [lang]);

  return (
    <>
      <Section
        title={t("Voix naturelle", "Natural voice")}
        note={t("Prononce les mots touchés et lit les leçons de texte", "Pronounces the words you tap and reads text lessons")}
      >
        <div className="set-card">
          {models
            .filter((m) => m.kind === "tts")
            .map((m) => (
              <ModelLine key={m.id} m={m} />
            ))}
          {!naturalVoiceSpeaks(lang) && (
            <div className="set-row">
              <div className="grow">
                <strong>{t(`Pas encore de voix naturelle pour ${theLang(lang)}`, `No natural voice for ${langLower(lang)} yet`)}</strong>
                <span>{t("La voix du système la remplace", "The system voice is used instead")}</span>
              </div>
            </div>
          )}
          {models.some((m) => m.kind === "tts" && m.installed) && naturalVoiceSpeaks(lang) && (
            <div className="set-row">
              <div className="grow">
                <strong>{t(`Voix pour ${theLang(lang)}`, `Voice for ${theLang(lang)}`)}</strong>
                <span>{t("10 voix au choix", "10 voices to choose from")}</span>
              </div>
              <select className="select" value={naturalVoiceFor(lang)} onChange={(e) => setSetting(`tts_voice_${lang}`, e.target.value)} aria-label={t("Voix naturelle", "Natural voice")}>
                {[...new Set(naturalVoices().map((v) => v.group))].map((g) => (
                  <optgroup key={g} label={g}>
                    {naturalVoices()
                      .filter((v) => v.group === g)
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <button
                className="icon-btn"
                onClick={() => void pronounce(STARTERS[lang].text.split(/[.!?。]/)[0].split(/\s+/).slice(0, 8).join(" "), lang, settings[voiceKey])}
                aria-label={t("Écouter la voix naturelle", "Listen to the natural voice")}
              >
                <Icon name="speaker" />
              </button>
            </div>
          )}
        </div>
      </Section>
      <Section title={t("Lecture à voix haute", "Reading aloud")}>
        <div className="set-card">
          <div className="set-row">
            <div className="grow">
              <strong>{t(`Voix du système pour ${theLang(lang)}`, `System voice for ${theLang(lang)}`)}</strong>
              <span>
                {voices.length
                  ? t(`${voices.length} voix disponible${voices.length > 1 ? "s" : ""}`, `${voices.length} voice${voices.length > 1 ? "s" : ""} available`)
                  : t("Aucune voix installée pour cette langue", "No voice installed for this language")}
                {isWindows
                  ? t(" · d'autres dans Paramètres › Heure et langue › Voix", " · more in Settings › Time & language › Speech")
                  : t(" · d'autres dans Réglages Système › Accessibilité › Contenu énoncé", " · more in System Settings › Accessibility › Spoken Content")}
              </span>
            </div>
            <select className="select" value={settings[voiceKey] ?? ""} onChange={(e) => setSetting(voiceKey, e.target.value)} aria-label={t("Voix", "Voice")}>
              <option value="">{t("Automatique (la plus naturelle)", "Automatic (the most natural)")}</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} · {v.lang}
                </option>
              ))}
            </select>
            <button
              className="icon-btn"
              onClick={() => sayWord(STARTERS[lang].text.split(".")[0], lang, settings[voiceKey], Number(settings.tts_rate) || 0.95)}
              aria-label={t("Écouter la voix", "Listen to the voice")}
            >
              <Icon name="speaker" />
            </button>
          </div>
        </div>
      </Section>
    </>
  );
}

// ---------- Découvrir ----------

/** Réglages › Découvrir : la lecture quotidienne des sources, et le niveau de la langue active. */
function DiscoverPane() {
  const lang = useLang();
  const auto = useApp((s) => s.settings.discover_auto) !== "0";
  const setSetting = useApp((s) => s.setSetting);
  const { level, auto: estimatedLevel, estimated, estimate, setLevel } = useLevel(lang);
  const forms = count(estimate.forms, "mot connu", "mots connus", "known word", "known words");
  return (
    <Section
    >
      <div className="set-card">
        <div className="set-row">
          <div className="grow">
            <strong>{t("Chercher des nouveautés en arrière-plan", "Look for new content in the background")}</strong>
            <span>
              {t("Listes publiques seulement, rien de personnel n'est envoyé", "Public lists only, nothing personal is sent")}
            </span>
          </div>
          <Switch on={auto} onChange={(v) => setSetting("discover_auto", v ? "1" : "0")} label={t("Chercher en arrière-plan", "Look in the background")} />
        </div>
        <div className="set-row">
          <div className="grow">
            <strong>{t(`Votre niveau en ${langLower(lang)}`, `Your level in ${langLower(lang)}`)}</strong>
            <span>
              {estimatedLevel
                ? t(`Estimé d'après ${unitsLabel(estimate)}`, `Estimated from ${unitsLabel(estimate)}`)
                : t(`Choisi par vous (estimé : ${levelName(estimated)})`, `Chosen by you (estimated: ${levelName(estimated)})`)}
            </span>
          </div>
          <Segmented
            id="set-level"
            label={t("Niveau", "Level")}
            value={String(level)}
            onChange={(v) => setLevel(Number(v) === estimated ? null : Number(v))}
            options={LEVELS.map((name, i) => ({ value: String(i + 1), label: name }))}
          />
        </div>
        <LevelExplained lang={lang} forms={forms} />
      </div>
    </Section>
  );
}

/** Comment le niveau est estimé : les formes connues regroupées par mot de base, et le prochain palier. */
function LevelExplained({ lang, forms }: { lang: LangCode; forms: string }) {
  const { estimate: e } = useLevel(lang);
  const span = e.next ? e.next - e.floor : 0;
  const pct = span ? Math.min(100, Math.max(3, ((e.units - e.floor) / span) * 100)) : 100;
  let how: string;
  if (e.unit === "kanji") how = t("Compté en kanji connus", "Counted in known kanji");
  else if (e.unit === "syllables") how = t("Compté en syllabes connues", "Counted in known syllables");
  else if (lang === "zh")
    how = t("Compté en mots connus, sur l'échelle du HSK", "Counted in known words, on the HSK scale");
  else if (e.exact)
    how = t(`${forms}, réunis par mot de base : « parle » et « parlait » comptent une fois`, `${forms}, grouped by base word: “speak” and “spoke” count once`);
  else
    how = t("Approché, en attendant le dictionnaire", "Approximate until the dictionary arrives");
  return (
    <div className="set-row level-explained">
      <div className="grow">
        <strong>
          {unitsLabel(e)} · {levelName(e.level)}
        </strong>
        <span>{how}</span>
        {e.next > 0 && (
          <>
            <div className="bar" style={{ marginTop: 10, maxWidth: 360 }}>
              <i style={{ width: `${pct}%` }} />
            </div>
            <span className="num" style={{ marginTop: 6 }}>
              {t(`Encore ${formatNumber(e.next - e.units)} pour ${levelName(e.level + 1)}`, `${formatNumber(e.next - e.units)} more for ${levelName(e.level + 1)}`)}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- IA ----------

function ModelLine({ m }: { m: ModelRow }) {
  const dl = useApp((s) => s.downloads[m.id]);
  const download = useApp((s) => s.download);
  const cancel = useApp((s) => s.cancelDownload);
  const refresh = useApp((s) => s.refreshModels);
  const setSetting = useApp((s) => s.setSetting);
  const settings = useApp((s) => s.settings);
  // la voix n'a qu'un modèle : pas de choix « Utiliser »
  const activeKey = m.kind === "llm" ? "llm_model" : m.kind === "asr" ? "asr_model" : null;
  const isActive = !!activeKey && settings[activeKey] === m.id;

  const remove = async () => {
    const ok = await confirmAsk(
      t(`Supprimer ${m.name} (${formatBytes(m.size)}) de ce Mac ?`, `Delete ${m.name} (${formatBytes(m.size)}) from this Mac?`),
      t("Supprimer le modèle", "Delete the model"),
      t("Supprimer", "Delete"),
    );
    if (!ok) return;
    await api().modelDelete(m.id);
    await refresh();
  };

  return (
    <div className="set-row model-row">
      <div className="grow">
        <strong>
          {m.name} {isActive && m.installed && <span className="chip light" style={{ marginLeft: 6, height: 22 }}>{t("Actif", "Active")}</span>}
        </strong>
        <span>
          {m.detail} · {formatBytes(m.size)}
        </span>
        {dl && !dl.error && (
          <>
            <div className="bar live">
              <i style={{ width: `${(dl.received / Math.max(1, dl.total)) * 100}%` }} />
            </div>
            <span className="num">
              {t(`${formatBytes(dl.received)} sur ${formatBytes(dl.total)}`, `${formatBytes(dl.received)} of ${formatBytes(dl.total)}`)}
              {dl.speed > 0 ? ` · ${formatBytes(dl.speed)}/s` : ""}
            </span>
          </>
        )}
        {dl?.error && <span style={{ color: "var(--danger)" }}>{dl.error}</span>}
      </div>
      {m.installed ? (
        <>
          {activeKey && !isActive && (
            <button className="btn sm soft" onClick={() => setSetting(activeKey, m.id)}>
              {t("Utiliser", "Use")}
            </button>
          )}
          <button className="icon-btn" onClick={remove} aria-label={t(`Supprimer ${m.name}`, `Delete ${m.name}`)}>
            <Icon name="trash" size={16} />
          </button>
        </>
      ) : dl && !dl.error ? (
        <button className="btn sm ghost" onClick={() => cancel(m.id)}>
          {t("Annuler", "Cancel")}
        </button>
      ) : (
        <button className="btn sm soft" onClick={() => (activeKey && setSetting(activeKey, m.id), download(m.id))}>
          {m.partial > 0 || dl?.error ? t("Reprendre", "Resume") : t("Télécharger", "Download")}
        </button>
      )}
    </div>
  );
}

function AiPane() {
  const settings = useApp((s) => s.settings);
  const online = settings.online_on === "1";
  const setSetting = useApp((s) => s.setSetting);
  const models = useApp((s) => s.models);
  const download = useApp((s) => s.download);
  const lang = settings.lang;
  // Qwen3-ASR ou Parakeet : celui qui écrit le texte dans la langue étudiée
  const writer = writerFor(models, lang);

  const pickProfile = (id: string) => {
    const p = PROFILES.find((x) => x.id === id)!;
    void setSetting("llm_model", p.llm);
    void setSetting("asr_model", p.asr);
    const m = models.find((x) => x.id === p.llm);
    if (m && !m.installed) void download(p.llm);
  };
  const activeProfile = PROFILES.find((p) => p.llm === settings.llm_model)?.id;
  const advised = useRecommendedProfile();
  const lines = (kind: ModelRow["kind"]) => models.filter((m) => m.kind === kind).map((m) => <ModelLine key={m.id} m={m} />);

  return (
    <>
      <Section
        title={t("Où travaille l'IA", "Where the AI works")}
        note={t("Transcription et voix restent toujours sur ce Mac", "Transcription and voice always stay on this Mac")}
      >
        <EnginePicker />
      </Section>
      <AnimatePresence initial={false}>
        {online && (
          <motion.div
            key="online"
            className="online-block"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.32, ease: EASE }}
          >
            <OnlineSection />
          </motion.div>
        )}
      </AnimatePresence>
      <Section
        title={t("Puissance", "Power")}
        note={online ? t("Utile hors connexion, et pour ce qui reste sur ce Mac", "Used offline, and for what stays on this Mac") : undefined}
      >
        <div className="profile-grid">
          {PROFILES.map((p) => (
            <button key={p.id} className={`profile ${activeProfile === p.id ? "on" : ""}`} onClick={() => pickProfile(p.id)}>
              <span className="rays">
                {[1, 2, 3].map((r) => (
                  <i key={r} className={r <= p.rays ? "on" : ""} />
                ))}
              </span>
              <strong>{p.name}</strong>
              <span>{p.desc}</span>
              <span className="size">
                {formatBytes(p.size)}
                {isIOS && p.id === advised && <em className="padvised">{t("Conseillé pour ce Mac", "Advised for this Mac")}</em>}
              </span>
            </button>
          ))}
        </div>
      </Section>
      {isWindows && <GpuSection />}
      <Section title={t("Traduction et chat", "Translation and chat")}>
        <div className="set-card">{lines("llm")}</div>
      </Section>
      <Section title={t("Transcription audio et vidéo", "Audio and video transcription")}>
        <div className="set-card">{lines("asr")}</div>
      </Section>
      <Section
        title={t("Texte des transcriptions", "Transcript text")}
        note={
          t("Facultatif. Un second modèle écrit le texte, plus juste : Qwen3-ASR dans 15 langues, Parakeet dans 18 langues européennes.", "Optional. A second model writes the text, more accurately: Qwen3-ASR in 15 languages, Parakeet in 18 European languages.") +
          " " +
          (writer
            ? t(`${capital(inLang(lang))}, c'est ${shortName(writer)}.`, `${capital(inLang(lang))}, it's ${shortName(writer)}.`)
            : t(`${capital(inLang(lang))}, Whisper écrit seul.`, `${capital(inLang(lang))}, Whisper writes alone.`))
        }
      >
        <div className="set-card">{lines("asrtext")}</div>
      </Section>
      <Section
        title={t("Interlocuteurs", "Speakers")}
        note={t("Facultatif. Repère qui parle : une réplique par paragraphe", "Optional. Detects who is speaking: one paragraph per reply")}
      >
        <div className="set-card">{lines("speakers")}</div>
      </Section>
    </>
  );
}

/** « en italien » → « En italien ». */
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Mémoire d'une carte graphique, comptée comme ses fabricants (8 Go, 12 Go). */
function gpuMemory(bytes: number): string {
  const gb = bytes / 2 ** 30;
  const n = gb < 2 ? gb.toFixed(1) : String(Math.round(gb));
  return t(`${n.replace(".", ",")} Go`, `${n} GB`);
}

/** Windows : la carte graphique sur laquelle l'IA locale calcule (Vulkan), ou le processeur. */
function GpuSection() {
  const on = useApp((s) => s.settings.ai_gpu !== "0");
  const setSetting = useApp((s) => s.setSetting);
  const [info, setInfo] = useState<GpuInfo | null>(null);
  // relue après un changement : le modèle se recharge sur la carte ou sur le processeur
  useEffect(() => {
    let alive = true;
    api()
      .gpuInfo()
      .then((i) => alive && setInfo(i))
      .catch(() => alive && setInfo({ vulkan: false, devices: [], model_on_gpu: null }));
    return () => {
      alive = false;
    };
  }, [on]);
  const gpu = info?.devices[0];

  let detail: string;
  if (!info) detail = t("Recherche de la carte graphique…", "Looking for the graphics card…");
  else if (!gpu)
    detail = info.vulkan
      ? t("Sans Vulkan 1.2, tout se calcule sur le processeur", "Without Vulkan 1.2, everything runs on the processor")
      : t("Pilote sans Vulkan, tout se calcule sur le processeur. Celui du fabricant (NVIDIA, AMD, Intel) l'apporte souvent.", "Driver without Vulkan, everything runs on the processor. The manufacturer's (NVIDIA, AMD, Intel) often adds it.");
  else {
    detail = gpu.integrated
      ? t(`Intégrée au processeur, ${gpuMemory(gpu.memory)} de mémoire partagée`, `Built into the processor, ${gpuMemory(gpu.memory)} of shared memory`)
      : t(`${gpuMemory(gpu.memory)} de mémoire`, `${gpuMemory(gpu.memory)} of memory`);
    if (!on) detail += t(" · inutilisée : l'IA calcule sur le processeur", " · unused: the AI runs on the processor");
    else if (info.model_on_gpu === false)
      detail += t(" · le modèle choisi n'y tient pas : il calcule sur le processeur", " · the chosen model doesn't fit: it runs on the processor");
  }

  return (
    <Section
      title={t("Carte graphique", "Graphics card")}
    >
      <div className="set-card">
        <div className="set-row">
          <div className="grow">
            <strong>{gpu ? gpu.name : info ? t("Aucune carte graphique compatible", "No compatible graphics card") : t("Carte graphique", "Graphics card")}</strong>
            <span>{detail}</span>
          </div>
          {gpu && <Switch on={on} onChange={(v) => setSetting("ai_gpu", v ? "1" : "0")} label={t("Calculer sur la carte graphique", "Compute on the graphics card")} />}
        </div>
      </div>
    </Section>
  );
}

// ---------- Vidéos en ligne ----------

function VideosPane() {
  const settings = useApp((s) => s.settings);
  const setSetting = useApp((s) => s.setSetting);
  const info = useApp((s) => s.info);
  // iPhone et iPad : ni yt-dlp ni cookies du navigateur, Lumen lit lui-même YouTube et Dailymotion
  if (isIOS)
    return (
      <Section>
        <div className="set-card">
          <div className="set-row">
            <div className="grow">
              <strong>{t("YouTube et Dailymotion", "YouTube and Dailymotion")}</strong>
              <span>{t("Rien à installer", "Nothing to install")}</span>
            </div>
            <span className="dot ok" />
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Podcasts, articles, fichiers", "Podcasts, articles, files")}</strong>
              <span>{t("Flux RSS, Apple Podcasts, pages web, liens directs", "RSS feeds, Apple Podcasts, web pages, direct links")}</span>
            </div>
            <span className="dot ok" />
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Autres sites vidéo", "Other video sites")}</strong>
              <span>{t("TikTok, Instagram, Vimeo : à importer depuis l'ordinateur", "TikTok, Instagram, Vimeo: import from the computer")}</span>
            </div>
          </div>
        </div>
      </Section>
    );
  return (
    <Section>
      <div className="set-card">
        <div className="set-row">
          <div className="grow">
            <strong>{t("Navigateur connecté à YouTube", "Browser signed in to YouTube")}</strong>
            <span>{t("Si YouTube demande de se connecter", "If YouTube asks you to sign in")}</span>
          </div>
          <select className="select" value={settings.youtube_browser ?? ""} onChange={(e) => setSetting("youtube_browser", e.target.value)} aria-label={t("Navigateur", "Browser")}>
            <option value="">{t("Aucun", "None")}</option>
            <option value="safari">Safari</option>
            <option value="chrome">Chrome</option>
            <option value="firefox">Firefox</option>
            <option value="brave">Brave</option>
            <option value="edge">Edge</option>
            <option value="vivaldi">Vivaldi</option>
            <option value="opera">Opera</option>
          </select>
        </div>
        <div className="set-row">
          <div className="grow">
            <strong>{t("Composants vidéo", "Video components")}</strong>
            <span>
              {info?.ytdlp
                ? t("Tenus à jour automatiquement", "Kept up to date automatically")
                : t("Installés au premier import (40 Mo)", "Installed on first import (40 MB)")}
            </span>
          </div>
          <span className={`dot ${info?.ytdlp ? "ok" : ""}`} />
        </div>
      </div>
    </Section>
  );
}

// ---------- À propos ----------

function AboutPane() {
  const info = useApp((s) => s.info);
  const openGuide = useApp((s) => s.openGuide);
  const openNews = useApp((s) => s.openNews);
  const startTour = useApp((s) => s.startTour);
  const upd = useUpdate();
  const version = info?.version.match(/\d+\.\d+\.\d+/)?.[0] ?? "";

  const updateLine =
    upd.phase === "checking"
      ? t("Vérification…", "Checking…")
      : upd.phase === "uptodate"
        ? t("À jour", "Up to date")
        : upd.phase === "available"
          ? t(`Version ${upd.version} disponible`, `Version ${upd.version} available`)
          : upd.phase === "downloading"
            ? t(`Téléchargement… ${Math.round(upd.progress * 100)} %`, `Downloading… ${Math.round(upd.progress * 100)}%`)
            : upd.phase === "ready"
              ? t("Installée, à redémarrer", "Installed, restart needed")
              : upd.phase === "error"
                ? t(`Impossible de vérifier : ${upd.error}`, `Couldn't check: ${upd.error}`)
                : t("Vérifiées au démarrage, puis toutes les six heures", "Checked at launch, then every six hours");

  return (
    <>
      <div className="about-hero">
        <Mark size={44} />
        <div>
          <strong className="about-name">Lumen</strong>
          <span className="about-version num">{version ? t(`Version ${version}`, `Version ${version}`) : ""}</span>
        </div>
      </div>

      <Section title={t("Découvrir Lumen", "Getting to know Lumen")}>
        <div className="set-card">
          <div className="set-row">
            <div className="grow">
              <strong>{t("Nouveautés", "What's new")}</strong>
            </div>
            <button className="btn sm soft" onClick={() => openNews("all")}>
              {t("Voir", "See")}
            </button>
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Visite guidée", "Guided tour")}</strong>
            </div>
            <button className="btn sm primary" onClick={() => void startTour()}>
              {t("Lancer la visite", "Start the tour")}
            </button>
          </div>
          <div className="set-row">
            <div className="grow">
              <strong>{t("Petit guide", "Short guide")}</strong>
            </div>
            <button className="btn sm soft" onClick={() => openGuide()}>
              {t("Ouvrir le guide", "Open the guide")}
            </button>
          </div>
          {(!isIOS || isIPad) && (
            <div className="set-row">
              <div className="grow">
                <strong>{t("Raccourcis clavier", "Keyboard shortcuts")}</strong>
                <span>
                  {isWindows ? "Ctrl+/" : "⌘/"}
                </span>
              </div>
              <button className="btn sm soft" onClick={openShortcuts}>
                {t("Voir les raccourcis", "See shortcuts")}
              </button>
            </div>
          )}
          <div className="set-row">
            <div className="grow">
              <strong>{t("Écran d'accueil", "Welcome screen")}</strong>
              <span>{t("Vos leçons et vos mots ne changent pas", "Your lessons and words don't change")}</span>
            </div>
            <button className="btn sm soft" onClick={() => useApp.getState().setReplay(true)}>
              {t("Revoir l'accueil", "Replay the welcome")}
            </button>
          </div>
        </div>
      </Section>

      {!isIOS && (
        <Section title={t("Cette installation", "This installation")}>
          <div className="set-card">
            <div className="set-row">
              <div className="grow">
                <strong>{t("Mises à jour", "Updates")}</strong>
                <span>{updateLine}</span>
              </div>
              {upd.phase === "available" ? (
                <button className="btn sm primary" onClick={upd.install}>
                  {t("Mettre à jour", "Update")}
                </button>
              ) : upd.phase === "ready" ? (
                <button className="btn sm primary" onClick={upd.restart}>
                  {t("Redémarrer", "Restart")}
                </button>
              ) : (
                <button className="btn sm soft" onClick={() => upd.check(true)} disabled={upd.phase === "checking" || upd.phase === "downloading"}>
                  {t("Rechercher", "Check")}
                </button>
              )}
            </div>
            <div className="set-row">
              <div className="grow">
                <strong>{t("Données", "Data")}</strong>
                <span className="set-path">{info?.data_dir ?? ""}</span>
              </div>
              {isTauri && info && (
                <button className="btn sm soft" onClick={() => import("@tauri-apps/plugin-opener").then((o) => o.revealItemInDir(info.data_dir + "/lumen.db"))}>
                  {t("Ouvrir le dossier", "Open the folder")}
                </button>
              )}
            </div>
          </div>
        </Section>
      )}

      <Section title={t("Crédits", "Credits")}>
        <div className="set-card">
          <div className="set-row">
            <div className="grow">
              <strong>{t("Code source", "Source code")}</strong>
              <span>{t("Code public, licence GPL-3.0", "Public code, GPL-3.0 license")}</span>
            </div>
            <button className="btn sm soft" onClick={() => void openSource(SOURCE_URL)}>
              {t("Voir sur GitHub", "View on GitHub")}
            </button>
          </div>
        </div>
        <p className="set-credits">
          {t(
            "Dictionnaires : Wiktionnaire via kaikki.org ; JMdict et KANJIDIC2, selon la licence de l'Electronic Dictionary Research and Development Group ; corpus Universal Dependencies (tous CC BY-SA 4.0). Traduction : Qwen3.5 (Apache 2.0) par llama.cpp (MIT). Transcription : Qwen3-ASR (Apache 2.0) par llama.cpp, Parakeet TDT 0.6B v3 de NVIDIA (CC BY 4.0, poids compressés par Lumen) par sherpa-onnx, et Whisper (MIT) par whisper.cpp. Interlocuteurs : Pyannote segmentation 3.0 (MIT) et TitaNet Small de NVIDIA (CC BY 4.0) par sherpa-onnx. Voix : Supertonic 3 par sherpa-onnx (Apache 2.0). Polices : Geologica, Literata, Newsreader, Geist (OFL).",
            "Dictionaries: Wiktionary via kaikki.org; JMdict and KANJIDIC2, used under the Electronic Dictionary Research and Development Group licence; Universal Dependencies treebanks (all CC BY-SA 4.0). Translation: Qwen3.5 (Apache 2.0) with llama.cpp (MIT). Transcription: Qwen3-ASR (Apache 2.0) with llama.cpp, NVIDIA's Parakeet TDT 0.6B v3 (CC BY 4.0, weights compressed by Lumen) with sherpa-onnx, and Whisper (MIT) with whisper.cpp. Speakers: Pyannote segmentation 3.0 (MIT) and NVIDIA's TitaNet Small (CC BY 4.0) with sherpa-onnx. Voice: Supertonic 3 with sherpa-onnx (Apache 2.0). Fonts: Literata, Newsreader, Geist (OFL).",
          )}
        </p>
      </Section>
    </>
  );
}

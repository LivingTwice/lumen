import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useBackup } from "../lib/backup";
import { useChat } from "../lib/chat";
import { useDiscoverNews } from "../lib/discover";
import { count, t } from "../lib/i18n";
import { stageText, useImports } from "../lib/imports";
import { LANGS, langInfo } from "../lib/langs";
import { useLingq } from "../lib/lingq";
import { shortcut } from "../lib/platform";
import { useApp, type View, useLang, useLangs } from "../lib/store";
import { useUpdate } from "../lib/updater";
import { useUserName } from "../lib/user";
import { Avatar } from "./Avatar";
import { BackupCard } from "./BackupCard";
import { Icon } from "./Icon";
import { ImportQueueCard } from "./ImportQueueCard";
import { LingqCard } from "./LingqCard";
import { EASE, Menu } from "./ui";
import { UpdateCard } from "./UpdateCard";

const tabs = (): { view: View; label: string }[] => [
  { view: "home", label: t("Accueil", "Home") },
  { view: "library", label: t("Bibliothèque", "Library") },
  { view: "discover", label: t("Découvrir", "Discover") },
  { view: "vocab", label: t("Mots", "Words") },
  { view: "chat", label: "Chat" },
  { view: "progress", label: t("Progrès", "Progress") },
];

/** Vues rangées sous un onglet. */
const UNDER: Partial<Record<View, View>> = { playlists: "library", review: "vocab" };

/**
 * Navigation du Mac et de Windows : une seule ligne, posée sur la vue. Transparente
 * au-dessus de la ville (accueil non défilé, `over`), pleine ailleurs. Dans une leçon,
 * elle disparaît : le lecteur a sa propre barre.
 */
export function TopBar({ over }: { over: boolean }) {
  const view = useApp((s) => s.view);
  const go = useApp((s) => s.go);
  const openImport = useApp((s) => s.openImport);
  const openSettings = useApp((s) => s.openSettings);
  const setPalette = useApp((s) => s.setPalette);
  const lang = useLang();
  const chatBusy = useChat((s) => !!s.pending);
  const { fresh } = useDiscoverNews(lang);
  const name = useUserName();
  const here = UNDER[view] ?? view;
  const profile = name || t("Réglages", "Settings");

  return (
    <header className={`topbar drag ${over ? "over" : ""}`} data-tauri-drag-region>
      <div className="topbar-left" data-tauri-drag-region>
        <LangSwitch />
      </div>
      <nav className="tabs no-drag" aria-label="Navigation">
        {tabs().map((n) => {
          const on = here === n.view;
          return (
            <button key={n.view} className={`tab ${on ? "active" : ""}`} onClick={() => go(n.view)} aria-current={on ? "page" : undefined}>
              {on && <motion.span layoutId="tab-pill" className="tab-pill" transition={{ duration: 0.34, ease: EASE }} />}
              {n.label}
              {n.view === "discover" && fresh > 0 && !on && (
                <span className="tab-note" title={count(fresh, "nouveauté à votre niveau", "nouveautés à votre niveau", "new find at your level", "new finds at your level")}>
                  {fresh > 99 ? "99+" : fresh}
                </span>
              )}
              {n.view === "chat" && chatBusy && !on && <span className="tab-live" aria-label={t("Réponse en cours", "Answer in progress")} />}
            </button>
          );
        })}
      </nav>
      <div className="topbar-right no-drag">
        <Activity />
        <button className="bar-btn" onClick={() => setPalette(true)} aria-label={t("Rechercher", "Search")} title={t(`Rechercher (${shortcut("K")})`, `Search (${shortcut("K")})`)}>
          <Icon name="search" size={17} />
          <span className="kbd">{shortcut("K")}</span>
        </button>
        <button className="bar-btn solid" onClick={() => openImport()} data-tour="import">
          <Icon name="plus" size={16} stroke={1.9} />
          {t("Importer", "Import")}
        </button>
        <button className={`bar-btn me ${view === "settings" ? "on" : ""}`} onClick={() => openSettings()} aria-label={profile} title={t("Réglages", "Settings")}>
          <Avatar size={28} />
        </button>
      </div>
    </header>
  );
}

function LangSwitch() {
  const lang = useLang();
  const langs = useLangs();
  const switchLang = useApp((s) => s.switchLang);
  const openSettings = useApp((s) => s.openSettings);
  const [open, setOpen] = useState(false);
  return (
    <span className="no-drag">
      <Menu
        open={open}
        onClose={() => setOpen(false)}
        anchor={
          <button className="lang-button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
            {langInfo(lang).name}
            <Icon name="chevron" size={15} />
          </button>
        }
      >
        {LANGS.filter((l) => langs.includes(l.code) || l.code === lang).map((l) => (
          <button
            key={l.code}
            className="menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void switchLang(l.code);
            }}
          >
            <span style={{ flex: 1 }}>{l.name}</span>
            {l.code === lang && <Icon name="check" size={16} />}
          </button>
        ))}
        <div className="menu-sep" />
        <button
          className="menu-item"
          role="menuitem"
          onClick={() => {
            setOpen(false);
            openSettings("langs");
          }}
        >
          {t("Ajouter une langue…", "Add a language…")}
        </button>
      </Menu>
    </span>
  );
}

/** Ce qui se passe en ce moment ; rien ne s'affiche quand il ne se passe rien. */
function Activity() {
  const [open, setOpen] = useState(false);
  const downloads = useApp((s) => s.downloads);
  const models = useApp((s) => s.models);
  const jobs = useImports((s) => s.jobs);
  const lingq = useLingq();
  const update = useUpdate();
  const backup = useBackup((s) => s.status);
  const snooze = useApp((s) => Number(s.settings.backup_snooze) || 0);

  const job = jobs.find((j) => j.status === "running");
  const queued = jobs.some((j) => j.status === "waiting" || j.status === "model");
  const loads = Object.entries(downloads).filter(([, d]) => !d.error);
  const failing = !!backup?.enabled && !!backup.error;
  const offer = !!backup && !backup.decided && Date.now() / 1000 - snooze > 7 * 86400;
  const updating = !update.dismissed && ["available", "downloading", "ready"].includes(update.phase);
  const working = !!job || queued || loads.length > 0 || lingq.phase === "importing" || update.phase === "downloading";
  const shown = working || failing || offer || updating;
  useEffect(() => {
    if (!shown) setOpen(false);
  }, [shown]);
  if (!shown) return null;

  // un seul anneau : le travail le plus avancé dans la file
  const pct = job?.progress ?? (loads[0] ? (loads[0][1].received / Math.max(1, loads[0][1].total)) * 100 : lingq.phase === "importing" && lingq.total ? (lingq.done / lingq.total) * 100 : null);
  const label = job ? stageText(job.stage) : t("Activité", "Activity");
  return (
    <Menu
      open={open}
      onClose={() => setOpen(false)}
      align="right"
      anchor={
        <button className="bar-btn" onClick={() => setOpen((o) => !o)} aria-label={label} title={label} aria-expanded={open}>
          {working ? (
            <svg className="act-ring" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <circle className={pct === null ? "turn" : ""} cx="12" cy="12" r="9" pathLength={100} strokeDasharray={`${pct === null ? 28 : Math.max(3, pct)} 100`} />
            </svg>
          ) : (
            <Icon name={updating ? "download" : "cloud"} size={18} />
          )}
          {!working && <span className={`act-dot ${failing ? "warn" : ""}`} />}
        </button>
      }
    >
      <div className="act-panel">
        <UpdateCard />
        <ImportQueueCard />
        {loads.map(([id, d]) => (
          <div key={id} className="act-row">
            <span className="act-row-head">
              <span>{models.find((m) => m.id === id)?.name ?? id}</span>
              <span className="muted num">{t(`${Math.round((d.received / Math.max(1, d.total)) * 100)} %`, `${Math.round((d.received / Math.max(1, d.total)) * 100)}%`)}</span>
            </span>
            <div className="bar">
              <i style={{ width: `${(d.received / Math.max(1, d.total)) * 100}%` }} />
            </div>
          </div>
        ))}
        <LingqCard />
        <BackupCard />
      </div>
    </Menu>
  );
}

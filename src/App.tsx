import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Guide } from "./components/Guide";
import { MobileNav, useCompact } from "./components/MobileNav";
import { News, useNewsOnUpdate } from "./components/News";
import { Palette } from "./components/Palette";
import { Preview } from "./components/Preview";
import { Shortcuts } from "./components/Shortcuts";
import { TopBar } from "./components/TopBar";
import { Tour } from "./components/Tour";
import { useHour } from "./components/Town";
import { WindowControls } from "./components/WindowControls";
import { EASE, Mark, Toasts } from "./components/ui";
import { api, isTauri } from "./lib/api";
import { startBackupEvents } from "./lib/backup";
import { setUiLang, t, type UiLang } from "./lib/i18n";
import { MEDIA_EXT, TEXT_EXT, extOf } from "./lib/importers";
import { useAppMenu, useWindowsKeys } from "./lib/menu";
import { isMobile, playableCodecs } from "./lib/platform";
import { useApp } from "./lib/store";
import { SKIES } from "./lib/town";
import { startUpdateChecks } from "./lib/updater";
import { Chat } from "./views/Chat";
import { DiscoverView } from "./views/Discover";
import { Home } from "./views/Home";
import { ImportSheet } from "./views/ImportSheet";
import { Library } from "./views/Library";
import { Onboarding } from "./views/Onboarding";
import { Playlists } from "./views/Playlists";
import { Progress } from "./views/Progress";
import { Review } from "./views/Review";
import { Settings } from "./views/Settings";
import { Vocabulary } from "./views/Vocabulary";
import { Reader } from "./views/reader/Reader";

function useTheme() {
  const theme = useApp((s) => s.settings.theme);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme !== "light" && mq.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    mq.addEventListener("change", apply);
    // la fenêtre suit le thème choisi (sur iPhone et iPad, pas de fenêtre : le système décide)
    if (isTauri && !isMobile) {
      import("@tauri-apps/api/window")
        .then(({ getCurrentWindow }) => getCurrentWindow().setTheme(theme === "system" ? null : (theme as "light" | "dark")))
        .catch(() => {});
    }
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
}

function useFileDrop(enabled: boolean) {
  const openImport = useApp((s) => s.openImport);
  const toast = useApp((s) => s.toast);
  const [over, setOver] = useState(false);
  useEffect(() => {
    // glisser-déposer : Mac et Windows (sur iPhone et iPad, l'import passe par l'app Fichiers)
    if (!isTauri || isMobile || !enabled) return;
    let unlisten: (() => void) | undefined;
    import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
      unlisten = await getCurrentWebview().onDragDropEvent((e) => {
        const p = e.payload;
        if (p.type === "enter" || p.type === "over") setOver(true);
        else if (p.type === "leave") setOver(false);
        else if (p.type === "drop") {
          setOver(false);
          const ok = p.paths.filter((f) => [...MEDIA_EXT, ...TEXT_EXT].includes(extOf(f)));
          if (ok.length) openImport(ok);
          else toast(t("Lumen ne sait pas lire ce type de fichier", "Lumen can't read this type of file"), "error");
        }
      });
    });
    return () => unlisten?.();
  }, [enabled, openImport, toast]);
  return over;
}

/** ⌘K dans un navigateur (sur Mac, la barre des menus s'en charge ; sous Windows, `useWindowsKeys`). */
function usePaletteKey() {
  useEffect(() => {
    if (isTauri) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      const s = useApp.getState();
      if (s.settings.onboarded && s.tour === null) s.setPalette(!s.palette);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function App() {
  const ready = useApp((s) => s.ready);
  const init = useApp((s) => s.init);
  const view = useApp((s) => s.view);
  const onboarded = useApp((s) => s.settings.onboarded);
  const replay = useApp((s) => s.replay);
  // langue de l'interface : appliquée avant le rendu des vues (t() la lit au rendu)
  const ui = useApp((s) => s.settings.ui_lang) as UiLang;
  if (ui) setUiLang(ui);
  const [failed, setFailed] = useState<string | null>(null);
  // la ville est derrière la barre de navigation (accueil non défilé)
  const [over, setOver] = useState(false);
  const sky = SKIES[useHour()];
  // iPhone : navigation en bas de l'écran
  const compact = useCompact();
  useEffect(() => {
    document.documentElement.classList.toggle("compact", compact);
  }, [compact]);

  useTheme();
  // barre des menus du Mac, dans la langue de Lumen et à jour de son état ;
  // sous Windows, ses raccourcis (Ctrl) sans barre des menus
  useAppMenu();
  useWindowsKeys();
  usePaletteKey();
  const dropping = useFileDrop(ready && !!onboarded);
  // après une mise à jour : ce qui a changé
  useNewsOnUpdate();

  useEffect(() => {
    // formats d'image que cette fenêtre lit : les vidéos en ligne arrivent dans le plus léger
    api()
      .mediaCodecs(playableCodecs())
      .catch(() => {});
    init()
      .then(() => {
        startUpdateChecks();
        startBackupEvents();
      })
      .catch((e) => setFailed(String(e)));
  }, [init]);

  // évite le menu contextuel du navigateur en dehors des champs de saisie
  useEffect(() => {
    if (!isTauri) return;
    const block = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (!el.closest("input, textarea")) e.preventDefault();
    };
    window.addEventListener("contextmenu", block);
    return () => window.removeEventListener("contextmenu", block);
  }, []);

  // sous Windows, les boutons de la fenêtre restent en haut à droite, quel que soit l'écran
  if (failed) {
    return (
      <>
        <div className="empty drag" data-tauri-drag-region style={{ height: "100%", justifyContent: "center" }}>
          <Mark size={40} />
          <h3>{t("Lumen n'a pas pu démarrer", "Lumen couldn't start")}</h3>
          <p>{failed}</p>
        </div>
        <WindowControls />
      </>
    );
  }

  if (!ready) {
    return (
      <>
        <div className="drag" data-tauri-drag-region style={{ height: "100%", display: "grid", placeItems: "center", background: "var(--bg)" }}>
          <Mark size={36} busy />
        </div>
        <WindowControls />
      </>
    );
  }

  if (!onboarded || replay)
    return (
      <>
        <Onboarding />
        <WindowControls />
      </>
    );

  // changer de langue remonte toute l'interface : chaque texte se recalcule
  return (
    <div key={ui} className={`app ${compact ? "compact" : ""}`} style={{ ["--sky-ink" as string]: sky.ink, ["--sky-paper" as string]: sky.sky[1] }}>
      <main className="main">
        {/* pas de fondu de sortie : la vue suivante est là tout de suite */}
        <motion.div key={view} className="stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.22, ease: EASE }}>
          {view === "home" && <Home onOver={setOver} />}
          {view === "library" && <Library />}
          {view === "discover" && <DiscoverView />}
          {view === "playlists" && <Playlists />}
          {view === "reader" && <Reader />}
          {view === "chat" && <Chat />}
          {view === "vocab" && <Vocabulary />}
          {view === "review" && <Review />}
          {view === "progress" && <Progress />}
          {view === "settings" && <Settings />}
        </motion.div>
      </main>
      {!compact && view !== "reader" && view !== "review" && <TopBar over={over && view === "home"} />}
      {compact && <MobileNav />}
      <ImportSheet />
      <Preview />
      <Palette />
      <Guide />
      <News />
      <Tour />
      <Shortcuts />
      <Toasts />
      <WindowControls />
      <AnimatePresence>
        {dropping && (
          <motion.div className="dropzone-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            <div className="dropzone-card">
              <h3>{t("Déposer pour importer", "Drop to import")}</h3>
              <p className="muted">{t("Livre, article, PDF, sous-titres, audio ou vidéo", "Book, article, PDF, subtitles, audio or video")}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { t } from "../../lib/i18n";
import { useApp } from "../../lib/store";

/** En-tête de la bibliothèque : ses deux pages (leçons, playlists) en guise de titre, et les outils à droite. */
export function LibHead({ at, children }: { at: "lessons" | "playlists"; children?: ReactNode }) {
  const go = useApp((s) => s.go);
  const openPlaylist = useApp((s) => s.openPlaylist);
  return (
    <header className="page-head lib-top">
      <h1 className="sr-only">{t("Bibliothèque", "Library")}</h1>
      <div className="big-tabs" role="tablist" aria-label={t("Bibliothèque", "Library")}>
        <button role="tab" aria-selected={at === "lessons"} className={at === "lessons" ? "on" : ""} onClick={() => go("library")}>
          {t("Leçons", "Lessons")}
          {at === "lessons" && <motion.span layoutId="lib-tab" className="big-tab-line" transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }} />}
        </button>
        <button role="tab" aria-selected={at === "playlists"} className={at === "playlists" ? "on" : ""} onClick={() => openPlaylist(null)}>
          Playlists
          {at === "playlists" && <motion.span layoutId="lib-tab" className="big-tab-line" transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }} />}
        </button>
      </div>
      <div className="lib-top-tools">{children}</div>
    </header>
  );
}

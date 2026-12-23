import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo } from "react";
import { actionLabel, compareVersions, releaseDate, RELEASES, runAction, tx, unseenReleases, versionOf, type Release } from "../lib/changelog";
import { t } from "../lib/i18n";
import { useApp, useLang } from "../lib/store";
import { Icon } from "./Icon";
import { Town } from "./Town";
import { EASE } from "./ui";

/* Nouveautés : après une mise à jour, ce qui a changé depuis la dernière version vue ;
   depuis Réglages › À propos, tout l'historique. */

/** Ouvre les nouveautés d'elles-mêmes après une mise à jour (jamais pendant l'accueil ou la visite). */
export function useNewsOnUpdate() {
  const ready = useApp((s) => s.ready);
  const onboarded = useApp((s) => s.settings.onboarded);
  const replay = useApp((s) => s.replay);
  const tour = useApp((s) => s.tour);
  const version = useApp((s) => s.info?.version ?? "");
  const seen = useApp((s) => s.settings.seen_version ?? "");
  useEffect(() => {
    if (!ready || !onboarded || replay || tour !== null || !version) return;
    const current = version.match(/\d+\.\d+\.\d+/)?.[0];
    if (!current || (seen && compareVersions(seen, current) >= 0)) return;
    if (!unseenReleases(version, seen).length) {
      // rien à raconter (version de correction) : on retient simplement la version
      void useApp.getState().setSetting("seen_version", current);
      return;
    }
    // un instant après l'ouverture, quand la bibliothèque est posée
    const timer = window.setTimeout(() => useApp.getState().openNews("update"), 1400);
    return () => window.clearTimeout(timer);
  }, [ready, onboarded, replay, tour, version, seen]);
}

export function News() {
  const which = useApp((s) => s.news);
  const close = useApp((s) => s.closeNews);
  const version = useApp((s) => s.info?.version ?? "");
  const seen = useApp((s) => s.settings.seen_version ?? "");
  const still = !!useReducedMotion();
  const lang = useLang();
  const known = useApp((s) => s.knownCount);

  // la liste est figée à l'ouverture : fermer (et retenir la version) ne la vide pas pendant la sortie
  const list = useMemo<Release[]>(() => {
    if (!which) return [];
    const unseen = which === "update" ? unseenReleases(version, seen) : [];
    return unseen.length ? unseen : RELEASES.filter((r) => r.items.length && compareVersions(versionOf(r, version), version) <= 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [which]);

  useEffect(() => {
    if (!which) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) return;
      // la fenêtre est modale : le lecteur derrière n'entend rien
      e.stopPropagation();
      if (e.key === "Escape" || (e.key === "Enter" && !(e.target as HTMLElement).closest?.("button"))) {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [which, close]);

  const act = (action: string) => {
    close();
    runAction(action);
  };

  const [head, ...older] = list;
  const v = head ? versionOf(head, version) : "";

  return (
    <AnimatePresence>
      {which && head && (
        <motion.div className="scrim news-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <motion.div
            className="news"
            role="dialog"
            aria-modal="true"
            aria-label={t("Nouveautés de Lumen", "What's new in Lumen")}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="news-sky">
              <Town lang={lang} known={Math.max(known, 300)} beacon />
              <button className="icon-btn news-close" onClick={close} aria-label={t("Fermer", "Close")}>
                <Icon name="close" size={16} />
              </button>
            </div>

            <div className="news-scroll">
              <header className="news-head">
                <h2>{tx(head.title)}</h2>
                <span className="news-date">
                  Lumen {v}
                  {releaseDate(head) && ` · ${releaseDate(head)}`}
                </span>
              </header>

              <ul className="news-items">
                {head.items.map((it, i) => (
                  <motion.li
                    key={i}
                    className="news-item"
                    initial={still ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.34, delay: 0.12 + i * 0.04, ease: EASE }}
                  >
                    <span className="news-body">
                      <strong>{tx(it.title)}</strong>
                      <span>{tx(it.body)}</span>
                      {it.action && (
                        <button className="text-btn" onClick={() => act(it.action!)}>
                          {actionLabel(it.action)}
                        </button>
                      )}
                    </span>
                  </motion.li>
                ))}
              </ul>

              {older.map((r) => (
                <details key={r.version} className="news-older">
                  <summary>
                    <strong>{tx(r.title)}</strong>
                    <span className="news-date">
                      Lumen {versionOf(r, version)}
                      {releaseDate(r) && ` · ${releaseDate(r)}`}
                    </span>
                  </summary>
                  <ul>
                    {r.items.map((it, i) => (
                      <li key={i}>
                        <strong>{tx(it.title)}</strong>
                        <span>{tx(it.body)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>

            <div className="news-foot">
              <button className="btn primary" onClick={close}>
                {t("Continuer", "Continue")}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

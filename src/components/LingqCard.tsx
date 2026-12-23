import { AnimatePresence, motion } from "motion/react";
import { stageText, useLingq } from "../lib/lingq";
import { useApp } from "../lib/store";
import { t } from "../lib/i18n";

/** Avancement de l'import LingQ dans le menu d'activité, hors des Réglages. */
export function LingqCard() {
  const { phase, stage, done, total } = useLingq();
  // cachée seulement sur la page LingQ des Réglages, qui montre déjà l'avancement
  const here = useApp((s) => s.view === "settings" && s.settingsTab === "lingq");
  const openSettings = useApp((s) => s.openSettings);
  const visible = phase === "importing" && !here;
  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          className="update-card"
          style={{ textAlign: "left", cursor: "pointer" }}
          onClick={() => openSettings("lingq")}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.3 }}
        >
          <div className="update-head">
            <span className="update-dot" />
            <strong>{t("Import LingQ", "LingQ import")}</strong>
          </div>
          <span className="muted">
            {stageText(stage)}
          </span>
          <div className="bar">
            <i style={{ width: `${total ? Math.min(100, (done / total) * 100) : 0}%` }} />
          </div>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

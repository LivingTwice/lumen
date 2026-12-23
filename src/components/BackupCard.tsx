import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { isCloud, joinOtherDevice, pickBackupFolder, placeDir, useBackup } from "../lib/backup";
import { isIOS } from "../lib/platform";
import { useApp } from "../lib/store";
import { Icon } from "./Icon";
import { t } from "../lib/i18n";

/** Une semaine de répit après « Plus tard ». */
const SNOOZE = 7 * 86400;

/** Barre latérale : propose la sauvegarde tant qu'elle n'est pas choisie,
 * (dans iCloud Drive, sinon dans un autre nuage du Mac), et signale une
 * sauvegarde qui échoue (accès refusé, disque débranché…). */
export function BackupCard() {
  const status = useBackup((s) => s.status);
  const saving = useBackup((s) => s.saving);
  // l'alerte se tait sur la page Sauvegarde des Réglages, qui dit déjà ce qui se passe
  const here = useApp((s) => s.view === "settings" && s.settingsTab === "backup");
  const showSettings = useApp((s) => s.openSettings);
  const toast = useApp((s) => s.toast);
  const snooze = useApp((s) => Number(s.settings.backup_snooze) || 0);
  const setSetting = useApp((s) => s.setSetting);

  // sans iCloud Drive, un autre nuage du Mac (Dropbox, Google Drive…) peut la recevoir
  const places = useBackup((s) => s.places);
  const undecided = !!status && !status.decided;
  const noDir = undecided && !status.dir;
  useEffect(() => {
    if (noDir && !useBackup.getState().places) void useBackup.getState().loadPlaces();
  }, [noDir]);
  const fallback = noDir ? places?.find((p) => p.kind !== "icloud") : undefined;
  // iPhone et iPad : le dossier se choisit d'abord dans l'app Fichiers (celui du Mac)
  const offer = undecided && (!!status.dir || !!fallback || isIOS) && Date.now() / 1000 - snooze > SNOOZE;
  const failing = !!status?.enabled && !!status.error && !saving && !status.running && !here;
  // « iCloud Drive », « Dropbox »… ; rien pour un dossier ordinaire
  const cloud = status?.dir ? (status.icloud ? "iCloud Drive" : isCloud(status.place) ? status.place.name : "") : (fallback?.name ?? "");

  const activate = async () => {
    // iPhone et iPad : choisir le dossier « Lumen » ; la progression du Mac qui s'y trouve
    // rejoint aussitôt celle de cet appareil, puis les deux restent réunis
    if (isIOS && !status?.dir) {
      const dir = await pickBackupFolder();
      if (!dir) return;
      await useBackup.getState().refresh();
      await joinOtherDevice();
    }
    if (fallback) {
      const dir = await placeDir(fallback);
      if (dir === null) return;
      await setSetting("backup_dir", dir);
    }
    if (!(await useBackup.getState().enable(true))) return;
    const where = cloud ? t(`dans ${cloud}`, `to ${cloud}`) : t("dans le dossier choisi", "to the chosen folder");
    toast(useBackup.getState().status?.last_at ? t(`Progression sauvegardée ${where}`, `Progress backed up ${where}`) : t(`Sauvegarde activée ${where}`, `Backup turned on, ${where}`), "light");
  };

  const openSettings = () => {
    showSettings("backup");
  };

  return (
    <AnimatePresence>
      {offer && (
        <motion.div
          key="offer"
          className="update-card"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.3 }}
        >
          <div className="update-head">
            <span className="update-dot" />
            <strong>{t("Sauvegarder la progression", "Back up your progress")}</strong>
            <button
              className="icon-btn"
              style={{ width: 24, height: 24, marginLeft: "auto" }}
              onClick={() => void setSetting("backup_snooze", String(Math.floor(Date.now() / 1000)))}
              aria-label={t("Plus tard", "Later")}
            >
              <Icon name="close" size={12} />
            </button>
          </div>
          <span className="muted" >
            {isIOS && !status?.dir
              ? t("Choisissez le dossier « Lumen » de votre\u00a0Mac", "Choose your\u00a0Mac's “Lumen” folder")
              : t(`Vos mots et vos leçons, copiés dans ${cloud || "un dossier"}`, `Your words and lessons, copied to ${cloud || "a folder"}`)}
          </span>
          <button className="btn sm primary" disabled={saving} onClick={() => void activate()}>
            {saving ? t("Sauvegarde…", "Backing up…") : isIOS && !status?.dir ? t("Choisir le dossier", "Choose the folder") : t("Activer", "Turn on")}
          </button>
        </motion.div>
      )}
      {failing && (
        <motion.button
          key="failing"
          className="update-card"
          style={{ textAlign: "left", cursor: "pointer" }}
          onClick={openSettings}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.3 }}
        >
          <div className="update-head">
            <span className="update-dot warn" />
            <strong>{t("Sauvegarde interrompue", "Backup interrupted")}</strong>
          </div>
          <span className="muted" >
            {status.error}
          </span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

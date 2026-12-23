import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar, AvatarArt } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { sampleFor, splitWords } from "../components/Guide";
import { Town, useHour } from "../components/Town";
import { EASE, Mark, Segmented, Switch } from "../components/ui";
import { api, errorText } from "../lib/api";
import { formatWhen, isCloud, pickBackupFolder, placeDir, reloadProgress, restoreStage, useBackup } from "../lib/backup";
import { count, t, type UiLang } from "../lib/i18n";
import { LANGS, STARTERS, featuredLangs, inLang, langInfo, langLower, starterCollection, type LangInfo } from "../lib/langs";
import { inFolder, isIOS } from "../lib/platform";
import { PROFILES, useRecommendedProfile } from "../lib/profiles";
import { formatBytes, useApp } from "../lib/store";
import type { BackupInfo, BackupRestored, LangCode } from "../lib/types";
import { HUES, NAME_MAX, avatarString, avatarStyles, choosePhoto, newSeed, userFrom, type AvatarStyle } from "../lib/user";
import { SKIES } from "../lib/town";
import { useDraft } from "./ProfileSection";

/*
 * L'accueil : la ville de la langue choisie, à l'aube (thème clair) ou à la tombée de la
 * nuit (thème sombre). Les questions se posent dans un panneau ; au-dessus des toits, le
 * ciel montre ce que chacune change (l'avatar, le bonjour de la langue, une traduction).
 */

const fade = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0 },
  transition: { duration: 0.24, ease: EASE },
};

export function Onboarding() {
  const setSetting = useApp((s) => s.setSetting);
  // la langue de l'interface peut changer à tout moment de l'accueil
  const ui = (useApp((s) => s.settings.ui_lang) || "fr") as UiLang;
  const download = useApp((s) => s.download);
  const models = useApp((s) => s.models);
  const refreshKnown = useApp((s) => s.refreshKnown);
  const openLesson = useApp((s) => s.openLesson);
  const replay = useApp((s) => s.replay);
  const setReplay = useApp((s) => s.setReplay);
  const [n, setN] = useState(0);
  // en relecture, les langues déjà choisies restent cochées
  const [langs, setLangs] = useState<LangCode[]>(() => (replay ? useApp.getState().langs() : []));
  const [profile, setProfile] = useState("balanced");
  // iPhone et iPad : le profil conseillé selon la mémoire de l'appareil, tant que rien n'est choisi
  const advised = useRecommendedProfile();
  const chose = useRef(false);
  useEffect(() => {
    if (!chose.current) setProfile(advised);
  }, [advised]);
  // « Qu'est-ce qu'un modèle ? » déplié à l'étape de l'IA
  const [what, setWhat] = useState(false);
  // la page s'efface sur la première leçon
  const [leaving, setLeaving] = useState(false);
  // la ville montrée : la dernière langue touchée
  const [shown, setShown] = useState<LangCode>(() => (replay ? useApp.getState().lang() : featuredLangs()[0]));
  const night = SKIES[useHour()].dark;
  const hour = night ? "evening" : "dawn";
  // sauvegarde : retrouver une progression (étape 4), ou sauvegarder la nouvelle
  const backup = useBackup((s) => s.status);
  const restoring = useBackup((s) => s.restoring);
  const restoreError = useBackup((s) => s.restoreError);
  const [found, setFound] = useState<BackupInfo[] | null>(null);
  // iPhone et iPad : le dossier « Lumen » d'iCloud Drive se choisit d'abord dans l'app Fichiers
  const [needFolder, setNeedFolder] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [restored, setRestored] = useState<BackupRestored | null>(null);
  // le profil de la sauvegarde restaurée (« Bon retour, Léa »)
  const [restoredUser, setRestoredUser] = useState<ReturnType<typeof userFrom> | null>(null);
  // profil : le nom se tape ici, l'avatar suit aussitôt
  const [meName, setMeName, saveMeName] = useDraft("user_name", NAME_MAX);
  const meAvatar = useApp((s) => s.settings.user_avatar ?? "");
  const mePhoto = useApp((s) => s.settings.user_photo ?? "");
  const me = userFrom(meName, meAvatar, mePhoto);
  const firstName = useApp((s) => (s.settings.user_name ?? "").trim());
  const [saveCloud, setSaveCloud] = useState(true);
  // nuages du Mac : sans iCloud Drive, la sauvegarde va dans le premier autre (Dropbox, Google Drive…)
  const places = useBackup((s) => s.places);
  const fallback = backup && !backup.dir ? places?.find((p) => p.kind !== "icloud") : undefined;
  // proposée tant que l'utilisateur n'a pas choisi (pas en relecture d'une sauvegarde déjà réglée)
  const offerBackup = !!backup && (!!backup.dir || !!fallback) && !backup.decided;
  // « iCloud Drive », « Dropbox »… ; vide pour un dossier ordinaire
  const cloudName = backup?.dir ? (backup.icloud ? "iCloud Drive" : isCloud(backup.place) ? backup.place.name : "") : (fallback?.name ?? "");
  // là où l'on cherche une sauvegarde à restaurer : seulement l'emplacement retenu
  const hereName = backup?.dir ? cloudName : "";

  useEffect(() => {
    void useBackup.getState().refresh();
    void useBackup.getState().loadPlaces();
  }, []);

  const toggle = (c: LangCode) => {
    const on = langs.includes(c);
    const next = on ? langs.filter((x) => x !== c) : [...langs, c];
    setLangs(next);
    setShown(on ? (next[next.length - 1] ?? c) : c);
  };
  const featured = LANGS.filter((l) => featuredLangs().includes(l.code));
  const others = LANGS.filter((l) => !featuredLangs().includes(l.code));
  const langTile = (l: LangInfo) => (
    <button key={l.code} className={`ob-lang ${langs.includes(l.code) ? "on" : ""}`} onClick={() => toggle(l.code)} aria-pressed={langs.includes(l.code)} title={l.native}>
      <span>{l.name}</span>
      <i className="pane-glyph" aria-hidden="true" />
    </button>
  );

  const startDownload = () => {
    const p = PROFILES.find((x) => x.id === profile)!;
    void setSetting("llm_model", p.llm);
    void setSetting("asr_model", p.asr);
    if (!models.find((m) => m.id === p.llm)?.installed) void download(p.llm);
    setN(4);
  };

  // ---------- retrouver une progression ----------

  const search = async () => {
    setFound(null);
    setSearchError("");
    try {
      const list = (await api().backupList()).filter((b) => !b.newer);
      setFound(list);
      setPicked(list[0]?.key ?? null);
    } catch (e) {
      setFound([]);
      setSearchError(errorText(e));
    }
  };

  const openRestore = () => {
    useBackup.setState({ restoreError: "" });
    setN(5);
    if (isIOS && !backup?.dir) {
      setNeedFolder(true);
      return;
    }
    void search();
  };

  const chooseFolder = async () => {
    const dir = await pickBackupFolder();
    if (!dir) return;
    setNeedFolder(false);
    if (!isIOS) await setSetting("backup_dir", dir);
    await useBackup.getState().refresh();
    void search();
  };

  // la sauvegarde d'un autre Mac peut être dans un autre nuage que celui de ce Mac
  const otherPlaces = (places ?? []).filter((p) => (p.kind === "icloud" ? !backup?.icloud : !inFolder(backup?.dir ?? "", p.path) || backup?.dir === p.path));
  const searchIn = async (p: NonNullable<typeof places>[number]) => {
    const dir = await placeDir(p);
    if (dir === null) return;
    await setSetting("backup_dir", dir);
    await useBackup.getState().refresh();
    void search();
  };

  const doRestore = async () => {
    const info = found?.find((b) => b.key === picked);
    if (!info) return;
    const r = await useBackup.getState().restore(info, null);
    if (!r) return;
    setRestored(r);
    setRestoredUser(userFrom(info.name, info.avatar, info.photo));
    const first = r.counts.langs.find((l) => LANGS.some((x) => x.code === l));
    if (first) setShown(first as LangCode);
    // les modèles d'IA ne voyagent pas avec la sauvegarde : on propose de les télécharger
    setN(models.some((m) => m.kind === "llm" && m.installed) ? 4 : 3);
  };

  const finishRestored = async () => {
    setLeaving(true);
    await new Promise((res) => setTimeout(res, 500));
    setReplay(false);
    // la base restaurée est relue : l'accueil laisse place à la bibliothèque
    await reloadProgress();
  };

  const finish = async () => {
    setLeaving(true);
    const started = performance.now();
    await setSetting("langs", langs.join(","));
    await setSetting("lang", langs[0]);
    let first = 0;
    for (const l of langs) {
      const s = STARTERS[l];
      // pas de doublon si la leçon d'accueil existe déjà (relecture de l'accueil)
      const existing = (await api().lessonsList(l)).find((x) => x.title === s.title);
      const id = existing ? existing.id : await api().lessonCreate({ lang: l, title: s.title, text: s.text, collection: starterCollection(), kind: "text" });
      if (!first) first = id;
    }
    await refreshKnown();
    const wait = 500 - (performance.now() - started);
    if (wait > 0) await new Promise((res) => setTimeout(res, wait));
    if (offerBackup && saveCloud && fallback) {
      const dir = await placeDir(fallback);
      if (dir !== null) await setSetting("backup_dir", dir);
    }
    if (offerBackup) await setSetting("backup_on", saveCloud ? "1" : "0");
    // les nouveautés de cette version ne concernent pas qui découvre Lumen
    const version = useApp.getState().info?.version.match(/\d+\.\d+\.\d+/)?.[0];
    if (version) await setSetting("seen_version", version);
    await setSetting("onboarded", "1");
    setReplay(false);
    openLesson(first);
    // puis la visite guidée, dans cette première leçon
    void useApp.getState().startTour();
    // macOS demande l'accès au nuage maintenant, juste après le choix
    if (offerBackup && saveCloud) void useBackup.getState().save();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && n === 0) setN(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [n]);

  const place = hereName || (backup?.icloud === false ? "" : "iCloud Drive");
  const dots = (
    <span className="ob-dots" aria-hidden="true">
      {[1, 2, 3].map((i) => (
        <i key={i} className={i <= n ? "on" : ""} />
      ))}
    </span>
  );
  const { lang: sampleLang, sample } = sampleFor(langs.includes(shown) ? shown : (langs[0] ?? shown));

  // ce que montre le ciel pendant une question
  const sky: ReactNode =
    n === 1 ? (
      <>
        <Avatar size={132} spec={me.avatar} name={me.name} photo={me.photo} empty={me.empty} />
        {me.name && <strong className="ob-sky-name">{me.name}</strong>}
      </>
    ) : n === 2 ? (
      <motion.strong key={shown} className="ob-hello" lang={shown} dir={langInfo(shown).rtl ? "rtl" : undefined} {...fade}>
        {langInfo(shown).hello}
      </motion.strong>
    ) : n === 3 ? (
      <p className="ob-sample" lang={sampleLang}>
        {splitWords(sample.text).map((w, i) =>
          i === sample.tap * 2 + 1 ? (
            <mark key={i}>
              {w}
              <small>{t(sample.fr, sample.en)}</small>
            </mark>
          ) : (
            w
          ),
        )}
      </p>
    ) : null;

  const form = n === 1 || n === 2 || n === 3 || n === 5;

  return (
    <div className={`ob ${form ? "asking" : ""}`} style={{ ["--sky-ink" as string]: SKIES[hour].ink }}>
      <Town lang={shown} known={restored ? Math.max(1, restored.counts.known) : 420} learning={60} hour={hour} beacon={n === 4} className="ob-town" />

      <div className="ob-top drag" data-tauri-drag-region />
      <div className="ob-uilang">
        <Segmented
          id="ob-uilang"
          value={ui}
          onChange={(v) => void setSetting("ui_lang", v)}
          options={[
            { value: "fr", label: "Français" },
            { value: "en", label: "English" },
          ]}
        />
      </div>

      <AnimatePresence mode="wait">
        {n === 0 && (
          <motion.div key="0" className="ob-title" {...fade}>
            <h1>Lumen</h1>
            <p>{t("Lisez et écoutez dans une autre langue. Chaque mot appris allume une fenêtre.", "Read and listen in another language. Every word you learn lights a window.")}</p>
            <div className="ob-title-actions">
              <button className="ob-cta" onClick={() => setN(1)}>
                {t("Commencer", "Get started")}
              </button>
              {!replay && (
                <button className="ob-quiet" onClick={openRestore}>
                  {t("Retrouver ma progression", "Restore my progress")}
                </button>
              )}
            </div>
          </motion.div>
        )}

        {n === 4 && (
          <motion.div key="4" className="ob-title ready" {...fade}>
            {restored && restoredUser && !restoredUser.empty && <Avatar size={72} spec={restoredUser.avatar} name={restoredUser.name} photo={restoredUser.photo} empty={false} />}
            <h1>
              {restored
                ? restoredUser?.name
                  ? t(`Bon retour, ${restoredUser.name}`, `Welcome back, ${restoredUser.name}`)
                  : t("Bon retour", "Welcome back")
                : firstName
                  ? t(`C'est prêt, ${firstName}`, `All set, ${firstName}`)
                  : t("C'est prêt", "All set")}
            </h1>
            <p>
              {restored
                ? `${count(restored.counts.known, "mot connu", "mots connus", "known word", "known words")}, ${count(restored.counts.lessons, "leçon", "leçons", "lesson", "lessons")}`
                : langs.length
                  ? t(`Une courte histoire vous attend ${inLang(langs[0])}`, `A short story is waiting for you ${inLang(langs[0])}`)
                  : t("Il reste à choisir une langue", "One thing left: choose a language")}
            </p>
            {!restored && offerBackup && (
              <label className="ob-backup">
                <span>
                  <strong>{cloudName ? t(`Sauvegarder dans ${cloudName}`, `Back up to ${cloudName}`) : t("Sauvegarder dans le dossier choisi", "Back up to the chosen folder")}</strong>
                  <small>{t("Pour tout retrouver sur un nouveau Mac", "To find everything again on a new Mac")}</small>
                </span>
                <Switch on={saveCloud} onChange={setSaveCloud} label={t("Sauvegarder ma progression", "Back up my progress")} />
              </label>
            )}
            <div className="ob-title-actions">
              {restored ? (
                <button className="ob-cta" onClick={finishRestored} disabled={leaving}>
                  {t("Ouvrir ma ville", "Open my town")}
                </button>
              ) : langs.length ? (
                <button className="ob-cta" onClick={finish} disabled={leaving}>
                  {t("Lire l'histoire", "Read the story")}
                </button>
              ) : (
                <button className="ob-cta" onClick={() => setN(2)}>
                  {t("Choisir une langue", "Choose a language")}
                </button>
              )}
            </div>
          </motion.div>
        )}

        {form && sky && (
          <motion.div key={`sky${n}`} className="ob-sky" {...fade}>
            {sky}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {form && (
          <motion.section
            key="panel"
            className="ob-panel"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ duration: 0.34, ease: EASE }}
          >
            <AnimatePresence mode="wait" initial={false}>
              {n === 1 && (
                <motion.div key="1" className="ob-step" {...fade}>
                  <div className="ob-body">
                    <h2>{t("Comment vous appeler ?", "What should we call you?")}</h2>
                    <p className="ob-sub">{t("Ce profil reste sur votre Mac", "This profile stays on your Mac")}</p>
                    <input
                      className="input ob-name"
                      value={meName}
                      placeholder={t("Prénom ou pseudo", "First name or nickname")}
                      onChange={(e) => setMeName(e.target.value)}
                      onBlur={saveMeName}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        saveMeName();
                        setN(2);
                      }}
                      aria-label={t("Prénom ou pseudo", "First name or nickname")}
                      spellCheck={false}
                      autoComplete="off"
                      autoFocus
                    />
                    <ObAvatarPicker name={me.name} />
                  </div>
                  <div className="ob-actions">
                    <button className="ob-back" onClick={() => setN(0)}>
                      {t("Retour", "Back")}
                    </button>
                    {dots}
                    <button
                      className="ob-cta"
                      onClick={() => {
                        saveMeName();
                        setN(2);
                      }}
                    >
                      {meName.trim() || !me.empty ? t("Continuer", "Continue") : t("Plus tard", "Later")}
                    </button>
                  </div>
                </motion.div>
              )}

              {n === 2 && (
                <motion.div key="2" className="ob-step" {...fade}>
                  <div className="ob-body">
                    <h2>{t("Que voulez-\u2060vous apprendre ?", "What do you want to learn?")}</h2>
                    <p className="ob-sub">{t("Une langue ou plusieurs, chacune a sa ville", "One language or several, each has its own town")}</p>
                    <div className="ob-langs">{featured.map(langTile)}</div>
                    <div className="ob-langs more">{others.map(langTile)}</div>
                  </div>
                  <div className="ob-actions">
                    <button className="ob-back" onClick={() => setN(1)}>
                      {t("Retour", "Back")}
                    </button>
                    {dots}
                    <button className="ob-cta" disabled={!langs.length} onClick={() => setN(3)}>
                      {t("Continuer", "Continue")}
                    </button>
                  </div>
                </motion.div>
              )}

              {n === 3 && (
                <motion.div key="3" className="ob-step" {...fade}>
                  <div className="ob-body">
                    <h2>{t("Choisissez votre IA", "Choose your AI")}</h2>
                    <p className="ob-sub">
                      {t("Elle traduit chaque mot dans sa phrase, sur ce Mac et sans Internet. Elle se télécharge pendant que vous lisez.", "It translates each word in its sentence, on this Mac and offline. It downloads while you read.")}
                    </p>
                    <div className="ob-profiles" role="radiogroup" aria-label={t("Modèle d'IA", "AI model")}>
                      {PROFILES.map((p) => (
                        <button
                          key={p.id}
                          role="radio"
                          aria-checked={profile === p.id}
                          className={`ob-profile ${profile === p.id ? "on" : ""}`}
                          onClick={() => {
                            chose.current = true;
                            setProfile(p.id);
                          }}
                        >
                          <span className="rays">
                            {[1, 2, 3].map((r) => (
                              <i key={r} className={r <= p.rays ? "on" : ""} />
                            ))}
                          </span>
                          <span className="grow">
                            <strong>{p.name}</strong>
                            <span>{isIOS && p.id === advised ? t("Conseillé pour ce Mac", "Advised for this Mac") : p.desc}</span>
                          </span>
                          <span className="num">{formatBytes(p.size)}</span>
                        </button>
                      ))}
                    </div>
                    <button className="text-btn ob-what" onClick={() => setWhat((w) => !w)} aria-expanded={what}>
                      {t("Qu'est-ce qu'un modèle ?", "What is a model?")}
                    </button>
                    {what && (
                      <motion.p className="ob-explain" {...fade}>
                        {t(
                          "Un fichier qui a appris les langues en lisant des milliards de phrases. Plus il est grand, plus il saisit les nuances, et plus il demande de mémoire. Vous pourrez en changer dans les Réglages.",
                          "A file that learned languages by reading billions of sentences. The bigger it is, the more nuance it catches, and the more memory it needs. You can switch in Settings.",
                        )}
                      </motion.p>
                    )}
                  </div>
                  <div className="ob-actions">
                    <button className="ob-back" onClick={() => setN(4)}>
                      {t("Plus tard", "Later")}
                    </button>
                    {dots}
                    <button className="ob-cta" onClick={startDownload}>
                      {t("Télécharger", "Download")}
                    </button>
                  </div>
                </motion.div>
              )}

              {n === 5 && (
                <motion.div key="5" className="ob-step" {...fade}>
                  <div className="ob-body">
                    <h2>{t("Retrouver ma progression", "Restore my progress")}</h2>
                    {needFolder ? (
                      <>
                        <p className="ob-sub">
                          {t(
                            "Choisissez le dossier « Lumen » de votre\u00a0Mac dans l'app Fichiers : iCloud Drive, Google Drive ou Dropbox.",
                            "Choose your\u00a0Mac's “Lumen” folder in the Files app: iCloud Drive, Google Drive or Dropbox.",
                          )}
                        </p>
                        <ul className="ob-notes">
                          <li>{t("Google Drive et Dropbox demandent leur app sur cet appareil", "Google Drive and Dropbox need their app on this device")}</li>
                          <li>{t("Pas de dossier Lumen ? Sur le\u00a0Mac, activez Réglages › Sauvegarde", "No Lumen folder? On the\u00a0Mac, turn on Settings › Backup")}</li>
                        </ul>
                      </>
                    ) : restoring ? (
                      <div className="ob-wait">
                        <Mark size={26} busy />
                        <span>{restoreStage(restoring.stage) ?? t("Restauration…", "Restoring…")}</span>
                        <div className="bar">
                          <i style={{ width: `${restoring.stage === "media" ? 8 + restoring.value * 92 : restoring.stage === "apply" ? 100 : 8}%` }} />
                        </div>
                      </div>
                    ) : found === null ? (
                      <div className="ob-wait">
                        <Mark size={26} busy />
                        <span>{place ? t(`Recherche dans ${place}…`, `Searching ${place}…`) : t("Recherche dans le dossier choisi…", "Searching the chosen folder…")}</span>
                      </div>
                    ) : found.length ? (
                      <div className="ob-profiles" role="radiogroup">
                        {found.map((b) => (
                          <BackupRow key={b.key} b={b} on={picked === b.key} onPick={() => setPicked(b.key)} />
                        ))}
                      </div>
                    ) : (
                      <p className="ob-sub">{searchError || (place ? t(`Aucune sauvegarde dans ${place}`, `No backup in ${place}`) : t("Aucune sauvegarde dans ce dossier", "No backup in this folder"))}</p>
                    )}
                    {found !== null && !found.length && !needFolder && (
                      <div className="ob-places">
                        {!isIOS &&
                          otherPlaces.slice(0, 3).map((p) => (
                            <button key={p.path || p.kind} className="btn soft" onClick={() => void searchIn(p)}>
                              {t(`Chercher dans ${p.name}`, `Look in ${p.name}`)}
                            </button>
                          ))}
                        <button className="btn soft" onClick={chooseFolder}>
                          {t("Choisir un dossier…", "Choose a folder…")}
                        </button>
                      </div>
                    )}
                    {restoreError && !restoring && <p className="ob-error">{restoreError}</p>}
                  </div>
                  <div className="ob-actions">
                    <button className="ob-back" onClick={() => setN(0)} disabled={!!restoring}>
                      {t("Retour", "Back")}
                    </button>
                    {needFolder ? (
                      <button className="ob-cta" onClick={chooseFolder}>
                        {t("Choisir le dossier", "Choose the folder")}
                      </button>
                    ) : found !== null && !found.length ? (
                      <button className="ob-cta" onClick={() => setN(1)}>
                        {t("Repartir de zéro", "Start fresh")}
                      </button>
                    ) : (
                      <button className="ob-cta" onClick={doRestore} disabled={!picked || !!restoring || found === null}>
                        {t("Restaurer", "Restore")}
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        )}
      </AnimatePresence>

      <div className={`ob-veil ${leaving ? "on" : ""}`} />
    </div>
  );
}

/** Choix de l'avatar à l'accueil : la photo, l'initiale ou une lumière, puis sa teinte. */
function ObAvatarPicker({ name }: { name: string }) {
  const avatar = useApp((s) => s.settings.user_avatar ?? "");
  const photo = useApp((s) => s.settings.user_photo ?? "");
  const setSetting = useApp((s) => s.setSetting);
  const toast = useApp((s) => s.toast);
  const me = userFrom(name, avatar, photo);
  // rien de choisi : aucune option n'est allumée
  const current: AvatarStyle | null = avatar ? me.avatar.style : null;
  // pas encore de graine : celle des aperçus, pour que la lumière choisie soit bien celle qu'on a vue
  const [fallback] = useState(newSeed);
  const seed = me.avatar.seed || fallback;
  const set = (style: AvatarStyle, hue = me.avatar.hue) => void setSetting("user_avatar", avatarString({ style, hue, seed }));

  const pickPhoto = async () => {
    try {
      const data = await choosePhoto();
      if (!data) return;
      await setSetting("user_photo", data);
      set("photo");
    } catch (e) {
      toast(errorText(e), "error");
    }
  };

  return (
    <div className="ob-me-picker">
      <div className="ob-me-styles" role="radiogroup" aria-label={t("Avatar", "Avatar")}>
        <button
          role="radio"
          aria-checked={current === "photo"}
          className={`ob-me-opt ${current === "photo" ? "on" : ""}`}
          onClick={() => (photo && current !== "photo" ? set("photo") : void pickPhoto())}
          title={photo ? t("Votre photo (toucher à nouveau pour en changer)", "Your photo (tap again to change it)") : t("Choisir une photo…", "Choose a photo…")}
        >
          <span className={`avatar ${photo ? "" : "ob-me-nophoto"}`} style={{ width: 42, height: 42 }}>
            {photo ? <img className="avatar-img" src={photo} alt="" draggable={false} /> : <Icon name="image" size={17} />}
          </span>
        </button>
        {avatarStyles().map((s) => (
          <button key={s.id} role="radio" aria-checked={current === s.id} className={`ob-me-opt ${current === s.id ? "on" : ""}`} onClick={() => set(s.id)} title={s.label}>
            <span className="avatar" style={{ width: 42, height: 42 }}>
              <AvatarArt spec={{ style: s.id, hue: me.avatar.hue, seed }} name={name} />
            </span>
          </button>
        ))}
      </div>
      <div className="ob-me-hues" role="radiogroup" aria-label={t("Teinte", "Hue")}>
        {HUES.map((h) => (
          <button
            key={h}
            role="radio"
            aria-checked={me.avatar.hue === h}
            aria-label={t(`Teinte ${h}°`, `Hue ${h}°`)}
            className={`me-hue ${me.avatar.hue === h ? "on" : ""}`}
            style={{ ["--h" as string]: h }}
            onClick={() => set(current && current !== "photo" ? current : "initial", h)}
          />
        ))}
      </div>
    </div>
  );
}

/** Une sauvegarde trouvée : l'avatar et le nom de son profil (sinon l'appareil), ce qu'elle contient. */
function BackupRow({ b, on, onPick }: { b: BackupInfo; on: boolean; onPick(): void }) {
  const who = userFrom(b.name, b.avatar, b.photo);
  return (
    <button role="radio" aria-checked={on} className={`ob-profile ${on ? "on" : ""}`} onClick={onPick}>
      {who.empty ? <Icon name="laptop" size={22} /> : <Avatar size={36} spec={who.avatar} name={who.name} photo={who.photo} empty={false} />}
      <span className="grow">
        <strong>{who.name || b.device_name}</strong>
        <span>
          {count(b.counts.known, "mot connu", "mots connus", "known word", "known words")} · {count(b.counts.lessons, "leçon", "leçons", "lesson", "lessons")} · {b.counts.langs.map((l) => langLower(l)).join(", ")}
        </span>
        <span>
          {who.name ? `${b.device_name}, ` : ""}
          {formatWhen(b.saved_at)}
        </span>
      </span>
    </button>
  );
}

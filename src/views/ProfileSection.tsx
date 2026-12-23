import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Avatar, AvatarArt } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { Segmented } from "../components/ui";
import { api, errorText } from "../lib/api";
import { useBackup } from "../lib/backup";
import { confirmAsk } from "../lib/dialogs";
import { count, locale, t } from "../lib/i18n";
import { langInfo } from "../lib/langs";
import { useApp, useLangs } from "../lib/store";
import type { LangCode } from "../lib/types";
import {
  HUES,
  INTEREST_MAX,
  INTERESTS_MAX,
  NAME_MAX,
  WHY_MAX,
  avatarString,
  avatarStyles,
  choosePhoto,
  interestLabel,
  interestSuggestions,
  interestsString,
  newSeed,
  oneLine,
  useUser,
  type AvatarSpec,
  type AvatarStyle,
} from "../lib/user";

/* Réglages › Profil : nom, avatar, ce qui motive, centres d'intérêt, et où
   vit ce profil. Rien de communautaire : il reste sur ce Mac et dans la
   sauvegarde iCloud de l'apprenant. */

const EASE = [0.22, 1, 0.36, 1] as const;

/** Champ texte enregistré en douceur : après une courte pause, et en quittant le champ. */
export function useDraft(key: string, max: number): [string, (v: string) => void, () => void] {
  const saved = useApp((s) => s.settings[key] ?? "");
  const setSetting = useApp((s) => s.setSetting);
  const [draft, setDraft] = useState(saved);
  const timer = useRef<number | undefined>(undefined);
  const editing = useRef(false);
  // une restauration ou un autre écran peut changer la valeur : le champ suit, sauf pendant la frappe
  useEffect(() => {
    if (!editing.current) setDraft(saved);
  }, [saved]);
  const commit = (v = draft) => {
    window.clearTimeout(timer.current);
    editing.current = false;
    const clean = v.trim();
    if (clean !== saved) void setSetting(key, clean);
    if (clean !== v) setDraft(clean);
  };
  const change = (v: string) => {
    const next = oneLine(v, max);
    editing.current = true;
    setDraft(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => commit(next), 500);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [draft, change, () => commit()];
}

/** « Sur Lumen depuis mars 2026 · 4 210 mots connus en italien et en anglais » */
function useJourney(): string {
  const langs = useLangs();
  const version = useApp((s) => s.libraryVersion);
  const [line, setLine] = useState("");
  const key = langs.join(",");
  useEffect(() => {
    let live = true;
    void Promise.all(key.split(",").filter(Boolean).map((l) => api().stats(l as LangCode).catch(() => null))).then((all) => {
      if (!live) return;
      const firsts = all.map((s) => s?.first_day).filter((d): d is string => !!d).sort();
      const known = all.reduce((n, s) => n + (s?.known ?? 0), 0);
      const parts: string[] = [];
      if (firsts[0]) {
        const since = new Date(firsts[0] + "T12:00:00").toLocaleDateString(locale(), { month: "long", year: "numeric" });
        parts.push(t(`Sur Lumen depuis ${since}`, `On Lumen since ${since}`));
      }
      if (known > 0) parts.push(count(known, "mot connu", "mots connus", "known word", "known words"));
      setLine(parts.join(" · "));
    });
    return () => {
      live = false;
    };
  }, [key, version]);
  return line;
}

export function ProfileSection() {
  const me = useUser();
  const setSetting = useApp((s) => s.setSetting);
  const toast = useApp((s) => s.toast);
  const langs = useLangs();
  const still = !!useReducedMotion();
  const [name, setName, saveName] = useDraft("user_name", NAME_MAX);
  const [why, setWhy, saveWhy] = useDraft("user_why", WHY_MAX);
  const journey = useJourney();
  const agree = useApp((s) => s.settings.user_agree ?? "");

  const setAvatar = (a: AvatarSpec) => void setSetting("user_avatar", avatarString(a));

  const pickPhoto = async () => {
    try {
      const data = await choosePhoto();
      if (!data) return;
      await setSetting("user_photo", data);
      setAvatar({ ...me.avatar, style: "photo" });
    } catch (e) {
      toast(errorText(e), "error");
    }
  };

  const removePhoto = async () => {
    await setSetting("user_photo", "");
    if (me.avatar.style === "photo") setAvatar({ ...me.avatar, style: "initial" });
  };

  const clearAll = async () => {
    const ok = await confirmAsk(
      t("Effacer votre profil ? Vos mots et vos leçons ne changent pas.", "Erase your profile? Your words and lessons don't change."),
      t("Effacer le profil", "Erase the profile"),
      t("Effacer", "Erase"),
    );
    if (!ok) return;
    for (const k of ["user_name", "user_avatar", "user_photo", "user_why", "user_interests", "user_agree"]) await setSetting(k, "");
  };

  return (
    <>
      <motion.div className="me-hero" initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}>
        <span className="me-hero-avatar">
          <Avatar size={92} />
        </span>
        <div className="me-hero-text">
          <label className="me-name-label" htmlFor="me-name">
            {t("Comment Lumen vous appelle", "What Lumen calls you")}
          </label>
          <input
            id="me-name"
            className="me-name"
            value={name}
            placeholder={t("Votre prénom ou un pseudo", "Your first name or a nickname")}
            onChange={(e) => setName(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            spellCheck={false}
            autoComplete="off"
          />
          <span className="me-journey">
            {langs.map((l) => (
              <span key={l} className="lang-badge" style={{ background: langInfo(l).color }} title={langInfo(l).name}>
                {langInfo(l).badge}
              </span>
            ))}
            <span>{journey}</span>
          </span>
        </div>
      </motion.div>

      <section className="set-section">
        <h3>{t("Avatar", "Avatar")}</h3>
        <AvatarPicker onPhoto={pickPhoto} onRemovePhoto={removePhoto} />
      </section>

      <section className="set-section">
        <h3>{t("Ce qui vous fait apprendre", "Why you're learning")}</h3>
        <p>
          {t("Rappelé dans Progrès", "Shown in Progress")}
        </p>
        <div className="me-why-field">
          <input
            className="input me-why"
            value={why}
            placeholder={t("Parler avec ma famille à Naples", "Talk with my family in Naples")}
            onChange={(e) => setWhy(e.target.value)}
            onBlur={saveWhy}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            aria-label={t("Ce qui vous fait apprendre", "Why you're learning")}
          />
          <span className="me-count num" aria-hidden="true">
            {why.length > WHY_MAX - 30 ? WHY_MAX - why.length : ""}
          </span>
        </div>
      </section>

      <section className="set-section">
        <h3>{t("Quand le chat vous écrit", "When the chat writes to you")}</h3>
        <p>
          {t("« prêt » ou « prête », « pronto » ou « pronta »", "“prêt” or “prête”, “pronto” or “pronta”")}
        </p>
        <div className="set-card">
          <div className="set-row">
            <div className="grow">
              <strong>{t("Accorder", "Agree")}</strong>
            </div>
            <Segmented
              id="me-agree"
              label={t("Accords", "Agreement")}
              value={agree}
              onChange={(v) => void setSetting("user_agree", v)}
              options={[
                { value: "f", label: t("Au féminin", "Feminine") },
                { value: "m", label: t("Au masculin", "Masculine") },
                { value: "", label: t("Sans préférence", "No preference") },
              ]}
            />
          </div>
        </div>
      </section>

      <section className="set-section">
        <h3>{t("Vos centres d'intérêt", "Your interests")}</h3>
        <p>
          {t(`Proposés comme sujets de podcasts, ${INTERESTS_MAX}\u00a0au plus`, `Suggested as podcast topics, up to ${INTERESTS_MAX}`)}
        </p>
        <Interests />
      </section>

      <WhereItLives />

      {!me.empty || me.why || me.interests.length || agree ? (
        <div className="me-erase">
          <button className="btn sm ghost" onClick={() => void clearAll()}>
            {t("Effacer mon profil", "Erase my profile")}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** Choix de l'avatar : la photo, l'initiale ou une lumière ; sa teinte ; « Une autre ». */
function AvatarPicker({ onPhoto, onRemovePhoto }: { onPhoto(): void; onRemovePhoto(): void }) {
  const me = useUser();
  const photo = useApp((s) => s.settings.user_photo ?? "");
  const setSetting = useApp((s) => s.setSetting);
  // rien de choisi encore : aucune option n'est allumée
  const current: AvatarStyle | null = me.empty ? null : me.avatar.style;
  const set = (patch: Partial<AvatarSpec>) => void setSetting("user_avatar", avatarString({ ...me.avatar, ...patch }));
  const generated = current === "dawn" || current === "halo" || current === "aurora" || current === "night";
  // pas encore de graine : celle des aperçus, pour que la lumière choisie soit bien celle qu'on a vue
  const [fallback] = useState(newSeed);
  const seed = me.avatar.seed || fallback;

  const choose = (style: AvatarStyle) => set({ style, seed });

  return (
    <div className="set-card me-avatar-card">
      <div className="me-avatars" role="radiogroup" aria-label={t("Avatar", "Avatar")}>
        <button
          role="radio"
          aria-checked={current === "photo"}
          className={`me-avatar-opt ${current === "photo" ? "on" : ""}`}
          onClick={() => (photo ? choose("photo") : onPhoto())}
        >
          {current === "photo" && <motion.span layoutId="me-avatar-ring" className="me-avatar-ring" transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }} />}
          <span className={`avatar ${photo ? "" : "me-photo-empty"}`} style={{ width: 56, height: 56 }}>
            {photo ? <img className="avatar-img" src={photo} alt="" draggable={false} /> : <Icon name="image" size={20} />}
          </span>
          <span className="me-avatar-label">{t("Photo", "Photo")}</span>
        </button>
        {avatarStyles().map((s) => (
          <button key={s.id} role="radio" aria-checked={current === s.id} className={`me-avatar-opt ${current === s.id ? "on" : ""}`} onClick={() => choose(s.id)}>
            {current === s.id && <motion.span layoutId="me-avatar-ring" className="me-avatar-ring" transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }} />}
            <span className="avatar" style={{ width: 56, height: 56 }}>
              <AvatarArt spec={{ style: s.id, hue: me.avatar.hue, seed }} name={me.name} />
            </span>
            <span className="me-avatar-label">{s.label}</span>
          </button>
        ))}
      </div>
      <div className="me-avatar-tools">
        <AnimatePresence mode="popLayout" initial={false}>
          {current === "photo" ? (
            <motion.div key="photo" className="me-tools-row" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <button className="btn sm soft" onClick={onPhoto}>
                {t("Changer de photo", "Change photo")}
              </button>
              <button className="btn sm ghost" onClick={onRemovePhoto}>
                {t("Retirer la photo", "Remove photo")}
              </button>
            </motion.div>
          ) : (
            <motion.div key="hues" className="me-tools-row" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="me-hues" role="radiogroup" aria-label={t("Teinte", "Hue")}>
                {HUES.map((h) => (
                  <button
                    key={h}
                    role="radio"
                    aria-checked={me.avatar.hue === h}
                    aria-label={t(`Teinte ${h}°`, `Hue ${h}°`)}
                    className={`me-hue ${me.avatar.hue === h ? "on" : ""}`}
                    style={{ ["--h" as string]: h }}
                    onClick={() => set({ hue: h, seed, ...(me.empty ? { style: "initial" as AvatarStyle } : {}) })}
                  />
                ))}
              </div>
              {generated && (
                <button className="btn sm soft" onClick={() => set({ seed: newSeed() })}>
                  {t("Une autre lumière", "Another light")}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Centres d'intérêt : suggestions à allumer, et ceux qu'on ajoute soi-même. */
function Interests() {
  const me = useUser();
  const setSetting = useApp((s) => s.setSetting);
  const [custom, setCustom] = useState("");
  const list = me.interests;
  const full = list.length >= INTERESTS_MAX;
  const save = (next: string[]) => void setSetting("user_interests", interestsString(next));
  const toggle = (id: string) => save(list.includes(id) ? list.filter((x) => x !== id) : full ? list : [...list, id]);
  const add = () => {
    const v = custom.trim();
    if (!v || full) return;
    // une suggestion tapée à la main s'allume plutôt que de faire doublon
    const known = interestSuggestions().find((x) => x.label.toLowerCase() === v.toLowerCase());
    const id = known?.id ?? v;
    if (!list.some((x) => x.toLowerCase() === id.toLowerCase())) save([...list, id]);
    setCustom("");
  };
  const mine = list.filter((x) => !x.startsWith("#"));
  return (
    <div className="me-interests">
      {interestSuggestions().map((s) => {
        const on = list.includes(s.id);
        return (
          <button key={s.id} className={`idea ${on ? "on" : ""}`} aria-pressed={on} disabled={!on && full} onClick={() => toggle(s.id)}>
            {on && <Icon name="check" size={12} stroke={2.4} />}
            {s.label}
          </button>
        );
      })}
      {mine.map((x) => (
        <span key={x} className="idea on me-own">
          {interestLabel(x)}
          <button onClick={() => toggle(x)} aria-label={t(`Retirer ${x}`, `Remove ${x}`)}>
            <Icon name="close" size={10} stroke={2.4} />
          </button>
        </span>
      ))}
      {!full && (
        <span className="idea me-add">
          <Icon name="plus" size={12} stroke={2.2} />
          <input
            value={custom}
            placeholder={t("Autre chose…", "Something else…")}
            onChange={(e) => setCustom(oneLine(e.target.value, INTEREST_MAX))}
            onKeyDown={(e) => e.key === "Enter" && add()}
            onBlur={add}
            aria-label={t("Ajouter un centre d'intérêt", "Add an interest")}
          />
        </span>
      )}
    </div>
  );
}

/** Le profil reste ici, et dans la sauvegarde si elle est activée. */
function WhereItLives() {
  const saved = useBackup((s) => !!s.status?.enabled);
  const openSettings = useApp((s) => s.openSettings);
  useEffect(() => {
    void useBackup.getState().refresh();
  }, []);
  return (
    <p className="me-where">
      {saved ? t("Gardé sur ce Mac et dans votre sauvegarde, lu seulement par le chat local", "Kept on this Mac and in your backup, read only by the local chat") : t("Gardé sur ce Mac, lu seulement par le chat local", "Kept on this Mac, read only by the local chat")}
      {!saved && (
        <button className="text-btn" onClick={() => openSettings("backup")}>
          {t("Activer la sauvegarde", "Turn on the backup")}
        </button>
      )}
    </p>
  );
}

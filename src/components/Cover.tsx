import { useMemo, useState } from "react";
import { api, errorText } from "../lib/api";
import { chooseCover, youtubeId, youtubeThumbs } from "../lib/covers";
import { formatDuration, useApp } from "../lib/store";
import type { LessonSummary } from "../lib/types";
import { artColors, CoverArt } from "./CoverArt";
import { Icon, type IconName } from "./Icon";
import { Menu } from "./ui";
import { t } from "../lib/i18n";

export const KIND: Record<string, { label: string; icon: IconName }> = {
  text: { get label() { return t("Texte", "Text"); }, icon: "text" },
  web: { label: "Article", icon: "globe" },
  book: { get label() { return t("Livre", "Book"); }, icon: "book" },
  pdf: { label: "PDF", icon: "file" },
  subtitles: { get label() { return t("Sous-titres", "Subtitles"); }, icon: "text" },
  audio: { label: "Audio", icon: "wave" },
  video: { get label() { return t("Vidéo", "Video"); }, icon: "video" },
  simplified: { get label() { return t("Simplifié", "Simplified"); }, icon: "sparkle" },
};

// ---------- couverture complète ----------

type CoverLesson = Pick<LessonSummary, "id" | "hue" | "kind" | "source" | "cover_path">;

/**
 * Couverture d'une leçon : l'image choisie, sinon la miniature YouTube,
 * sinon l'affiche dessinée (CoverArt, qui sert aussi de fond pendant le chargement).
 */
export function Cover({
  lesson,
  big = false,
  progress = 0,
  editable = false,
  bare = false,
  duration = 0,
}: {
  lesson: CoverLesson;
  big?: boolean;
  progress?: number;
  editable?: boolean;
  /** image seule, sans étiquette ni avancement (vignettes, mosaïques) */
  bare?: boolean;
  /** durée du son ou de la vidéo, en secondes (0 : rien n'est affiché) */
  duration?: number;
}) {
  const yt = useMemo(() => youtubeId(lesson.source), [lesson.source]);
  const [stage, setStage] = useState(0);
  const [shown, setShown] = useState<string | null>(null);
  const custom = lesson.cover_path ? api().mediaUrl(lesson.cover_path) : null;
  const src = custom ?? (yt ? youtubeThumbs(yt)[stage] : undefined) ?? null;
  const k = KIND[lesson.kind] ?? KIND.text;
  // chapitre d'un livre : sa couverture se tient debout sur son reflet, sans être rognée
  const standing = !!custom && lesson.kind === "book";

  return (
    <div className={`cover-box ${big ? "big" : ""}`}>
      <div className={`cover ${standing ? "standing" : ""}`}>
        <CoverArt seed={lesson.id} hue={lesson.hue} />
        {standing && <img className={`cover-blur ${shown === src ? "on" : ""}`} src={custom} alt="" draggable={false} />}
        {src && (
          <img
            key={src}
            className={`cover-img ${shown === src ? "on" : ""}`}
            src={src}
            alt=""
            draggable={false}
            onLoad={(e) => {
              // YouTube renvoie une vignette grise de 120 px quand la haute définition n'existe pas
              if (!custom && stage === 0 && e.currentTarget.naturalWidth < 200) setStage(1);
              else setShown(src);
            }}
            onError={() => !custom && setStage((s) => s + 1)}
          />
        )}
        {!bare && (
          <span className="cover-kind">
            {!duration && k.label}
            {duration >= 1 && <span className="cover-duration num">{formatDuration(duration)}</span>}
          </span>
        )}
        {!bare && progress > 0.005 && progress < 0.995 && (
          <span className="cover-progress" aria-hidden="true">
            <i style={{ width: `${progress * 100}%` }} />
          </span>
        )}
      </div>
      {editable && <CoverButton lessonId={lesson.id} custom={!!lesson.cover_path} />}
    </div>
  );
}

/** Un papier sombre porte un titre clair. */
const isDark = (hex: string) => [1, 3, 5].reduce((sum, i, k) => sum + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) < 110;

/**
 * Couverture d'un livre : le livre debout sur le reflet flou de sa couverture ;
 * sans image, une jaquette générée qui porte son titre. `lesson` : le premier
 * chapitre (couverture partagée par tous) ; `also` : les autres, qui changent
 * de couverture avec lui.
 */
export function BookCover({
  lesson,
  title,
  label,
  progress = 0,
  editable = false,
  also,
  bare = false,
}: {
  lesson: CoverLesson;
  title: string;
  /** étiquette du bas : « Livre · 24 chapitres » */
  label?: string;
  progress?: number;
  editable?: boolean;
  also?: number[];
  bare?: boolean;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const src = lesson.cover_path ? api().mediaUrl(lesson.cover_path) : null;
  const on = !!src && shown === src;
  const [paper, shape, , ink, lamp] = artColors(lesson.id * 31 + 7, lesson.hue);
  return (
    <div className="cover-box">
      <div className="cover book-cover" style={{ background: shape }}>
        {src && <img className={`cover-blur ${on ? "on" : ""}`} src={src} alt="" draggable={false} />}
        <span className={`book-3d ${src && !on ? "waiting" : ""}`}>
          {src ? (
            <img key={src} className="book-face" src={src} alt="" draggable={false} onLoad={() => setShown(src)} onError={() => setShown(null)} />
          ) : (
            <span className="book-jacket" style={{ background: paper, color: isDark(paper) ? lamp : ink }}>
              <CoverArt seed={lesson.id * 31 + 7} hue={lesson.hue} />
              <span className="book-jacket-title">{title}</span>
            </span>
          )}
          <span className="book-spine" aria-hidden="true" />
        </span>
        {!bare && label && (
          <span className="cover-kind">
            {label}
          </span>
        )}
        {!bare && progress > 0.005 && progress < 0.995 && (
          <span className="cover-progress" aria-hidden="true">
            <i style={{ width: `${progress * 100}%` }} />
          </span>
        )}
      </div>
      {editable && <CoverButton lessonId={lesson.id} custom={!!lesson.cover_path} also={also} />}
    </div>
  );
}

/**
 * Couverture d'une playlist : la couverture de sa première leçon, ou une
 * mosaïque des quatre premières ; vide, une œuvre générée pour elle.
 */
export function PlaylistCover({ lessons, seed, big = false }: { lessons: CoverLesson[]; seed: number; big?: boolean }) {
  const tiles = lessons.length >= 4 ? lessons.slice(0, 4) : lessons.slice(0, 1);
  return (
    <div className={`cover-box pl-cover ${big ? "pl-big" : ""}`}>
      <div className={`cover pl-mosaic n${tiles.length}`}>
        {tiles.length === 0 ? (
          <>
            <CoverArt seed={seed * 7919 + 13} hue={(seed * 47 + 28) % 360} />
            <span className="pl-empty-icon">
              <Icon name="playlist" size={big ? 34 : 24} stroke={1.6} />
            </span>
          </>
        ) : (
          tiles.map((l) => <Cover key={l.id} lesson={l} bare />)
        )}
      </div>
    </div>
  );
}

/** Petit bouton discret (au survol) pour choisir ou retirer une couverture. */
function CoverButton({ lessonId, custom, also }: { lessonId: number; custom: boolean; also?: number[] }) {
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useApp((s) => s.toast);
  const bump = useApp((s) => s.bumpLibrary);

  const choose = async () => {
    setMenu(false);
    setBusy(true);
    try {
      if (await chooseCover(lessonId, also)) {
        bump();
        toast(t("Nouvelle couverture", "New cover"), "light");
      }
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setMenu(false);
    try {
      await api().lessonSetCover(lessonId, null, null, also);
      bump();
    } catch (e) {
      toast(errorText(e), "error");
    }
  };

  const button = (
    <button
      className={`cover-edit ${busy ? "busy" : ""}`}
      onClick={() => (custom ? setMenu((m) => !m) : void choose())}
      disabled={busy}
      aria-label={t("Changer la couverture", "Change the cover")}
      title={t("Changer la couverture", "Change the cover")}
    >
      <Icon name="image" size={13} stroke={1.9} />
    </button>
  );
  return (
    <div className={`cover-edit-wrap ${menu ? "open" : ""}`}>
      {custom ? (
        <Menu open={menu} onClose={() => setMenu(false)} align="right" anchor={button}>
          <button className="menu-item" onClick={choose}>
            <Icon name="image" size={16} /> {t("Choisir une autre image", "Choose another image")}
          </button>
          <div className="menu-sep" />
          <button className="menu-item danger" onClick={remove}>
            <Icon name="close" size={16} /> {t("Retirer la couverture", "Remove the cover")}
          </button>
        </Menu>
      ) : (
        button
      )}
    </div>
  );
}

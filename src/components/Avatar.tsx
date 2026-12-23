import { AnimatePresence, motion } from "motion/react";
import { useMemo, type ReactNode } from "react";
import { avatarString, initialOf, useUser, type AvatarSpec } from "../lib/user";
import { rng } from "./CoverArt";

/* Avatar de l'apprenant : l'initiale de son nom, une petite affiche en aplats dans sa
   teinte (soleil, phare, vagues, lune : toujours la même pour une même graine) ou sa
   photo. Dessiné dans un carré de 100, coins arrondis par le CSS. */

const S = 100;
const LAMP = "#ffd662";

const hsl = (h: number, s: number, l: number) => `hsl(${((h % 360) + 360) % 360} ${s}% ${l}%)`;

/** Silhouette, quand il n'y a ni nom ni avatar. */
function silhouette(color: string, opacity = 1): ReactNode {
  return (
    <g fill={color} opacity={opacity}>
      <circle cx="50" cy="40" r="15" />
      <path d="M22 84c3-15 14-24 28-24s25 9 28 24z" />
    </g>
  );
}

function art(a: AvatarSpec, name: string): ReactNode {
  const r = rng(Math.imul(a.seed + 7, 2654435761) ^ (a.hue * 7919));
  const h = a.hue;
  const [sky, mid, deep, ink] = [hsl(h, 74, 64), hsl(h - 6, 56, 46), hsl(h - 14, 48, 28), hsl(h - 18, 42, 14)];
  const hill = (y: number, amp: number, phase: number) => {
    let d = `M0 ${S}V${y.toFixed(1)}`;
    for (let x = 0; x <= S; x += 5) d += `L${x} ${(y + Math.sin((x / S) * Math.PI * 1.9 + phase) * amp).toFixed(1)}`;
    return `${d}L${S} ${S}Z`;
  };

  switch (a.style) {
    // le soleil derrière les collines
    case "dawn": {
      const x = 34 + r() * 32;
      const y = 60 + r() * 6;
      return (
        <>
          <rect width={S} height={S} fill={sky} />
          <circle cx={x} cy={y - 6} r={20 + r() * 5} fill={LAMP} />
          <path d={hill(y + 2, 5 + r() * 4, r() * 6.28)} fill={mid} />
          <path d={hill(y + 17, 4 + r() * 4, r() * 6.28)} fill={deep} />
        </>
      );
    }
    // le phare et son faisceau
    case "halo": {
      const x = 38 + r() * 24;
      return (
        <>
          <rect width={S} height={S} fill={deep} />
          <path d={`M${x} 31L-10 ${2 + r() * 10}V${56 + r() * 8}ZM${x} 31L110 ${6 + r() * 10}V${54 + r() * 8}Z`} fill={LAMP} opacity=".5" />
          <path d={`M${x - 7} 38h14l5 50h-24Z`} fill="#fff" />
          <path d={`M${x - 8.4} 52h16.8l1.4 14h-19.6Z`} fill={mid} />
          <rect x={x - 5} y="26" width="10" height="10" fill={LAMP} />
          <path d={`M${x - 8} 26L${x} 16l8 10ZM${x - 10} 36h20v3h-20Z`} fill={ink} />
          <rect y="84" width={S} height="16" fill={ink} />
        </>
      );
    }
    // la mer, vague après vague
    case "aurora": {
      const at = r() * 6.28;
      const x = 24 + r() * 52;
      const wave = (y: number, k: number) => {
        let d = `M0 ${S}V${y}`;
        for (let i = 0; i <= S; i += 4) d += `L${i} ${(y + Math.sin(i / 7.5 + at + k * 2.1) * 3.2).toFixed(1)}`;
        return `${d}L${S} ${S}Z`;
      };
      return (
        <>
          <rect width={S} height={S} fill={sky} />
          <circle cx={x} cy="29" r="11" fill="#fff6dc" />
          <path d={wave(48, 0)} fill={mid} />
          <path d={wave(63, 1)} fill={deep} />
          <path d={wave(79, 2)} fill={ink} />
        </>
      );
    }
    // la lune au-dessus d'un toit, une fenêtre allumée
    case "night": {
      const x = 30 + r() * 22;
      const roof = 58 + r() * 20;
      return (
        <>
          <rect width={S} height={S} fill={ink} />
          <path d={`M${x + 6} 14a18 18 0 1 0 14 29a15 15 0 1 1-14-29Z`} fill="#fff2cc" />
          <path d={`M${roof - 34} 74L${roof} 50l34 24v26h-68Z`} fill={mid} />
          <path d={`M${roof - 40} 75L${roof} 46l40 29h-10L${roof} 53L${roof - 30} 75Z`} fill={deep} />
          <path d={`M${roof - 6} 88V74a6 6 0 0 1 12 0v14Z`} fill={LAMP} />
        </>
      );
    }
    // la première lettre du nom
    default: {
      const letter = initialOf(name);
      return (
        <>
          <rect width={S} height={S} fill={hsl(h, 78, 72)} />
          {letter ? (
            <text
              x="50"
              y="53"
              textAnchor="middle"
              dominantBaseline="central"
              style={{ fontFamily: "var(--font-ui)" }}
              fontWeight={540}
              fontSize={letter.length > 1 || /\p{Extended_Pictographic}/u.test(letter) ? 44 : 52}
              fill={hsl(h - 12, 58, 18)}
            >
              {letter}
            </text>
          ) : (
            silhouette(hsl(h - 12, 50, 26))
          )}
        </>
      );
    }
  }
}

/** Dessin d'un avatar donné (aperçus du choix, sauvegardes d'un autre Mac). */
export function AvatarArt({ spec, name, photo }: { spec: AvatarSpec; name: string; photo?: string }) {
  const body = useMemo(() => (spec.style === "photo" ? null : art(spec, name)), [spec, name]);
  if (spec.style === "photo" && photo) return <img className="avatar-img" src={photo} alt="" draggable={false} />;
  return (
    <svg className="avatar-svg" viewBox={`0 0 ${S} ${S}`} aria-hidden="true">
      {body}
    </svg>
  );
}

/**
 * Avatar aux coins arrondis. Sans propriétés : celui de l'apprenant (silhouette
 * tant qu'il n'a rien choisi). Un changement d'avatar se fait en fondu.
 */
export function Avatar({
  size = 32,
  spec,
  name,
  photo,
  empty,
  className = "",
}: {
  size?: number;
  spec?: AvatarSpec;
  name?: string;
  photo?: string;
  /** silhouette, même si un avatar est donné */
  empty?: boolean;
  className?: string;
}) {
  const me = useUser();
  const own = !spec;
  const a = spec ?? me.avatar;
  const n = name ?? me.name;
  const p = photo ?? me.photo;
  const blank = empty ?? (own && me.empty);
  const key = blank ? "empty" : a.style === "photo" ? `photo:${p.length}:${p.slice(-24)}` : `${avatarString(a)}:${a.style === "initial" ? initialOf(n) : ""}`;
  return (
    <span className={`avatar ${blank ? "avatar-blank" : ""} ${className}`} style={{ width: size, height: size }}>
      <AnimatePresence initial={false}>
        <motion.span key={key} className="avatar-face" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
          {blank ? (
            <svg className="avatar-svg" viewBox={`0 0 ${S} ${S}`} aria-hidden="true">
              {silhouette("currentColor", 0.55)}
            </svg>
          ) : (
            <AvatarArt spec={a} name={n} photo={p} />
          )}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

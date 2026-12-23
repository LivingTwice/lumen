// La ville : chaque mot connu y est une fenêtre allumée, chaque mot en apprentissage une
// fenêtre tamisée, et le phare s'allume quand l'objectif du jour est atteint.
// Dessin pur (canvas 2D), reproductible : une langue a toujours la même ville.
import type { LangCode } from "./types";

export interface Pane {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 au fond, 1 au bord de l'eau */
  depth: number;
  arch: boolean;
  /** teinte de la lampe */
  tone: number;
}

export interface Sky {
  dark: boolean;
  /** du zénith à l'horizon */
  sky: string[];
  /** disque du soleil ou de la lune : couleur, place (parts de la largeur et de la hauteur du ciel), rayon */
  disc: { color: string; x: number; y: number; r: number } | null;
  cloud: string;
  /** façades : claires au soleil, lointaines fondues dans l'horizon */
  walls: string[];
  haze: string;
  shade: string;
  roof: string;
  dim: string;
  lamp: string[];
  water: [string, string];
  hill: string;
  tree: string;
  ink: string;
  stars: boolean;
}

export type Hour = "dawn" | "day" | "dusk" | "evening" | "night";

export const SKIES: Record<Hour, Sky> = {
  dawn: {
    dark: false,
    sky: ["#f6dfe0", "#fbd3c4", "#ffc9a3", "#ffd9a8"],
    disc: { color: "#fff4d9", x: 0.47, y: 0.86, r: 0.1 },
    cloud: "rgba(255,255,255,.55)",
    walls: ["#f2b8a0", "#eccbb4", "#e79f86", "#f5dcc6", "#d98f7c", "#f0c49a"],
    haze: "#fbc6a8",
    shade: "rgba(112,42,58,.2)",
    roof: "#b8584a",
    dim: "rgba(110,48,60,.42)",
    lamp: ["#fffbe6", "#fff0b8", "#ffe28a"],
    water: ["#fbc7a6", "#d98f86"],
    hill: "#e0a093",
    tree: "#7b4a50",
    ink: "#3a1a1c",
    stars: false,
  },
  day: {
    dark: false,
    sky: ["#dfeae8", "#ecefe4", "#f9ecd2", "#ffe3b8"],
    disc: { color: "#fffaf0", x: 0.5, y: 0.5, r: 0.085 },
    cloud: "rgba(255,255,255,.75)",
    walls: ["#f3cfa6", "#f7e3c4", "#e8a883", "#fbf0dd", "#dd8f70", "#f0bd8a"],
    haze: "#f3dcbb",
    shade: "rgba(120,62,40,.18)",
    roof: "#c4664a",
    dim: "rgba(84,60,58,.4)",
    lamp: ["#fffdf0", "#fff3bd", "#ffe48f"],
    water: ["#d9dfd2", "#8fb0ad"],
    hill: "#c8cdb4",
    tree: "#5d7360",
    ink: "#23211f",
    stars: false,
  },
  dusk: {
    dark: false,
    sky: ["#f7c59b", "#fbab7a", "#f98d62", "#ffb36b"],
    disc: { color: "#ffe9b8", x: 0.46, y: 0.83, r: 0.13 },
    cloud: "rgba(255,226,190,.5)",
    walls: ["#c9634a", "#d9805a", "#b04f43", "#e39a6c", "#9f4440", "#cf7350"],
    haze: "#f39a6d",
    shade: "rgba(78,18,34,.3)",
    roof: "#8a3536",
    dim: "rgba(70,18,30,.5)",
    lamp: ["#fff6cf", "#ffe79a", "#ffd561"],
    water: ["#fb9d68", "#a8444a"],
    hill: "#d0705a",
    tree: "#5c2430",
    ink: "#34100f",
    stars: false,
  },
  evening: {
    dark: true,
    sky: ["#17121b", "#2e1d28", "#5c2f33", "#b85f3c"],
    disc: null,
    cloud: "rgba(255,160,110,.1)",
    walls: ["#3d2530", "#472b32", "#33202b", "#52323a", "#2b1c27", "#3f2830"],
    haze: "#6b3636",
    shade: "rgba(10,4,12,.38)",
    roof: "#22161f",
    dim: "rgba(12,6,14,.55)",
    lamp: ["#ffe9ae", "#ffd071", "#ffb648"],
    water: ["#8d4a38", "#1c141d"],
    hill: "#4a2a32",
    tree: "#170f17",
    ink: "#fbeee0",
    stars: true,
  },
  night: {
    dark: true,
    sky: ["#0e0d12", "#17141b", "#272029", "#46313a"],
    disc: { color: "#f4e7cf", x: 0.55, y: 0.3, r: 0.05 },
    cloud: "rgba(255,220,200,.05)",
    walls: ["#2a222b", "#322831", "#241d26", "#3a2e37", "#1f1922", "#2d242e"],
    haze: "#3b2d36",
    shade: "rgba(4,2,8,.4)",
    roof: "#17121a",
    dim: "rgba(6,4,10,.6)",
    lamp: ["#ffe9ae", "#ffd071", "#ffb648"],
    water: ["#3a2a33", "#0f0d13"],
    hill: "#2b222b",
    tree: "#100c12",
    ink: "#f6ecdf",
    stars: true,
  },
};

/** L'heure de la ville : celle de l'apprenant, dans les limites du thème (clair ou sombre). */
export function hourOf(dark: boolean, h = new Date().getHours()): Hour {
  if (dark) return h >= 16 && h < 22 ? "evening" : "night";
  if (h >= 5 && h < 10) return "dawn";
  return h >= 10 && h < 16 ? "day" : "dusk";
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const seedOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export function mix(a: string, b: string, k: number) {
  const x = hex(a);
  const y = hex(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
}

type Ctx = CanvasRenderingContext2D;

/** Ce qui donne son caractère à la ville d'une langue : son monument, ses toits, ses murs. */
type Landmark = "campanile" | "spire" | "clock" | "onion" | "pagoda" | "mill" | "minaret" | "dome" | "temple" | "iron";
interface Style {
  mark: Landmark;
  roofs: House["roof"][];
  /** murs tirés vers cette couleur */
  wash?: [string, number];
}
const SOUTH: House["roof"][] = ["flat", "flat", "gable", "hip", "hip"];
const NORTH: House["roof"][] = ["gable", "steep", "steep", "hip"];
const EAST: House["roof"][] = ["eaves", "eaves", "eaves", "gable"];
const DRY: House["roof"][] = ["flat", "flat", "flat", "dome"];
const STYLES: Partial<Record<LangCode, Style>> = {
  it: { mark: "campanile", roofs: SOUTH },
  es: { mark: "campanile", roofs: SOUTH, wash: ["#fff1dc", 0.22] },
  pt: { mark: "campanile", roofs: SOUTH, wash: ["#ffe0cf", 0.2] },
  hr: { mark: "campanile", roofs: ["hip", "hip", "gable"] },
  sl: { mark: "onion", roofs: ["hip", "gable"] },
  fr: { mark: "iron", roofs: ["hip", "hip", "steep", "flat"], wash: ["#ead9c4", 0.24] },
  en: { mark: "clock", roofs: ["gable", "steep", "flat"] },
  nl: { mark: "mill", roofs: ["steep", "steep", "gable"] },
  ru: { mark: "onion", roofs: ["hip", "gable", "flat"] },
  uk: { mark: "onion", roofs: ["hip", "gable"] },
  bg: { mark: "onion", roofs: ["hip", "gable"] },
  el: { mark: "dome", roofs: DRY, wash: ["#fff8f0", 0.52] },
  ar: { mark: "minaret", roofs: DRY, wash: ["#f0c48e", 0.34] },
  tr: { mark: "minaret", roofs: ["hip", "flat", "dome", "gable"] },
  hi: { mark: "temple", roofs: DRY, wash: ["#ef9a78", 0.3] },
  id: { mark: "pagoda", roofs: ["steep", "eaves", "gable"] },
  ja: { mark: "pagoda", roofs: EAST },
  zh: { mark: "pagoda", roofs: EAST, wash: ["#a83c34", 0.2] },
  ko: { mark: "pagoda", roofs: EAST },
  vi: { mark: "pagoda", roofs: ["eaves", "flat", "gable"] },
};
const STYLE_NORTH: Style = { mark: "spire", roofs: NORTH };

export interface TownPlan {
  w: number;
  h: number;
  /** ligne de l'eau */
  shore: number;
  panes: Pane[];
  /** lampes du quai (toujours allumées) */
  lamps: { x: number; y: number }[];
  beacon: { x: number; y: number; r: number };
  /** dessine la ville sans ses lumières */
  paint(c: Ctx, s: Sky): void;
}

interface House {
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  tint: number;
  roof: "flat" | "gable" | "hip" | "dome" | "steep" | "eaves";
  chimney: number;
  balcony: boolean;
}

/** Compose la ville pour une largeur, une hauteur et une langue. */
export function planTown(w: number, h: number, lang: LangCode): TownPlan {
  const r = rng(seedOf(lang) + 11);
  const style = STYLES[lang] ?? STYLE_NORTH;
  const water = Math.max(54, Math.round(h * 0.2));
  const shore = h - water;
  // l'échelle suit la hauteur : une ville de téléphone garde des fenêtres visibles
  const u = Math.max(0.62, Math.min(1.25, shore / 330));
  // la colline : mer ouverte à gauche (le titre s'y pose), la ville monte à droite
  const left = w < 720 ? w * 0.02 : w * 0.34;
  const right = w * (w < 720 ? 0.84 : 0.925);
  const peakAt = 0.58 + r() * 0.14;
  const peak = shore * (w < 720 ? 0.4 : 0.56);
  const wob = [r() * 6, r() * 6, r() * 6];
  const hill = (x: number) => {
    const k = (x - left) / (right - left);
    if (k <= 0 || k >= 1) return 0;
    const side = k < peakAt ? k / peakAt : (1 - k) / (1 - peakAt);
    const s = side * side * (3 - 2 * side);
    return peak * s * (0.93 + 0.05 * Math.sin(k * 17 + wob[0]) + 0.04 * Math.sin(k * 41 + wob[1]));
  };

  const houses: House[] = [];
  const panes: Pane[] = [];
  const trees: { x: number; y: number; h: number; depth: number; round: boolean }[] = [];
  const rows = 10;
  for (let i = 0; i < rows; i++) {
    const depth = i / (rows - 1);
    const size = u * (0.5 + 0.4 * depth);
    let x = left - 10 + r() * 24;
    while (x < right) {
      const bw = Math.round((20 + r() * 26) * size);
      const top = hill(x + bw / 2);
      const base = shore - top * (1 - depth) * 0.92;
      if (top < 7 * u && depth < 0.95) {
        x += bw;
        continue;
      }
      // au bord de l'eau, des maisons plus hautes ; aux extrémités, elles s'espacent
      const edge = Math.min(1, Math.min(x - left + 30, right - x + 20) / (90 * u));
      const bh = Math.round((24 + r() * 34 + (depth > 0.9 ? 12 : 0)) * size * (0.55 + 0.45 * edge));
      const p = r();
      houses.push({
        x: Math.round(x),
        y: Math.round(base - bh),
        w: bw,
        h: Math.round(bh + (shore - base) + 2),
        depth,
        tint: Math.floor(r() * 6),
        roof: style.roofs[Math.floor(p * style.roofs.length)],
        chimney: r() < 0.35 ? 0.2 + r() * 0.6 : 0,
        balcony: r() < 0.3,
      });
      // fenêtres : une grille par façade, jamais plus bas que la rangée suivante
      const cw = 7 * size;
      const ch = 10.4 * size;
      const cols = Math.max(1, Math.floor((bw - 3 * size) / cw));
      const lines = Math.max(1, Math.floor((bh - 3 * size) / ch));
      const pw = Math.max(1.5, 3.3 * size);
      const ph = Math.max(2, 5.4 * size);
      const ox = x + (bw - cols * cw) / 2 + (cw - pw) / 2;
      const arch = r() < 0.28;
      for (let a = 0; a < lines; a++)
        for (let b = 0; b < cols; b++) {
          if (r() < 0.06) continue;
          panes.push({ x: ox + b * cw, y: base - bh + 4.4 * size + a * ch, w: pw, h: ph, depth, arch, tone: r() });
        }
      if (r() < 0.2) trees.push({ x: x + bw + 1, y: base + 2, h: (16 + r() * 22) * size, depth, round: r() < 0.35 });
      x += bw + (r() < 0.16 ? 5 * size : 0) + (edge < 1 ? r() * 16 * (1 - edge) : 0);
    }
  }

  // le monument, au sommet
  const cx = left + (right - left) * peakAt;
  const base = shore - hill(cx) * 0.96;
  // le phare, au bout de la jetée
  const lx = w * (w < 720 ? 0.9 : 0.957);
  const lh = 92 * u;
  const beacon = { x: lx, y: shore - lh - 3 * u, r: 4.6 * u };

  // rien d'allumé derrière une maison plus proche : on garde les fenêtres qu'on voit
  const front = houses.filter((q) => q.depth > 0);
  const seen = panes.filter(
    (p) => !front.some((q) => q.depth > p.depth && p.x + p.w > q.x - 1 && p.x < q.x + q.w + 1 && p.y + p.h > q.y - (q.roof === "flat" ? 2 : 9 * u)),
  );
  // le lointain : des hameaux de l'autre côté de la baie
  const far = Math.round(w * 0.42);
  for (let i = 0; i < far; i++) {
    const x = Math.pow(r(), 0.8) * (left + 30 * u);
    const band = 9 * u + 15 * u * (0.5 + 0.5 * Math.sin((x / w) * 9 + wob[2]));
    seen.push({ x, y: shore - 2 - r() * band * (0.4 + 0.6 * r()), w: 1.5, h: 1.5, depth: -0.4, arch: false, tone: r() });
  }
  // l'ordre d'allumage : le quai d'abord, puis la colline, puis l'autre rive
  const rank = new Map(seen.map((p) => [p, r() * 0.9 - p.depth * 0.75 + (p.depth < 0 ? 1.4 : 0)]));
  seen.sort((a, b) => rank.get(a)! - rank.get(b)!);

  const lamps: { x: number; y: number }[] = [];
  for (let x = left + 16 * u; x < right; x += (54 + r() * 16) * u) lamps.push({ x, y: shore - 9 * u });
  const boats = Array.from({ length: Math.max(3, Math.round(w / 190)) }, () => ({ x: left * 0.55 + r() * (right - left * 0.55), s: (0.7 + r() * 0.7) * u, mast: r() < 0.6 }));
  const stars = Array.from({ length: Math.round(w / 9) }, () => ({ x: r() * w, y: Math.pow(r(), 1.4) * shore * 0.8, a: 0.15 + r() * 0.6, s: r() < 0.1 ? 1.6 : 1 }));
  // jamais derrière le nombre de mots, en haut à gauche
  const clouds = Array.from({ length: 7 }, () => ({ x: r() * w, y: shore * (0.16 + r() * 0.62), w: w * (0.07 + r() * 0.2), t: 2 + r() * 5 })).map((q) =>
    q.x - q.w / 2 < w * 0.4 && q.y < shore * 0.7 ? { ...q, x: q.x * 0.9, y: shore * (0.72 + (q.y / shore) * 0.12), w: q.w * 0.6 } : q,
  );
  const ridge = (x: number, k: number) => (10 + 17 * (0.5 + 0.5 * Math.sin((x / w) * 9 + wob[2] + k)) + 7 * Math.sin((x / w) * 23 + wob[0] + k)) * u * (1 + k * 0.7);

  const paint = (c: Ctx, s: Sky) => {
    const g = c.createLinearGradient(0, 0, 0, shore);
    s.sky.forEach((col, i) => g.addColorStop([0, 0.42, 0.76, 1][i], col));
    c.fillStyle = g;
    c.fillRect(0, 0, w, shore);
    if (s.stars)
      for (const q of stars) {
        c.fillStyle = `rgba(255,238,214,${q.a * (1 - q.y / (shore * 0.9))})`;
        c.fillRect(q.x, q.y, q.s, q.s);
      }
    if (s.disc) {
      const R = s.disc.r * shore * 1.1;
      c.fillStyle = s.disc.color;
      c.beginPath();
      c.arc(w * s.disc.x, shore * s.disc.y, R, 0, 7);
      c.fill();
    }
    // nuages : de longs traits plats
    c.fillStyle = s.cloud;
    for (const q of clouds) {
      c.beginPath();
      c.roundRect(q.x - q.w / 2, q.y, q.w, q.t, q.t / 2);
      c.roundRect(q.x - q.w / 5, q.y - q.t * 1.5, q.w * 0.5, q.t * 0.9, q.t / 2);
      c.fill();
    }
    // l'autre rive
    for (const k of [1, 0]) {
      c.fillStyle = mix(s.hill, s.haze, k ? 0.72 : 0.42);
      c.beginPath();
      c.moveTo(0, shore);
      for (let x = 0; x <= w + 6; x += 6) c.lineTo(x, shore - ridge(x, k * 2.1));
      c.lineTo(w, shore);
      c.fill();
    }
    // la colline sous les maisons
    c.fillStyle = mix(s.hill, s.tree, 0.34);
    c.beginPath();
    c.moveTo(left - 8, shore);
    for (let x = left - 8; x <= right + 8; x += 4) c.lineTo(x, shore - hill(x) * 0.95);
    c.lineTo(right + 8, shore);
    c.fill();

    const washed = (col: string) => (style.wash ? mix(col, s.dark ? mix(style.wash[0], s.walls[4], 0.72) : mix(style.wash[0], s.haze, 0.25), style.wash[1]) : col);
    const fade = (col: string, d: number) => mix(col, s.haze, (1 - d) * 0.46);
    const cypress = (q: (typeof trees)[number]) => {
      c.fillStyle = fade(s.tree, q.depth);
      c.beginPath();
      if (q.round) {
        c.ellipse(q.x, q.y - q.h * 0.82, q.h * 0.42, q.h * 0.24, 0, 0, 7);
        c.rect(q.x - 0.8, q.y - q.h * 0.7, 1.6, q.h * 0.72);
      } else {
        c.moveTo(q.x, q.y - q.h);
        c.quadraticCurveTo(q.x + q.h * 0.19, q.y - q.h * 0.42, q.x + q.h * 0.09, q.y);
        c.lineTo(q.x - q.h * 0.09, q.y);
        c.quadraticCurveTo(q.x - q.h * 0.19, q.y - q.h * 0.42, q.x, q.y - q.h);
      }
      c.fill();
    };
    const M = u * 1.3;
    const wallM = fade(washed(s.walls[3]), 0.42);
    const roofM = fade(s.roof, 0.42);
    const poly = (col: string, ...pts: number[]) => {
      c.fillStyle = col;
      c.beginPath();
      for (let i = 0; i < pts.length; i += 2) c.lineTo(cx + pts[i] * M, base + pts[i + 1] * M);
      c.fill();
    };
    const box = (col: string, x: number, y: number, bw: number, bh: number) => {
      c.fillStyle = col;
      c.fillRect(cx + x * M, base + y * M, bw * M, bh * M);
    };
    const round = (col: string, x: number, y: number, rx: number, ry: number) => {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(cx + x * M, base + y * M, rx * M, ry * M, 0, 0, 7);
      c.fill();
    };
    /** bulbe d'église orthodoxe */
    const bulb = (x: number, y: number, k: number) => {
      c.fillStyle = s.dark ? "#a8773f" : "#f0b14a";
      c.beginPath();
      const X = cx + x * M;
      const Y = base + y * M;
      const q = k * M;
      c.moveTo(X - 0.6 * q, Y);
      c.bezierCurveTo(X - 2 * q, Y - 0.7 * q, X - 0.9 * q, Y - 1.7 * q, X, Y - 2.5 * q);
      c.bezierCurveTo(X + 0.9 * q, Y - 1.7 * q, X + 2 * q, Y - 0.7 * q, X + 0.6 * q, Y);
      c.fill();
      c.fillRect(X - 0.4, Y - 3.5 * q, 0.9, 0.9 * q);
    };
    // le monument de la langue, au sommet : y = 0 au niveau de la crête, vers le haut en négatif
    const monument = () => {
      const m = style.mark;
      if (m === "campanile") {
        box(wallM, -8, -52, 16, 90);
        box(s.shade, 2.6, -52, 5.4, 90);
        poly(roofM, -9.5, -52, 0, -72, 9.5, -52);
        box(roofM, -9.5, -33, 19, 1.8);
        box(s.dim, -3, -47, 6, 11);
      } else if (m === "spire") {
        box(wallM, -9, -34, 18, 70);
        box(s.shade, 3, -34, 6, 70);
        poly(roofM, -10.5, -34, 0, -92, 10.5, -34);
        poly(roofM, -11, -34, -8, -47, -5, -34);
        poly(roofM, 5, -34, 8, -47, 11, -34);
        box(s.dim, -2.4, -27, 4.8, 12);
        box(wallM, 9, -12, 34, 40);
        poly(roofM, 7, -12, 14, -29, 36, -29, 45, -12);
      } else if (m === "clock") {
        box(wallM, -8, -66, 16, 100);
        box(s.shade, 2.6, -66, 5.4, 100);
        box(roofM, -9.6, -67, 19.2, 2);
        poly(roofM, -8.4, -67, -4, -80, 0, -96, 4, -80, 8.4, -67);
        round(s.lamp[0], 0, -56, 5.4, 5.4);
        poly(s.tree, -0.5, -56, 0.5, -56, 0.5, -60, -0.5, -60);
        poly(s.tree, 0, -56.5, 3, -55.5, 3, -54.6, 0, -55.5);
      } else if (m === "onion") {
        box(wallM, -16, -22, 32, 58);
        box(s.shade, 7, -22, 9, 58);
        for (const [x, y, k] of [[-12, -30, 5], [12, -30, 5]]) {
          box(wallM, x - 3, y, 6, 12);
          bulb(x, y, k);
        }
        box(wallM, -5.4, -44, 10.8, 24);
        bulb(0, -44, 9.4);
      } else if (m === "pagoda") {
        for (let i = 0; i < 5; i++) {
          const y = -i * 14.5;
          const k = 1 - i * 0.13;
          box(wallM, -9 * k, y - 11, 18 * k, 12);
          box(s.lamp[1], -5 * k, y - 8, 2.2, 5);
          box(s.lamp[1], 2.8 * k, y - 8, 2.2, 5);
          poly(roofM, -18 * k, y - 12.5, -10 * k, y - 13.5, -6 * k, y - 18, 6 * k, y - 18, 10 * k, y - 13.5, 18 * k, y - 12.5, 11 * k, y - 10.4, -11 * k, y - 10.4);
        }
        box(roofM, -0.7, -91, 1.4, 16);
      } else if (m === "mill") {
        poly(wallM, -10, 20, -6, -34, 6, -34, 10, 20);
        poly(s.shade, 3, 20, 2.4, -34, 6, -34, 10, 20);
        poly(roofM, -7.4, -34, -4, -44, 4, -44, 7.4, -34);
        c.strokeStyle = s.dark ? "#8a7470" : s.tree;
        c.lineWidth = 1.4 * M;
        for (let i = 0; i < 4; i++) {
          const a = 0.42 + (i * Math.PI) / 2;
          c.beginPath();
          c.moveTo(cx, base - 37 * M);
          c.lineTo(cx + Math.cos(a) * 34 * M, base - (37 + Math.sin(a) * 34) * M);
          c.stroke();
          c.save();
          c.translate(cx, base - 37 * M);
          c.rotate(-a);
          c.fillStyle = s.dark ? "rgba(255,226,200,.2)" : "rgba(255,250,240,.72)";
          c.fillRect(9 * M, 0, 25 * M, 6 * M);
          c.restore();
        }
      } else if (m === "minaret") {
        box(wallM, -17, -12, 34, 48);
        round(roofM, 0, -12, 15, 17);
        box(roofM, -0.6, -36, 1.2, 9);
        for (const x of [-25, 25]) {
          box(wallM, x - 2.4, -52, 4.8, 90);
          box(roofM, x - 3.8, -40, 7.6, 1.8);
          poly(roofM, x - 3, -52, x, -68, x + 3, -52);
        }
      } else if (m === "dome") {
        const blue = s.dark ? "#4d6a83" : "#3f86b8";
        box(wallM, -17, -14, 34, 50);
        box(s.shade, 8, -14, 9, 50);
        round(blue, 0, -14, 14, 15);
        box(wallM, -0.8, -37, 1.6, 9);
        box(wallM, 21, -34, 12, 70);
        round(s.dim, 27, -27, 3, 4.4);
        round(blue, 27, -34, 6, 6);
      } else if (m === "temple") {
        for (let i = 0; i < 6; i++) box(i % 2 ? wallM : fade(washed(s.walls[1]), 0.42), -17 + i * 2.4, -8 - i * 9.5, 34 - i * 4.8, i ? 10 : 44);
        round(roofM, 0, -66, 4.4, 5);
        box(roofM, -0.6, -77, 1.2, 9);
        box(s.dim, -3, 0, 6, 12);
      } else {
        // tour de fer
        const iron = fade(s.dark ? "#5a464c" : mix(s.roof, s.tree, 0.45), 0.5);
        poly(iron, -21, 26, -8, -26, -3, -84, 3, -84, 8, -26, 21, 26, 13, 26, 5, -4, -5, -4, -13, 26);
        poly(s.sky[2], -4.6, -14, -1.6, -46, 1.6, -46, 4.6, -14);
        box(iron, -10.5, -28, 21, 3);
        box(iron, -15.4, -5, 30.8, 3.4);
        box(iron, -0.6, -98, 1.2, 16);
      }
    };

    let last = -1;
    for (const q of houses) {
      if (q.depth !== last) {
        for (const t2 of trees) if (t2.depth === last) cypress(t2);
        if (last < 0.12 && q.depth >= 0.12) monument();
        last = q.depth;
      }
      const wall = fade(washed(s.walls[q.tint]), q.depth);
      const roof = fade(s.roof, q.depth);
      const k = u * (0.5 + 0.4 * q.depth);
      if (q.chimney) {
        c.fillStyle = wall;
        c.fillRect(q.x + q.w * q.chimney, q.y - 8 * k, 3.4 * k, 9 * k);
      }
      c.fillStyle = wall;
      c.fillRect(q.x, q.y, q.w, q.h);
      // la face à l'ombre donne le volume
      c.fillStyle = s.shade;
      c.fillRect(q.x + q.w * 0.76, q.y, q.w * 0.24, q.h);
      c.fillStyle = roof;
      c.beginPath();
      if (q.roof === "flat") c.rect(q.x - 0.8 * k, q.y - 1.6 * k, q.w + 1.6 * k, 2.6 * k);
      else if (q.roof === "gable") {
        c.moveTo(q.x - 1.6 * k, q.y + 0.6);
        c.lineTo(q.x + q.w * 0.5, q.y - Math.min(9 * k, q.w * 0.3));
        c.lineTo(q.x + q.w + 1.6 * k, q.y + 0.6);
      } else if (q.roof === "hip") {
        c.moveTo(q.x - 1.8 * k, q.y + 0.6);
        c.lineTo(q.x + 4.5 * k, q.y - 6.5 * k);
        c.lineTo(q.x + q.w - 4.5 * k, q.y - 6.5 * k);
        c.lineTo(q.x + q.w + 1.8 * k, q.y + 0.6);
      } else if (q.roof === "steep") {
        c.moveTo(q.x - 1.2 * k, q.y + 0.6);
        c.lineTo(q.x + q.w * 0.5, q.y - Math.min(17 * k, q.w * 0.62));
        c.lineTo(q.x + q.w + 1.2 * k, q.y + 0.6);
      } else if (q.roof === "eaves") {
        // toit aux bords relevés
        c.moveTo(q.x - 5 * k, q.y - 1.6 * k);
        c.quadraticCurveTo(q.x + 2 * k, q.y - 2 * k, q.x + q.w * 0.24, q.y - 7.5 * k);
        c.lineTo(q.x + q.w * 0.76, q.y - 7.5 * k);
        c.quadraticCurveTo(q.x + q.w - 2 * k, q.y - 2 * k, q.x + q.w + 5 * k, q.y - 1.6 * k);
        c.lineTo(q.x + q.w + 0.5 * k, q.y + 1.2 * k);
        c.lineTo(q.x - 0.5 * k, q.y + 1.2 * k);
      } else c.ellipse(q.x + q.w / 2, q.y + 0.6, q.w * 0.42, q.w * 0.4, 0, Math.PI, 0);
      c.fill();
      if (q.balcony) {
        c.fillStyle = s.shade;
        c.fillRect(q.x + q.w * 0.14, q.y + 13.5 * k, q.w * 0.5, 1.2 * k);
      }
    }
    // fenêtres éteintes
    c.fillStyle = s.dim;
    for (const p of seen) if (p.depth >= 0) pane(c, p);
    // le quai
    c.fillStyle = mix(s.walls[4], s.tree, 0.5);
    c.fillRect(left - 26 * u, shore - 3.4 * u, w - left + 26 * u, 4 * u);
    // réverbères
    c.fillStyle = s.tree;
    for (const l of lamps) c.fillRect(l.x - 0.5, l.y, 1, 9 * u);
    // le phare
    const L = beacon;
    c.fillStyle = mix(s.hill, s.tree, 0.6);
    c.beginPath();
    c.ellipse(L.x, shore, 32 * u, 9 * u, 0, Math.PI, 0);
    c.fill();
    const bw = 8.5 * u;
    const body = (y0: number, y1: number, col: string) => {
      const at = (y: number) => bw * (0.62 + 0.38 * ((y - L.y) / lh));
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(L.x - at(y0), y0);
      c.lineTo(L.x + at(y0), y0);
      c.lineTo(L.x + at(y1), y1);
      c.lineTo(L.x - at(y1), y1);
      c.fill();
    };
    const y0 = L.y + 8 * u;
    body(y0, shore - 4 * u, s.dark ? "#6b5458" : "#fff3e4");
    body(y0 + lh * 0.2, y0 + lh * 0.38, s.dark ? "#7c3a34" : "#d2553f");
    body(y0 + lh * 0.58, y0 + lh * 0.76, s.dark ? "#7c3a34" : "#d2553f");
    c.fillStyle = s.shade;
    c.beginPath();
    c.moveTo(L.x + bw * 0.2, y0);
    c.lineTo(L.x + bw * 0.64, y0);
    c.lineTo(L.x + bw, shore - 4 * u);
    c.lineTo(L.x + bw * 0.34, shore - 4 * u);
    c.fill();
    c.fillStyle = s.tree;
    c.fillRect(L.x - bw * 0.86, y0 - 1.6 * u, bw * 1.72, 2.4 * u);
    c.fillStyle = s.dim;
    c.fillRect(L.x - bw * 0.42, L.y - 5 * u, bw * 0.84, 12 * u);
    c.fillStyle = s.roof;
    c.beginPath();
    c.moveTo(L.x - bw * 0.7, L.y - 4.6 * u);
    c.lineTo(L.x, L.y - 13 * u);
    c.lineTo(L.x + bw * 0.7, L.y - 4.6 * u);
    c.fill();
    // les barques
    for (const b of boats) {
      c.fillStyle = s.tree;
      c.beginPath();
      c.moveTo(b.x - 10 * b.s, shore - 1.6 * b.s);
      c.quadraticCurveTo(b.x, shore + 5 * b.s, b.x + 11 * b.s, shore - 2.6 * b.s);
      c.fill();
      if (b.mast) c.fillRect(b.x, shore - 19 * b.s, 0.9, 18 * b.s);
    }
  };

  return { w, h, shore, panes: seen, lamps, beacon, paint };
}

/** Une fenêtre, éteinte ou allumée (la couleur est déjà choisie). */
export function pane(c: Ctx, p: Pane) {
  if (p.arch && p.w > 2.4) {
    c.beginPath();
    c.roundRect(p.x, p.y, p.w, p.h, [p.w / 2, p.w / 2, 0, 0]);
    c.fill();
  } else c.fillRect(p.x, p.y, p.w, p.h);
}

/** Allume une fenêtre : la lampe et, la nuit, sa lueur sur la façade. */
export function light(c: Ctx, p: Pane, s: Sky, soft = false) {
  const col = s.lamp[Math.min(2, Math.floor(p.tone * 3))];
  c.globalAlpha = soft ? 0.42 : p.depth < 0 ? 0.55 + p.tone * 0.4 : 1;
  if (s.dark && !soft && p.depth >= 0.25) {
    const R = p.h * 2.1;
    const g = c.createRadialGradient(p.x + p.w / 2, p.y + p.h / 2, 0, p.x + p.w / 2, p.y + p.h / 2, R);
    g.addColorStop(0, "rgba(255,190,100,.26)");
    g.addColorStop(1, "rgba(255,170,80,0)");
    c.fillStyle = g;
    c.fillRect(p.x - R, p.y - R, R * 2 + p.w, R * 2 + p.h);
  }
  c.fillStyle = col;
  pane(c, p);
  c.globalAlpha = 1;
}

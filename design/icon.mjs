// Icône de Lumen : une fenêtre allumée dont les deux carreaux du bas sont les pages d'un livre
// ouvert, dans la ville au bord de l'eau (voir « Identité visuelle » dans CLAUDE.md).
// Écrit à côté de ce fichier :
//   icon.svg             Mac : la scène dans la forme d'Apple (carré à coins continus, 824 dans 1024)
//   icon-small.svg       Mac, 16 et 32 px : la fenêtre seule, plus grande
//   icon-windows.svg, icon-windows-small.svg   Windows : la même chose, qui remplit mieux la case
//   icon-ios.svg, icon-ios-small.svg   iPhone et iPad : à bord perdu, iOS arrondit lui-même (réglages et notifications : la petite)
// Rendu en PNG et installation dans l'app : `node scripts/design.mjs`.
import { writeFileSync } from "node:fs";

const f = (n) => Math.round(n * 100) / 100;
const n = (v) => Math.round(v * 10) / 10;

/** Forme d'Apple : carré à coins continus (lissage 60 %). */
function squircle(x, y, w, h, r, s = 0.6) {
  const rad = (d) => (d * Math.PI) / 180;
  const p = (1 + s) * r;
  const arc = 90 * (1 - s);
  const arcLen = Math.sin(rad(arc / 2)) * r * Math.SQRT2;
  const alpha = (90 - arc) / 2;
  const p34 = r * Math.tan(rad(alpha / 2));
  const beta = 45 * s;
  const c = p34 * Math.cos(rad(beta));
  const d = c * Math.tan(rad(beta));
  const b = (p - arcLen - c - d) / 3;
  const a = 2 * b;
  const A = f(a), B = f(a + b), C = f(a + b + c), D = f(d), L = f(arcLen), R = f(r), c_ = f(c), bc = f(b + c);
  return [
    `M${f(x + w - p)} ${y}`, `c${A} 0 ${B} 0 ${C} ${D}`, `a${R} ${R} 0 0 1 ${L} ${L}`, `c${D} ${c_} ${D} ${bc} ${D} ${C}`,
    `L${x + w} ${f(y + h - p)}`, `c0 ${A} 0 ${B} ${-D} ${C}`, `a${R} ${R} 0 0 1 ${-L} ${L}`, `c${-c_} ${D} ${-bc} ${D} ${-C} ${D}`,
    `L${f(x + p)} ${y + h}`, `c${-A} 0 ${-B} 0 ${-C} ${-D}`, `a${R} ${R} 0 0 1 ${-L} ${-L}`, `c${-D} ${-c_} ${-D} ${-bc} ${-D} ${-C}`,
    `L${x} ${f(y + p)}`, `c0 ${-A} 0 ${-B} ${D} ${-C}`, `a${R} ${R} 0 0 1 ${L} ${-L}`, `c${c_} ${-D} ${bc} ${-D} ${C} ${-D}`, "Z",
  ].join(" ");
}

const gradient = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;

/** La fenêtre-livre : deux quarts de disque au-dessus, deux pages en dessous (`dip` : leur creux au milieu). */
export function windowBook({ cx = 512, top, w, page, gap, dip, stack = 0 }) {
  const a = gap / 2;
  const W = w / 2;
  const m = top + W;
  const y0 = m + a;
  const y1 = y0 + page;
  const side = (s) => {
    const X = (d) => n(cx + s * d);
    const edge = (y) => [[a, y + dip], [a + W * 0.2, y + dip * 0.12], [W * 0.62, y - dip * 0.2], [W, y + dip * 0.16]].map(([d, yy]) => `${X(d)} ${n(yy)}`);
    const t = edge(y0 + dip * 0.2);
    const b = edge(y1).reverse();
    const s2 = edge(y1 + stack);
    return {
      pane: `M${X(W)} ${n(m - a)}A${W} ${W} 0 0 ${s < 0 ? 1 : 0} ${X(a)} ${n(top + (a * a) / w)}V${n(m - a)}Z`,
      page: `M${t[0]}C${t[1]} ${t[2]} ${t[3]}L${b[0]}C${b[1]} ${b[2]} ${b[3]}Z`,
      // la tranche des pages, dessous
      stack: `M${b[0]}C${b[1]} ${b[2]} ${b[3]}L${s2[0]}C${s2[1]} ${s2[2]} ${s2[3]}Z`,
    };
  };
  return { left: side(-1), right: side(1), l: cx - W, r: cx + W, m, w };
}

const LAMP =
  gradient("a1", [[0, "#ffdc72"], [1, "#ffc535"]], 1, 0, 0, 1) +
  gradient("a2", [[0, "#ffc93f"], [1, "#ffab12"]], 0, 0, 1, 1) +
  gradient("p1", [[0, "#ffe9ae"], [0.35, "#fff6dc"], [1, "#fff1c8"]], 1, 0, 0, 0.2) +
  gradient("p2", [[0, "#ffd578"], [0.4, "#ffe7a8"], [1, "#ffdc8c"]], 0, 0, 1, 0.2);

const lamp = (g, stack) =>
  `<path d="${g.left.pane}" fill="url(#a1)"/><path d="${g.right.pane}" fill="url(#a2)"/>` +
  (stack ? `<path d="${g.left.stack}" fill="#e79a35"/><path d="${g.right.stack}" fill="#c9742a"/>` : "") +
  `<path d="${g.left.page}" fill="url(#p1)"/><path d="${g.right.page}" fill="url(#p2)"/>`;

/** Tirage reproductible : la même icône à chaque rendu. */
function dice(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Les maisons d'un côté : [largeur, hauteur, mur, toit, forme], du bord vers la fenêtre. */
function houses(base, side, list, r) {
  let out = "";
  let x = side < 0 ? 0 : 1024;
  for (const [w, h, wall, roof, shape] of list) {
    const x0 = side < 0 ? x : x - w;
    const y = base - h;
    const far = side < 0 ? x0 + w + 7 : x0 - 7;
    out += `<rect x="${x0}" y="${y}" width="${w + 1}" height="${h}" fill="${wall}"/>`;
    if (shape === "gable") out += `<path d="M${x0 - 7} ${y + 1}L${x0 + w / 2} ${y - 40}L${x0 + w + 7} ${y + 1}Z" fill="${roof}"/>`;
    else if (shape === "lean") out += `<path d="M${x0 - 7} ${y + 1}H${x0 + w + 7}L${far} ${y - 34}Z" fill="${roof}"/>`;
    else out += `<rect x="${x0 - 5}" y="${y - 10}" width="${w + 10}" height="14" fill="${roof}"/>`;
    // la plus haute passe derrière la grande fenêtre : pas de lumière coupée en deux
    if (shape !== "flat")
      for (let k = 0; k < Math.floor((h - 34) / 58); k++)
        for (let i = 0; i < 2; i++) {
          const wx = x0 + (w * (i + 1)) / 3 - 9.5;
          const wy = y + 30 + k * 58;
          const on = r() > 0.36;
          out += `<path d="M${n(wx)} ${n(wy + 31)}V${n(wy + 9.5)}a9.5 9.5 0 0 1 19 0V${n(wy + 31)}Z" ${on ? `fill="${r() > 0.5 ? "#ffd05a" : "#ffb63a"}"` : 'fill="#160b17" opacity=".55"'}/>`;
        }
    x += side < 0 ? w : -w;
  }
  return out;
}

/** La scène entière, sur un carré de 1024. */
function scene() {
  const r = dice(11);
  const g = windowBook({ top: 138, w: 484, page: 316, gap: 26, dip: 66, stack: 21 });
  const base = 812;
  const frame = 52;
  const x = g.l - frame;
  const w = g.w + frame * 2;
  const arch = (d) => `M${x + d} ${base}V${g.m}a${w / 2 - d} ${w / 2 - d} 0 0 1 ${w - 2 * d} 0V${base}Z`;
  const town =
    houses(base, -1, [[96, 190, "#4a2333", "#2b1424", "gable"], [92, 268, "#3a1b2c", "#241020", "slab"], [80, 340, "#442030", "#281222", "flat"]], r) +
    houses(base, 1, [[90, 172, "#3a1b2c", "#241020", "lean"], [98, 250, "#4a2333", "#2b1424", "gable"], [78, 322, "#36192a", "#221020", "flat"]], r);
  // le reflet de la fenêtre dans l'eau, comme dans la ville de l'accueil
  let water = "";
  for (let i = 0; i < 10; i++) {
    const k = 1 - i / 13;
    const rw = g.w * (0.62 + 0.38 * r()) * k;
    water += `<rect x="${n(512 - rw / 2 + (r() - 0.5) * 34)}" y="${base + 24 + i * 19}" width="${n(rw)}" height="${n(9 - i * 0.35)}" rx="4.5" fill="${i % 3 === 1 ? "#fff0bf" : "#ffc845"}" opacity="${n(9.5 * k) / 10}"/>`;
  }
  for (const [wx, ww, wy] of [[96, 34, 30], [148, 24, 52], [70, 26, 74], [905, 36, 28], [860, 24, 50], [946, 26, 72]])
    water += `<rect x="${wx}" y="${base + wy}" width="${ww}" height="7" rx="3.5" fill="#ffb63a" opacity=".5"/>`;
  return {
    defs:
      LAMP +
      gradient("sky", [[0, "#3a1d33"], [0.3, "#7a3340"], [0.56, "#d2603f"], [0.8, "#ffa75c"]]) +
      gradient("water", [[0, "#8d3d3d"], [0.5, "#4f2434"], [1, "#2a1426"]]) +
      gradient("rim", [[0, "#8a3d3f"], [0.5, "#5a2836"], [1, "#3a1b2c"]]),
    body:
      `<rect width="1024" height="1024" fill="url(#sky)"/><path d="M0 640Q120 588 250 640T520 640T800 622T1024 650V${base}H0Z" fill="#a84a3c"/>${town}` +
      `<path d="${arch(0)}" fill="url(#rim)"/><path d="${arch(15)}" fill="#1b0d1b"/>${lamp(g, true)}` +
      `<rect y="${base}" width="1024" height="${1024 - base}" fill="url(#water)"/><rect y="${base}" width="1024" height="10" fill="#160a17"/>${water}`,
  };
}

/** La fenêtre seule, pour 16 et 32 px. */
function sign() {
  return {
    defs: LAMP + gradient("sky", [[0, "#2c1630"], [0.5, "#66303c"], [1, "#d0643f"]]),
    body: `<rect width="1024" height="1024" fill="url(#sky)"/>${lamp(windowBook({ top: 104, w: 620, page: 404, gap: 52, dip: 92 }), false)}`,
  };
}

/** Pose un dessin carré dans la forme d'Apple, avec une marge. */
const shaped = ({ defs, body }, margin) => {
  const s = 1024 - 2 * margin;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs><clipPath id="sq"><path d="${squircle(margin, margin, s, s, (s * 185.4) / 824)}"/></clipPath>${defs}</defs><g clip-path="url(#sq)"><g transform="translate(${margin} ${margin}) scale(${f(s / 1024 * 1e4) / 1e4})">${body}</g></g></svg>\n`;
};
const plain = ({ defs, body }) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>${defs}</defs>${body}</svg>\n`;

const write = (name, svg) => writeFileSync(new URL(`./${name}.svg`, import.meta.url), svg);
write("icon", shaped(scene(), 100));
write("icon-small", shaped(sign(), 72));
write("icon-windows", shaped(scene(), 24));
write("icon-windows-small", shaped(sign(), 16));
write("icon-ios", plain(scene()));
write("icon-ios-small", plain(sign()));

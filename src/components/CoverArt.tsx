// Couvertures dessinées par Lumen : des affiches en aplats, tirées du même monde que la
// ville (fenêtres, phare, toits, lampes, mer). Une leçon a toujours la même.
import { useMemo, type ReactNode } from "react";

const W = 320;
const H = 180;

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** fond, forme, forme plus sombre, encre, lampe */
type Palette = [string, string, string, string, string];
const PALETTES: Palette[] = [
  ["#f98d62", "#cf4d33", "#7d2438", "#3a1026", "#ffe08a"],
  ["#a5d5c8", "#3e8f8c", "#1d5560", "#0f2b3a", "#ffe08a"],
  ["#2c2433", "#4a3646", "#73474b", "#151018", "#ffc93d"],
  ["#f4bd3c", "#dc8429", "#8d3c1e", "#33150f", "#fff3c4"],
  ["#f7bfb4", "#e27a6e", "#98364a", "#3d122c", "#ffe9b8"],
  ["#cdd195", "#80924f", "#3f5a3a", "#17291f", "#ffe08a"],
  ["#dd5f41", "#a8352e", "#5d1a2a", "#270b18", "#ffd27a"],
  ["#ece6de", "#dca57d", "#ab583f", "#33201f", "#ffb700"],
  ["#14383d", "#205c5e", "#3b8880", "#071b22", "#ffcf5a"],
  ["#8fa6b8", "#546f88", "#2b3f55", "#121c28", "#ffd76e"],
];

type Draw = (p: Palette, r: () => number) => ReactNode;

const stripes = (y: number, n: number, color: string, r: () => number, cx = 160, spread = 90) =>
  Array.from({ length: n }, (_, i) => {
    const w = (spread * (1 - i / (n + 2))) * (0.5 + r() * 0.5);
    return <rect key={i} x={cx - w + (r() - 0.5) * 16} y={y + i * 7} width={w * 2} height={2.6} rx={1.3} fill={color} />;
  });

const boat = (x: number, y: number, k: number, hull: string, sail: string) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-20 0H20Q14 9 0 9T-20 0Z" fill={hull} />
    <path d="M1.5-3V-40L20-3Z" fill={sail} />
    <path d="M-1.5-3V-30L-13-3Z" fill={sail} opacity=".75" />
  </g>
);

const cypress = (x: number, y: number, h: number, fill: string) => <path key={x} d={`M${x} ${y - h}Q${x + h * 0.2} ${y - h * 0.4} ${x + h * 0.09} ${y}H${x - h * 0.09}Q${x - h * 0.2} ${y - h * 0.4} ${x} ${y - h}Z`} fill={fill} />;

const SCENES: Draw[] = [
  // une fenêtre allumée
  (p, r) => {
    const x = 124 + r() * 40;
    return (
      <>
        <rect width={W} height={H} fill={p[1]} />
        <path d={`M${x + 72} 0H${W}V${H}H${x - 36}Z`} fill={p[2]} opacity=".32" />
        <path d={`M${x - 8} 152V72a44 44 0 0 1 88 0v80Z`} fill={p[2]} />
        <path d={`M${x} 146V72a36 36 0 0 1 72 0v74Z`} fill={p[4]} />
        <path d={`M${x + 34} 34h4v112h-4zM${x} 88h72v4H${x}z`} fill={p[2]} />
        <path d={`M${x + 44} 146c-1-16 2-24 10-30 6 8 8 18 6 30Z`} fill={p[3]} />
        <rect x={x - 14} y="146" width="100" height="8" fill={p[0]} />
        <path d={`M${x} 154h72l26 26H${x - 34}Z`} fill={p[4]} opacity=".16" />
      </>
    );
  },
  // le phare
  (p, r) => {
    const x = 110 + r() * 100;
    return (
      <>
        <rect width={W} height={H} fill={p[2]} />
        <path d={`M${x} 52L-20-10V84ZM${x} 52L340 20V112Z`} fill={p[4]} opacity=".34" />
        <rect y="142" width={W} height="38" fill={p[3]} />
        <path d={`M${x - 46} 144Q${x} 118 ${x + 50} 144Z`} fill={p[3]} />
        <path d={`M${x - 9} 62h18l6 74h-30Z`} fill={p[0]} />
        <path d={`M${x - 10.6} 82h21.2l1.6 18h-24.4ZM${x - 13} 116h26l1.4 16h-28.8Z`} fill={p[1]} />
        <rect x={x - 12} y="58" width="24" height="4" fill={p[3]} />
        <rect x={x - 6} y="46" width="12" height="12" fill={p[4]} />
        <path d={`M${x - 9} 46L${x} 34l9 12Z`} fill={p[3]} />
        {stripes(150, 4, p[1], r, x, 70)}
      </>
    );
  },
  // le soleil sur la mer
  (p, r) => {
    const x = 110 + r() * 100;
    const s = 46 + r() * 12;
    return (
      <>
        <rect width={W} height={H} fill={p[0]} />
        <circle cx={x} cy="106" r={s} fill={p[4]} />
        <rect y="108" width={W} height="72" fill={p[1]} />
        {stripes(114, 9, p[4], r, x, s)}
        <path d="M0 108h96q-26-20-52-14T0 88Z" fill={p[2]} />
        {boat(x + (r() < 0.5 ? -74 : 74), 122, 0.9, p[3], p[0])}
      </>
    );
  },
  // l'escalier vers la porte
  (p, r) => {
    const f = r() < 0.5;
    return (
      <g transform={f ? "translate(320 0) scale(-1 1)" : undefined}>
        <rect width={W} height={H} fill={p[0]} />
        <path d="M196 0H320V180H196Z" fill={p[1]} />
        <path d="M222 84V48a18 18 0 0 1 36 0v36Z" fill={p[4]} />
        {Array.from({ length: 7 }, (_, i) => (
          <g key={i}>
            <rect x={196 - i * 26} y={84 + i * 14} width={320} height="14" fill={i % 2 ? p[2] : p[1]} />
            <rect x={196 - i * 26} y={84 + i * 14} width="320" height="3" fill={p[4]} opacity={0.5 - i * 0.06} />
          </g>
        ))}
        <circle cx="70" cy="46" r="19" fill={p[2]} />
      </g>
    );
  },
  // la porte entrouverte
  (p, r) => {
    const x = 130 + r() * 40;
    return (
      <>
        <rect width={W} height={H} fill={p[2]} />
        <rect y="132" width={W} height="48" fill={p[3]} />
        <rect x={x} y="26" width="58" height="106" fill={p[4]} />
        <path d={`M${x + 58} 26l30-12v134l-30-16Z`} fill={p[1]} />
        <circle cx={x + 80} cy="84" r="2.4" fill={p[4]} />
        <path d={`M${x} 132h58l54 48H${x - 60}Z`} fill={p[4]} opacity=".5" />
        <path d={`M${x + 18} 132c-3-18-1-34 7-46a7 7 0 1 1 8 0c8 12 10 28 7 46Z`} fill={p[3]} />
        <path d={`M${x + 18} 132h22l22 48h-54Z`} fill={p[3]} opacity=".55" />
      </>
    );
  },
  // les toits
  (p, r) => {
    const row = (y: number, fill: string, k: number, lit: number) => {
      const out: ReactNode[] = [];
      let x = -20 * r();
      let i = 0;
      while (x < W) {
        const w = (34 + r() * 30) * k;
        const h = (r() * 26 + 6) * k;
        out.push(<path key={`h${i}`} d={`M${x - 2} ${y - h}L${x + w / 2} ${y - h - 17 * k}L${x + w + 2} ${y - h}V${H}H${x - 2}Z`} fill={fill} />);
        if (r() < lit) out.push(<rect key={`w${i}`} x={x + w / 2 - 4 * k} y={y - h + 8 * k} width={8 * k} height={11 * k} fill={p[4]} />);
        x += w + 1;
        i++;
      }
      return out;
    };
    return (
      <>
        <rect width={W} height={H} fill={p[0]} />
        <circle cx={60 + r() * 200} cy={44 + r() * 12} r="21" fill={p[4]} />
        {row(116, p[1], 0.8, 0.3)}
        {row(144, p[2], 1.05, 0.5)}
        {row(178, p[3], 1.35, 0.6)}
      </>
    );
  },
  // la lampe et le livre
  (p) => (
    <>
      <rect width={W} height={H} fill={p[2]} />
      <path d="M160 58L52 146H268Z" fill={p[4]} opacity=".5" />
      <rect x="159" width="2.4" height="38" fill={p[3]} />
      <path d="M130 60a30 26 0 0 1 60 0Z" fill={p[0]} />
      <rect y="144" width={W} height="36" fill={p[3]} />
      <path d="M160 142c-14-10-32-11-48-6v8h96v-8c-16-5-34-4-48 6Z" fill={p[4]} />
      <path d="M160 142v2" stroke={p[3]} strokeWidth="1.6" />
      <path d="M160 142c14-10 32-11 48-6v8h-48Z" fill={p[0]} />
    </>
  ),
  // les collines et leurs cyprès
  (p, r) => (
    <>
      <rect width={W} height={H} fill={p[0]} />
      <circle cx={70 + r() * 180} cy="62" r="30" fill={p[4]} />
      <path d="M0 104Q80 70 170 100T320 92V180H0Z" fill={p[1]} />
      {[0, 1, 2].map((i) => cypress(200 + i * 17, 106 - i * 2, 34 + i * 7, p[2]))}
      <path d="M0 138Q110 100 210 134T320 126V180H0Z" fill={p[2]} />
      <path d="M92 180Q150 150 128 134Q112 124 130 117" fill="none" stroke={p[4]} strokeWidth="5" strokeLinecap="round" opacity=".7" />
      <path d="M0 168Q90 144 190 166T320 160V180H0Z" fill={p[3]} />
      {[0, 1].map((i) => cypress(44 + i * 22, 162, 58 - i * 16, p[3]))}
    </>
  ),
  // le train de nuit
  (p, r) => (
    <>
      <rect width={W} height={H} fill={p[2]} />
      <circle cx={60 + r() * 190} cy="40" r="15" fill={p[0]} />
      <path d="M0 92L54 58 104 88 168 46 236 90 280 66 320 88V180H0Z" fill={p[1]} opacity=".55" />
      <rect y="142" width={W} height="38" fill={p[3]} />
      <path d="M-10 92H262q32 0 44 28l6 20H-10Z" fill={p[0]} />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={8 + i * 50} y="102" width="34" height="19" rx="3" fill={p[4]} />
      ))}
      <path d="M262 102h10q14 3 20 19h-30Z" fill={p[3]} />
      <rect x="-10" y="129" width="318" height="4" fill={p[1]} />
      <rect y="150" width={W} height="2.5" fill={p[1]} opacity=".7" />
    </>
  ),
  // le pont
  (p, r) => (
    <>
      <rect width={W} height={H} fill={p[0]} />
      <circle cx={80 + r() * 160} cy="78" r="34" fill={p[4]} />
      <rect y="126" width={W} height="54" fill={p[1]} />
      <path
        d="M0 74H320V126H296V112a22 22 0 0 0-44 0v14H214V112a30 30 0 0 0-60 0v14H116V112a22 22 0 0 0-44 0v14H34V112a17 17 0 0 0-34 0Z"
        fill={p[2]}
      />
      <rect y="68" width={W} height="7" fill={p[3]} />
      {stripes(134, 6, p[2], r, 184, 78)}
      {stripes(137, 5, p[4], r, 184, 34)}
    </>
  ),
  // le réverbère sous la pluie
  (p, r) => {
    const x = 120 + r() * 60;
    return (
      <>
        <rect width={W} height={H} fill={p[3]} />
        <path d={`M${x} 52L${x - 66} 160H${x + 66}Z`} fill={p[4]} opacity=".26" />
        {Array.from({ length: 26 }, (_, i) => {
          const a = r() * W;
          const b = r() * 140;
          return <path key={i} d={`M${a} ${b}l-5 15`} stroke={p[0]} strokeWidth="1.3" opacity=".42" />;
        })}
        <rect y="158" width={W} height="22" fill={p[2]} />
        <ellipse cx={x} cy="162" rx="66" ry="6" fill={p[4]} opacity=".6" />
        <rect x={x - 1.8} y="54" width="3.6" height="107" fill={p[0]} />
        <path d={`M${x - 9} 36h18l-4 19h-10Z`} fill={p[4]} />
        <path d={`M${x - 11} 36L${x} 26l11 10Z`} fill={p[0]} />
        <path d={`M${x + 58} 160v-26m-22 4a22 22 0 0 1 44 0Z`} stroke={p[1]} strokeWidth="2" fill={p[1]} />
      </>
    );
  },
  // la façade et ses volets
  (p, r) => {
    const open = Math.floor(r() * 6);
    return (
      <>
        <rect width={W} height={H} fill={p[0]} />
        {Array.from({ length: 6 }, (_, i) => {
          const x = 52 + (i % 3) * 84;
          const y = 18 + Math.floor(i / 3) * 84;
          const on = i === open;
          return (
            <g key={i}>
              <rect x={x} y={y} width="44" height="60" fill={on ? p[4] : p[2]} />
              {on ? (
                <>
                  <rect x={x - 23} y={y - 2} width="21" height="64" fill={p[1]} />
                  <rect x={x + 46} y={y - 2} width="21" height="64" fill={p[1]} />
                  <path d={`M${x + 14} ${y + 60}c-3-13 0-22 6-29a6 6 0 1 1 7 0c6 7 8 16 5 29Z`} fill={p[3]} />
                </>
              ) : (
                <path d={`M${x} ${y}h21v60h-21zM${x + 23} ${y}h21v60h-21z`} fill={p[1]} />
              )}
              <rect x={x - 5} y={y + 61} width="54" height="5" fill={p[2]} />
            </g>
          );
        })}
      </>
    );
  },
  // le livre ouvert, comme un paysage
  (p) => (
    <>
      <rect width={W} height={H} fill={p[1]} />
      <circle cx="160" cy="70" r="34" fill={p[4]} />
      <path d="M160 128C130 92 74 84 20 98V166C74 152 130 158 160 180 190 158 246 152 300 166V98C246 84 190 92 160 128Z" fill={p[3]} />
      <path d="M160 122C130 86 78 78 30 90V154C80 142 130 148 160 170Z" fill={p[0]} />
      <path d="M160 122C190 86 242 78 290 90V154C240 142 190 148 160 170Z" fill={p[4]} />
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M48 ${106 + i * 12}q46-6 84 ${14 + i}`} fill="none" stroke={p[2]} strokeWidth="2.4" strokeLinecap="round" opacity=".5" />
      ))}
      {[0, 1, 2].map((i) => (
        <path key={`b${i}`} d={`M272 ${106 + i * 12}q-46-6-84 ${14 + i}`} fill="none" stroke={p[2]} strokeWidth="2.4" strokeLinecap="round" opacity=".5" />
      ))}
    </>
  ),
];

/** Fond uni de l'affiche (dos d'un livre, reflet). */
export function artColors(seed: number, hue: number): Palette {
  return PALETTES[Math.floor(rng(Math.imul(seed + 1, 2654435761) ^ (hue * 7919))() * PALETTES.length)];
}

export function CoverArt({ seed, hue }: { seed: number; hue: number }) {
  const body = useMemo(() => {
    const r = rng(Math.imul(seed + 1, 2654435761) ^ (hue * 7919));
    const p = PALETTES[Math.floor(r() * PALETTES.length)];
    return SCENES[Math.floor(r() * SCENES.length)](p, r);
  }, [seed, hue]);
  return (
    <svg className="cover-art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {body}
    </svg>
  );
}

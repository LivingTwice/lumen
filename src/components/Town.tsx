import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { t } from "../lib/i18n";
import { hourOf, light, planTown, SKIES, type Hour, type Pane } from "../lib/town";
import type { LangCode, Term } from "../lib/types";

interface Props {
  lang: LangCode;
  /** mots connus : autant de fenêtres allumées */
  known: number;
  /** mots en apprentissage : fenêtres tamisées */
  learning?: number;
  /** objectif du jour atteint : le phare tourne */
  beacon?: boolean;
  /** fenêtres qui s'allument à l'instant, après les autres (fin d'une leçon) */
  fresh?: number;
  /** mots montrés au survol des fenêtres, dans l'ordre où elles s'allument */
  words?: Term[];
  onWord?(w: Term): void;
  hour?: Hour;
  /** sans animation d'arrivée (vignette) */
  still?: boolean;
  className?: string;
}

/** Une fenêtre vaut un mot ; quand la ville est pleine, elle en vaut 2, 5, 10… */
export function wordsPerPane(known: number, room: number): number {
  for (const k of [1, 2, 5, 10, 20, 50]) if (known <= room * k * 0.94) return k;
  return 100;
}

const isDark = () => document.documentElement.dataset.theme === "dark";

/** L'heure de la ville suit le thème et l'horloge. */
export function useHour(forced?: Hour): Hour {
  const [hour, setHour] = useState<Hour>(() => forced ?? hourOf(isDark()));
  useEffect(() => {
    if (forced) return setHour(forced);
    const tick = () => setHour(hourOf(isDark()));
    tick();
    const seen = new MutationObserver(tick);
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const timer = window.setInterval(tick, 5 * 60_000);
    return () => {
      seen.disconnect();
      window.clearInterval(timer);
    };
  }, [forced]);
  return hour;
}

/**
 * La ville de la langue étudiée. Le décor et les fenêtres sont peints une fois ; seuls
 * l'eau (un petit canvas) et le phare (une couche animée par la carte graphique) bougent
 * ensuite, et seulement quand on les voit.
 */
export function Town({ lang, known, learning = 0, beacon = false, fresh = 0, words, onWord, hour: forced, still = false, className = "" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLCanvasElement>(null);
  const sea = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; w: Term } | null>(null);
  const reduced = useReducedMotion();
  const hour = useHour(forced);
  const sky = SKIES[hour];

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer = 0;
    const read = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      if (w && h) setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    read();
    const ro = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 120);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  const plan = useMemo(() => (size ? planTown(size.w, size.h, lang) : null), [size, lang]);
  const per = plan ? wordsPerPane(known + fresh, plan.panes.length) : 1;
  const lit = plan ? Math.min(plan.panes.length, Math.ceil(known / per)) : 0;
  const dim = plan ? Math.min(plan.panes.length - lit, Math.ceil(learning / per)) : 0;
  const born = plan ? Math.min(plan.panes.length - lit, fresh) : 0;

  // la ville s'allume une fois par ouverture ; ensuite, un changement s'applique d'un coup
  const greeted = useRef("");
  useEffect(() => {
    const c = top.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !plan) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = plan.w * dpr;
    c.height = plan.shore * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    plan.paint(ctx, sky);
    for (const l of plan.lamps) {
      ctx.fillStyle = sky.lamp[0];
      ctx.fillRect(l.x - 1.1, l.y - 1.4, 2.2, 2.2);
    }
    const id = `${lang}:${plan.w}x${plan.h}`;
    const slow = !still && !reduced && greeted.current !== id;
    greeted.current = id;
    const on: { p: Pane; at: number; soft: boolean }[] = [];
    for (let i = 0; i < lit + dim; i++) {
      const p = plan.panes[i];
      // une vague de gauche à droite, un peu désordonnée
      on.push({ p, at: slow ? 120 + (p.x / plan.w) * 900 + p.tone * 700 : 0, soft: i >= lit });
    }
    // les mots de la leçon, un par un, après tout le reste
    for (let i = 0; i < born; i++) on.push({ p: plan.panes[lit + i], at: reduced ? 0 : 1100 + i * Math.min(110, 2400 / Math.max(1, born)), soft: false });
    on.sort((a, b) => a.at - b.at);
    let next = 0;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const el = now - start;
      while (next < on.length && on[next].at <= el) {
        light(ctx, on[next].p, sky, on[next].soft);
        next++;
      }
      if (next < on.length) raf = requestAnimationFrame(step);
    };
    step(start + (on.every((o) => !o.at) ? 1e9 : 0));
    return () => cancelAnimationFrame(raf);
  }, [plan, sky, lit, dim, born, lang, still, reduced]);

  // l'eau : le reflet de la ville, coupé en fines tranches qui ondulent
  useEffect(() => {
    const c = sea.current;
    const src = top.current;
    const ctx = c?.getContext("2d");
    if (!c || !src || !ctx || !plan) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const h = plan.h - plan.shore;
    c.width = plan.w * dpr;
    c.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, sky.water[0]);
    g.addColorStop(1, sky.water[1]);
    const draw = (time: number) => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, plan.w, h);
      for (let y = 0; y < h; y += 2) {
        const from = plan.shore - 3 - y * 1.9;
        if (from < 0) break;
        const far = y / h;
        ctx.globalAlpha = (sky.dark ? 0.72 : 0.6) * (1 - far) * (1 - far * 0.3);
        const dx = Math.sin(y * 0.62 + time * 0.0016) * (0.6 + far * 5) + Math.sin(y * 0.19 - time * 0.0009) * far * 4;
        ctx.drawImage(src, 0, from * dpr, src.width, 2 * dpr, dx, y, plan.w, 2);
      }
    };
    draw(0);
    if (still || reduced) {
      const again = window.setTimeout(() => draw(0), 60);
      return () => window.clearTimeout(again);
    }
    let seen = true;
    let timer = 0;
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    io.observe(c);
    // 20 images par seconde suffisent à l'eau, et l'ordinateur se repose
    const loop = () => {
      if (seen && document.visibilityState === "visible" && document.hasFocus()) draw(performance.now());
      timer = window.setTimeout(loop, 50);
    };
    loop();
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [plan, sky, still, reduced, lit]);

  // quelle fenêtre est sous le pointeur ?
  const find = (e: React.MouseEvent) => {
    if (!plan || !words?.length) return null;
    const r = box.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    let best: { i: number; d: number } | null = null;
    for (let i = 0; i < Math.min(lit, words.length); i++) {
      const p = plan.panes[i];
      const d = Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y);
      if (d < 9 && (!best || d < best.d)) best = { i, d };
    }
    if (!best) return null;
    const p = plan.panes[best.i];
    return { x: p.x + p.w / 2, y: p.y, w: words[best.i] };
  };

  return (
    <div
      ref={box}
      className={`town ${sky.dark ? "town-dark" : ""} ${className}`}
      style={{ ["--sky-ink" as string]: sky.ink, background: sky.sky[1] }}
      onMouseMove={words ? (e) => setTip(find(e)) : undefined}
      onMouseLeave={words ? () => setTip(null) : undefined}
      onClick={onWord ? (e) => { const f = find(e); if (f) onWord(f.w); } : undefined}
      role="img"
      aria-label={t(`Votre ville : ${known} mots connus, autant de fenêtres allumées`, `Your town: ${known} known words, as many lit windows`)}
    >
      <canvas ref={top} className="town-top" style={plan ? { height: plan.shore } : undefined} />
      <canvas ref={sea} className="town-sea" style={plan ? { top: plan.shore, height: plan.h - plan.shore } : undefined} />
      {plan && beacon && (
        <div className="town-beacon" style={{ left: plan.beacon.x, top: plan.beacon.y, ["--reach" as string]: `${Math.round(plan.w * 0.5)}px` }}>
          <i />
          <i />
          <b style={{ width: plan.beacon.r * 1.7, height: plan.beacon.r * 2 }} />
        </div>
      )}
      {tip && (
        <div className="town-tip" style={{ left: tip.x, top: tip.y }}>
          <strong>{tip.w.term}</strong>
          {tip.w.translation && <span>{tip.w.translation}</span>}
        </div>
      )}
    </div>
  );
}

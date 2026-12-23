import { useEffect, useState, type RefObject } from "react";
import type { Term, Token } from "../../lib/types";

/**
 * Un mot déjà à l'étude se rappelle au survol : sa traduction enregistrée, juste au-dessus,
 * sans ouvrir le panneau ni quitter la phrase des yeux. À la souris seulement.
 */
export function HoverTip({ page, tokens, terms, off }: { page: RefObject<HTMLElement | null>; tokens: Token[]; terms: Record<string, Term>; off: boolean }) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string; i: number } | null>(null);
  useEffect(() => {
    setTip(null);
    if (off) return;
    let timer = 0;
    const hide = () => {
      window.clearTimeout(timer);
      setTip(null);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.buttons) return hide();
      const el = (e.target as HTMLElement).closest?.<HTMLElement>("[data-i]");
      if (!el || !page.current?.contains(el)) return hide();
      const i = Number(el.dataset.i);
      const w = terms[tokens[i]?.k];
      if (!w || w.status < 1 || w.status > 3 || !w.translation) return hide();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        // un mot coupé en fin de ligne : la partie sous le pointeur
        const r = [...el.getClientRects()].find((q) => e.clientY >= q.top - 2 && e.clientY <= q.bottom + 2) ?? el.getBoundingClientRect();
        setTip({ x: r.left + r.width / 2, y: r.top, text: w.translation, i });
      }, 180);
    };
    document.addEventListener("pointerover", over, { passive: true });
    document.addEventListener("pointerdown", hide, { passive: true });
    document.addEventListener("scroll", hide, { passive: true, capture: true });
    document.addEventListener("keydown", hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("scroll", hide, { capture: true });
      document.removeEventListener("keydown", hide);
    };
  }, [page, tokens, terms, off]);
  if (!tip) return null;
  return (
    <div key={tip.i} className="hover-tip" style={{ left: tip.x, top: tip.y }} role="tooltip">
      {tip.text}
    </div>
  );
}

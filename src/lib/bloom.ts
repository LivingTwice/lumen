/**
 * Ouvrir une leçon : sa couverture se détache de la page, grandit jusqu'à remplir la
 * fenêtre et s'efface sur le texte. Elle couvre aussi le temps du chargement. Un clone
 * posé au-dessus de tout, animé par la carte graphique (transform et opacity).
 */
export function bloom(from: Element | null | undefined) {
  const el = from?.querySelector<HTMLElement>(".cover") ?? (from as HTMLElement | null);
  if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = el.getBoundingClientRect();
  if (r.width < 8) return;
  const c = el.cloneNode(true) as HTMLElement;
  c.querySelectorAll(".cover-kind, .cover-progress").forEach((x) => x.remove());
  c.setAttribute("aria-hidden", "true");
  Object.assign(c.style, {
    position: "fixed",
    zIndex: "55",
    margin: "0",
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    pointerEvents: "none",
    willChange: "transform, opacity",
  });
  document.body.appendChild(c);
  const k = Math.max(window.innerWidth / r.width, window.innerHeight / r.height) * 1.02;
  const dx = window.innerWidth / 2 - (r.left + r.width / 2);
  const dy = window.innerHeight / 2 - (r.top + r.height / 2);
  const run = c.animate(
    [
      { transform: "none", opacity: 1, offset: 0 },
      { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 1, offset: 0.58 },
      { transform: `translate(${dx}px, ${dy}px) scale(${k * 1.03})`, opacity: 0, offset: 1 },
    ],
    { duration: 720, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
  );
  const done = () => c.remove();
  run.onfinish = done;
  run.oncancel = done;
}

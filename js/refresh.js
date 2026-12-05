/* Arrastrar para recargar (móvil) y botón de volver arriba. */
import { anyModalOpen } from "./a11y.js";
import { reloadCatalogs } from "./settings.js";
import { $, reduceMotion } from "./util.js";

const TRIGGER = 64;   // px de arrastre (ya amortiguado) para armar la recarga
const MAX_PULL = 110;

function setupPullToRefresh() {
  const ptr = document.createElement("div");
  ptr.className = "ptr";
  ptr.setAttribute("aria-hidden", "true");
  ptr.innerHTML = '<span class="ptr-arrow">↓</span><span class="ptr-spin"></span>';
  document.body.appendChild(ptr);

  let x0 = null, y0 = null, pull = 0, active = false, busy = false;

  const paint = (p, animate) => {
    ptr.style.transition = animate ? "transform .25s ease, opacity .25s ease" : "none";
    ptr.style.transform = `translateY(${p - 56}px)`;
    ptr.style.opacity = String(Math.min(p / TRIGGER, 1));
    ptr.classList.toggle("armed", p >= TRIGGER);
  };

  document.addEventListener("touchstart", (e) => {
    if (busy || anyModalOpen() || window.scrollY > 0 || e.touches.length !== 1) { y0 = null; return; }
    x0 = e.touches[0].clientX;
    y0 = e.touches[0].clientY;
    pull = 0;
    active = false;
  }, { passive: true });

  document.addEventListener("touchmove", (e) => {
    if (y0 === null || busy) return;
    const dx = e.touches[0].clientX - x0;
    const dy = e.touches[0].clientY - y0;
    if (!active) {
      // solo un arrastre claramente vertical hacia abajo, desde arriba del todo
      if (window.scrollY > 0 || dy < 0 || Math.abs(dx) > Math.abs(dy)) { if (dy < -4 || Math.abs(dx) > 12) y0 = null; return; }
      if (dy < 10) return;
      active = true;
    }
    pull = Math.min(dy * 0.5, MAX_PULL);
    e.preventDefault(); // evita el rebote nativo mientras se arrastra
    paint(pull, false);
  }, { passive: false });

  const end = () => {
    if (y0 === null) return;
    y0 = null;
    if (!active) return;
    active = false;
    if (pull >= TRIGGER) {
      busy = true;
      ptr.classList.add("loading");
      paint(TRIGGER, true);
      setTimeout(reloadCatalogs, reduceMotion ? 0 : 450);
    } else {
      paint(0, true);
    }
  };
  document.addEventListener("touchend", end);
  document.addEventListener("touchcancel", end);
}

function setupBackToTop() {
  const btn = $("toTop");
  let ticking = false;
  const update = () => {
    ticking = false;
    btn.hidden = !(window.scrollY > 900 && !anyModalOpen());
  };
  window.addEventListener("scroll", () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }));
}

export function setupRefresh() {
  setupPullToRefresh();
  setupBackToTop();
}

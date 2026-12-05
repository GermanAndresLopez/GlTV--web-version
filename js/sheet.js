/* Ficha de detalle como "hoja" en móvil: se arrastra hacia abajo para cerrar. */
import { closeDetail } from "./detail.js";
import { $ } from "./util.js";

export function setupSheet() {
  const ov = $("detailOverlay");
  const modal = ov.querySelector(".detail-modal");
  const mq = window.matchMedia("(max-width: 700px)");
  let x0 = null, y0 = null, dy = 0, dragging = false;

  const reset = () => {
    modal.style.transition = "";
    modal.style.transform = "";
    ov.style.background = "";
  };

  ov.addEventListener("touchstart", (e) => {
    if (!mq.matches || e.touches.length !== 1 || ov.scrollTop > 0) { y0 = null; return; }
    x0 = e.touches[0].clientX;
    y0 = e.touches[0].clientY;
    dy = 0;
    dragging = false;
  }, { passive: true });

  ov.addEventListener("touchmove", (e) => {
    if (y0 === null) return;
    const dx = e.touches[0].clientX - x0;
    dy = e.touches[0].clientY - y0;
    if (!dragging) {
      // solo arrastre vertical hacia abajo, con el contenido arriba del todo
      if (Math.abs(dx) > Math.abs(dy) || dy < 0 || ov.scrollTop > 0) {
        if (dy < -6 || Math.abs(dx) > 10) y0 = null;
        return;
      }
      if (dy < 8) return;
      dragging = true;
    }
    dy = Math.max(0, dy);
    e.preventDefault();
    modal.style.transition = "none";
    modal.style.transform = `translateY(${dy}px)`;
    ov.style.background = `rgba(0,0,0,${0.75 * (1 - Math.min(dy / 420, 1))})`;
  }, { passive: false });

  const end = () => {
    if (!dragging) { y0 = null; return; }
    dragging = false;
    y0 = null;
    if (dy > 120) {
      modal.style.transition = "transform .22s ease";
      modal.style.transform = "translateY(100%)";
      setTimeout(() => { closeDetail(); reset(); }, 210);
    } else {
      modal.style.transition = "transform .2s ease";
      modal.style.transform = "";
      ov.style.background = "";
      setTimeout(reset, 220);
    }
  };
  ov.addEventListener("touchend", end);
  ov.addEventListener("touchcancel", end);
}

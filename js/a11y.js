/* Accesibilidad: foco y aislamiento (inert) de los modales. */
import { $ } from "./util.js";

// ============ ACCESIBILIDAD: foco en modales ============
// Al abrir un modal el resto de la página queda "inert" (no se puede tabular ni leer
// detrás) y el foco entra en el modal; al cerrarlo vuelve a donde estaba.
export const LAYERS = ["detailOverlay", "sourceOverlay", "settingsOverlay", "playerOverlay"];
 // de abajo a arriba
export const anyModalOpen = () => LAYERS.some((id) => !$(id).hidden);

export const lastFocus = {};

export function syncModals() {
  const visible = LAYERS.filter((id) => !$(id).hidden);
  const top = visible[visible.length - 1] || null;
  for (const id of ["topbar", "main", "bottomNav", ...LAYERS]) {
    const el = $(id);
    if (el) el.inert = !!top && id !== top;
  }
}

export function setupModalFocus() {
  for (const id of LAYERS) {
    const el = $(id);
    new MutationObserver(() => {
      if (!el.hidden) {
        lastFocus[id] = document.activeElement;
        syncModals();
        (el.querySelector(".modal-close") || el.querySelector("button"))?.focus();
      } else {
        syncModals();
        const prev = lastFocus[id];
        lastFocus[id] = null;
        if (prev && document.contains(prev) && !prev.closest("[inert]")) prev.focus();
      }
    }).observe(el, { attributes: true, attributeFilter: ["hidden"] });
  }
}

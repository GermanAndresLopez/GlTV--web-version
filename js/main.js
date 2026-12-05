/* Punto de entrada: arranca la app. */
import { renderAll, renderChips, renderRows, restoreUiState, syncNav } from "./browse.js";
import { fetchAnimeCatalog, fetchExtraRows, fetchTrending } from "./catalog.js";
import { openDetailById } from "./detail.js";
import { setupEvents } from "./events.js";
import { loadMore } from "./feed.js";
import { loadRecommendations } from "./reco.js";
import { setupRowArrows } from "./rows.js";
import { doSearch } from "./search.js";
import { setupPreview } from "./preview.js";
import { setupRefresh } from "./refresh.js";
import { setupExtras } from "./settings.js";
import { setupSheet } from "./sheet.js";
import { isSearching, state } from "./state.js";

// ============ INIT ============
export function init() {
  setupEvents();
  setupExtras();
  setupPreview();
  setupRefresh();
  setupSheet();
  restoreUiState();
  syncNav();
  renderChips();
  renderRows();
  state.loading = true;
  renderAll();
  fetchTrending("movie");
  fetchTrending("series");
  fetchExtraRows("movie");
  fetchExtraRows("series");
  fetchAnimeCatalog();
  setupRowArrows();
  loadRecommendations();

  // Retomar donde ibas: género o búsqueda activa de la sesión anterior
  if (state.selectedGenre !== "") loadMore();
  if (isSearching()) doSearch(state.searchQuery);

  // Enlace directo a un título (#/t/{kind}/{id})
  const m = location.hash.match(/^#\/t\/(movie|tv|anime)\/(.+)$/);
  if (m) openDetailById(m[1], decodeURIComponent(m[2]));

  // PWA: el service worker cachea el shell para abrirla instalada/offline
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

// Pantalla de carga: se queda hasta que llegue el primer catálogo (mín. 1,3 s para que se
// aprecie la animación, máx. 7 s por si la red falla)
function runSplash() {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const t0 = performance.now();
  const iv = setInterval(() => {
    const el = performance.now() - t0;
    if ((!state.loading && el >= 1300) || el > 7000) {
      clearInterval(iv);
      splash.classList.add("out");
      document.body.classList.remove("is-loading");
      setTimeout(() => splash.remove(), 700);
    }
  }, 100);
}

runSplash();
init();

/* Punto de entrada: arranca la app. */
import { renderAll, renderChips, renderRows, restoreUiState, syncNav } from "./browse.js";
import { fetchAnimeCatalog, fetchExtraRows, fetchTrending } from "./catalog.js";
import { openDetailById } from "./detail.js";
import { setupEvents } from "./events.js";
import { loadMore } from "./feed.js";
import { loadRecommendations } from "./reco.js";
import { setupRowArrows } from "./rows.js";
import { doSearch } from "./search.js";
import { setupExtras } from "./settings.js";
import { isSearching, state } from "./state.js";

// ============ INIT ============
export function init() {
  setupEvents();
  setupExtras();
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

init();

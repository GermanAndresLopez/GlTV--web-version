/* Navegación: filas, géneros/década/orden, grid, pestañas y sesión de la interfaz. */
import { makeCard, makeHistoryCard } from "./cards.js";
import { enrichAnimeVisible, fetchAnimeCatalog, fetchTrending } from "./catalog.js";
import { ANIME_GENRES, MOVIE_GENRES, TV_GENRES } from "./config.js";
import { feedBase, feedCanLoadMore, feedItems, loadMore, maybeLoadMore, resetFeed } from "./feed.js";
import { renderHero } from "./hero.js";
import { loadRecommendations } from "./reco.js";
import { doSearch } from "./search.js";
import { favorites, isBrowsing, isSearching, state, store, watchHistory } from "./state.js";
import { $, announce, escapeHtml, reduceMotion, sortItems } from "./util.js";

let rowsSkelShown = false; // las filas muestran esqueletos → al llegar los datos hay que redibujarlas

export function onTabDataChanged(key) {
  if (state.mediaType !== key) return;
  state.gridErr = null;
  renderHero();
  if (!isSearching()) { state.loading = false; renderGrid(); if (rowsSkelShown) renderRows(); }
}

// ============ RENDER: FILAS ============
function fillRow(inner, items, skel) {
  inner.innerHTML = "";
  if (!items.length && skel) { inner.appendChild(skeletonCards(8)); return; }
  items.forEach((it) => inner.appendChild(makeCard(it)));
}

export function renderRows() {
  const showRows = !isSearching() && !isBrowsing();
  const ex = state.extraRows[state.mediaType];
  const reco = state.reco[state.mediaType];
  // Mientras llega el catálogo, las filas temáticas muestran esqueletos en vez de aparecer de golpe
  const skel = showRows && state.loading;
  const recoWait = showRows && state.recoLoading[state.mediaType];
  rowsSkelShown = skel && (ex.trending.length === 0 || ex.latest.length === 0);
  $("favRow").hidden = !showRows || favorites.length === 0;
  $("historyRow").hidden = !showRows || watchHistory.length === 0;
  $("recoRow").hidden = !showRows || (reco.length === 0 && !recoWait);
  $("trendingRow").hidden = !showRows || (ex.trending.length === 0 && !skel);
  $("latestRow").hidden = !showRows || (ex.latest.length === 0 && !skel);
  if (!showRows) return;

  const favInner = $("favRowInner");
  favInner.innerHTML = "";
  favorites.forEach((f) => favInner.appendChild(makeCard(f, { showRating: false })));

  const histInner = $("historyRowInner");
  histInner.innerHTML = "";
  watchHistory.forEach((h) => histInner.appendChild(makeHistoryCard(h)));

  fillRow($("recoRowInner"), reco, recoWait);
  fillRow($("trendingRowInner"), ex.trending, skel);
  fillRow($("latestRowInner"), ex.latest, skel);
}

// ============ RENDER: GÉNEROS ============
export function currentGenres() {
  const all = [{ label: state.mediaType === "anime" ? "Todos" : "Todas", value: "" }];
  if (state.mediaType === "movie") return all.concat(MOVIE_GENRES.map((g) => ({ label: g, value: g })));
  if (state.mediaType === "tv") return all.concat(TV_GENRES.map((g) => ({ label: g, value: g })));
  return all.concat(ANIME_GENRES);
}

export function syncNav() {
  document.querySelectorAll(".nav-btn, .bn-btn[data-type]").forEach((b) => {
    const on = b.dataset.type === state.mediaType;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $("decadeSelect").hidden = state.mediaType === "anime"; // el catálogo de anime no trae año
}

export function renderChips() {
  const wrap = $("genreChips");
  wrap.innerHTML = "";
  for (const g of currentGenres()) {
    const on = state.selectedGenre === g.value;
    const chip = document.createElement("button");
    chip.className = "chip" + (on ? " active" : "");
    chip.textContent = g.label;
    chip.setAttribute("aria-pressed", String(on));
    chip.addEventListener("click", () => selectGenre(g.label, g.value));
    wrap.appendChild(chip);
  }
}

export function selectGenre(label, value) {
  if (state.selectedGenre === value) return;
  state.selectedGenre = value;
  state.selectedGenreLabel = value === "" ? "" : label;
  state.gridErr = null;
  resetFeed();
  renderChips();
  saveUiState();
  renderAll();
  if (state.selectedGenre !== "") loadMore();
  window.scrollTo({ top: 0 });
}

export const DECADE_LABELS = { "2020": "2020s", "2010": "2010s", "2000": "2000s", "1990": "1990s", "1980": "1980s", "pre1980": "Antes de 1980" };

export function setDecade(v) {
  state.decade = v;
  $("decadeSelect").value = v;
  state.gridErr = null;
  saveUiState();
  renderAll();
}

export function setSort(mode) {
  state.sortMode = mode;
  $("sortSelect").value = mode;
  saveUiState();
  renderGrid();
}

export function decadeMatch(it) {
  const d = state.decade;
  if (!d) return true;
  const y = parseInt(it.year);
  if (!y) return false;
  if (d === "pre1980") return y < 1980;
  const start = parseInt(d);
  return y >= start && y < start + 10;
}

export const filterByDecade = (items) => (state.decade ? items.filter(decadeMatch) : items);

// Resumen visible de los filtros activos, cada uno con ✕ para quitarlo
export function renderActiveFilters() {
  const box = $("activeFilters");
  box.innerHTML = "";
  const tags = [];
  if (state.selectedGenre) tags.push({ label: "Género: " + state.selectedGenreLabel, clear: () => selectGenre("", "") });
  if (state.decade) tags.push({ label: "Década: " + DECADE_LABELS[state.decade], clear: () => setDecade("") });
  if (state.sortMode !== "Por defecto") tags.push({ label: "Orden: " + state.sortMode, clear: () => setSort("Por defecto") });
  box.hidden = tags.length === 0;
  for (const t of tags) {
    const b = document.createElement("button");
    b.className = "filter-tag";
    b.innerHTML = `${escapeHtml(t.label)} <span aria-hidden="true">✕</span>`;
    b.setAttribute("aria-label", "Quitar filtro: " + t.label);
    b.addEventListener("click", t.clear);
    box.appendChild(b);
  }
  if (tags.length > 1) {
    const b = document.createElement("button");
    b.className = "filter-tag clear-all";
    b.textContent = "Limpiar todo";
    b.addEventListener("click", () => {
      state.sortMode = "Por defecto"; $("sortSelect").value = "Por defecto";
      state.decade = ""; $("decadeSelect").value = "";
      selectGenre("", "");
      saveUiState();
      renderAll();
    });
    box.appendChild(b);
  }
}

// ============ RENDER: GRID (scroll infinito) ============
export function showEmpty(msg) {
  $("gridEmpty").textContent = msg;
  $("gridEmpty").hidden = false;
}

export function skeletonCards(n) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n; i++) {
    const c = document.createElement("div");
    c.className = "card skeleton";
    c.setAttribute("aria-hidden", "true");
    frag.appendChild(c);
  }
  return frag;
}

// Vacío / error: se muestra solo si no hay nada que ver ni se está cargando
export function showGridState(count, busy, emptyMsg) {
  $("gridEmpty").hidden = true;
  $("gridError").hidden = true;
  if (count > 0 || busy) return;
  if (state.gridErr) {
    $("gridErrorMsg").textContent = state.gridErr.msg;
    $("gridError").hidden = false;
  } else if (emptyMsg) {
    showEmpty(emptyMsg);
  }
}

export function renderGrid() {
  const grid = $("mediaGrid");
  const searching = isSearching();
  grid.hidden = searching;
  $("searchResults").hidden = !searching;
  $("feedFooter").hidden = searching;
  renderActiveFilters();
  if (searching) { renderSearchResults(); return; }

  const f = state.feed;
  const items = filterByDecade(sortItems(feedItems()));
  $("gridTitle").textContent = state.selectedGenreLabel || (isBrowsing() ? "Explorar" : "Populares");
  const loading = items.length === 0 && ((state.loading && state.selectedGenre === "") || f.loading);

  grid.setAttribute("aria-busy", String(loading));
  // Render incremental: al cargar más títulos solo se añaden las tarjetas nuevas. Reconstruir
  // todo el grid recreaba cada imagen y en el móvil provocaba un destello blanco en cada carga.
  const ids = items.map((it) => it.imdbId);
  const prev = grid._ids; // ids ya dibujados (null si el grid tiene esqueletos o está vacío)
  if (loading) {
    grid.innerHTML = "";
    grid.appendChild(skeletonCards(18));
    grid._ids = null;
  } else {
    const canAppend = !!prev && prev.length > 0 && prev.length <= ids.length && prev.every((id, i) => id === ids[i]);
    const frag = document.createDocumentFragment();
    if (canAppend) {
      items.slice(prev.length).forEach((it) => frag.appendChild(makeCard(it)));
    } else {
      grid.innerHTML = "";
      items.forEach((it) => frag.appendChild(makeCard(it)));
    }
    grid.appendChild(frag);
    grid._ids = ids;
  }
  if (state.mediaType === "anime") enrichAnimeVisible(items);

  $("gridSpinner").hidden = !(f.loading && items.length > 0);
  $("feedError").hidden = !f.error;
  const more = feedCanLoadMore();
  const emptyMsg = !more && !f.loading && !f.error
    ? (isBrowsing() ? "No hay títulos con esos filtros." : "No hay títulos para mostrar.")
    : "";
  showGridState(items.length, loading || more || f.loading || f.error, emptyMsg);
  announce(loading ? "Cargando…" : `${items.length} títulos`);
  requestAnimationFrame(maybeLoadMore);
}

// Búsqueda: tres grupos (película / serie / anime); la pestaña activa va primero
export function renderSearchResults() {
  const box = $("searchResults");
  const q = state.searchQuery.trim();
  $("gridTitle").textContent = `Resultados para “${q}”`;
  box.innerHTML = "";
  const g = state.searchGroups;
  if (!g) {
    const grid = document.createElement("div");
    grid.className = "media-grid";
    grid.appendChild(skeletonCards(12));
    box.appendChild(grid);
    showGridState(0, true, "");
    announce("Buscando…");
    return;
  }
  const labels = { movie: "Películas", tv: "Series", anime: "Anime" };
  const order = [state.mediaType, ...["movie", "tv", "anime"].filter((t) => t !== state.mediaType)];
  let total = 0;
  for (const t of order) {
    const items = sortItems(g[t] || []);
    if (!items.length) continue;
    total += items.length;
    const sec = document.createElement("section");
    sec.className = "search-group";
    sec.innerHTML = `<h3 class="search-group-title">${labels[t]} <span>${items.length}</span></h3>`;
    const grid = document.createElement("div");
    grid.className = "media-grid";
    items.forEach((it) => grid.appendChild(makeCard(it)));
    sec.appendChild(grid);
    box.appendChild(sec);
  }
  showGridState(total, false, `Sin resultados para “${q}”. Prueba con otro título o revisa la ortografía.`);
  announce(`${total} resultados para ${q}`);
}

// ============ RENDER GLOBAL ============
export function renderAll() {
  renderHero();
  renderRows();
  renderGrid();
}

// ============ SESIÓN (equivale a qs_ui_state.json del widget) ============
export function saveUiState() {
  store.set("ui_state", {
    mediaType: state.mediaType,
    selectedGenre: state.selectedGenre,
    selectedGenreLabel: state.selectedGenreLabel,
    decade: state.decade,
    sortMode: state.sortMode,
    searchQuery: state.searchQuery,
  });
}

export function restoreUiState() {
  const s = store.get("ui_state", null);
  if (!s) return;
  if (["movie", "tv", "anime"].includes(s.mediaType)) state.mediaType = s.mediaType;
  state.selectedGenre = s.selectedGenre || "";
  state.selectedGenreLabel = s.selectedGenreLabel || "";
  if (s.decade && DECADE_LABELS[s.decade] && state.mediaType !== "anime") {
    state.decade = s.decade;
    $("decadeSelect").value = s.decade;
  }
  if (s.sortMode) { state.sortMode = s.sortMode; $("sortSelect").value = s.sortMode; }
  if (s.searchQuery) {
    state.searchQuery = s.searchQuery;
    $("searchInput").value = s.searchQuery;
    $("searchBox").classList.add("has-text");
  }
  syncNav();
}

export function clearSearch() {
  $("searchInput").value = "";
  $("searchBox").classList.remove("has-text");
  doSearch("");
}

// ============ NAVEGACIÓN DE PESTAÑAS ============
export function setMediaType(t) {
  if (state.mediaType === t) return;
  state.mediaType = t;
  state.selectedGenre = "";
  state.selectedGenreLabel = "";
  state.decade = "";
  $("decadeSelect").value = "";
  state.gridErr = null;
  state.heroIndex = 0;
  resetFeed();
  state.loading = feedBase().length === 0;
  syncNav();
  renderChips();
  if (t === "anime") { if (!state.rawAnimeCatalog.length) fetchAnimeCatalog(); }
  else if (!state.trending[t].length) fetchTrending(t === "movie" ? "movie" : "series");
  saveUiState();
  renderAll();
  loadRecommendations();
  window.scrollTo({ top: 0 });
  animateTab();
}

// Entrada suave del contenido al cambiar de pestaña (escalonada de arriba abajo)
function animateTab() {
  if (reduceMotion) return;
  const m = $("main");
  m.classList.remove("tab-enter");
  void m.offsetWidth;
  m.classList.add("tab-enter");
  setTimeout(() => m.classList.remove("tab-enter"), 700);
}

export function goHome() {
  $("searchInput").value = "";
  $("searchBox").classList.remove("has-text");
  state.searchQuery = "";
  state.searchGroups = null;
  state.searchSeq++;
  state.selectedGenre = "";
  state.selectedGenreLabel = "";
  state.decade = "";
  $("decadeSelect").value = "";
  state.gridErr = null;
  if (state.mediaType !== "movie") { setMediaType("movie"); return; }
  resetFeed();
  renderChips();
  saveUiState();
  renderAll();
  window.scrollTo({ top: 0 });
}

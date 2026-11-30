/* Búsqueda unificada (películas + series + anime) y desplegable de sugerencias. */
import { renderAll, saveUiState } from "./browse.js";
import { CINEMETA, META_BASE, RPDB_POSTER } from "./config.js";
import { openDetail } from "./detail.js";
import { addSearchHistory, searchHistory, state } from "./state.js";
import { $, cleanImg, escapeHtml, fetchJson, metaToItem, norm, posterSized } from "./util.js";

// ============ BÚSQUEDA (películas + series + anime a la vez) ============
export async function searchCatalog(q, kind) {
  const typeStr = kind === "movie" ? "movie" : "series";
  let metas = null;
  try {
    const res = await fetchJson(`${META_BASE}/catalog/${typeStr}/tmdb.top/search=${encodeURIComponent(q)}.json`);
    metas = res?.metas || null;
  } catch {}
  if (!metas) {
    try {
      const res = await fetchJson(`${CINEMETA}/catalog/${typeStr}/top/search=${encodeURIComponent(q)}.json`);
      metas = res?.metas || null;
    } catch {}
  }
  if (!metas) return null; // null = falló (distinto de "sin resultados")
  return metas.filter((m) => m.id).map((m) => metaToItem(m, kind));
}

export function searchAnimeLocal(q) {
  const nq = norm(q);
  return state.rawAnimeCatalog.filter((a) => norm(a.title).includes(nq));
}

export const searchCache = new Map();
 // norm(q) -> { at, groups }
export async function searchAll(q) {
  const key = norm(q);
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) {
    hit.groups.anime = searchAnimeLocal(q); // el catálogo de anime puede haber llegado después
    return hit.groups;
  }
  const [movie, tv] = await Promise.all([searchCatalog(q, "movie"), searchCatalog(q, "tv")]);
  const groups = { movie: movie || [], tv: tv || [], anime: searchAnimeLocal(q), failed: movie === null && tv === null };
  if (!groups.failed) searchCache.set(key, { at: Date.now(), groups });
  return groups;
}

export async function doSearch(query) {
  const q = query.trim();
  state.searchQuery = q;
  state.gridErr = null;
  saveUiState();
  closeSuggestions();
  if (!q) { state.searchSeq++; state.searchGroups = null; state.loading = false; renderAll(); return; }
  addSearchHistory(q);
  const seq = ++state.searchSeq;
  state.loading = true;
  state.searchGroups = null;
  renderAll();

  const groups = await searchAll(q);
  if (seq !== state.searchSeq) return;
  state.loading = false;
  state.searchGroups = groups;
  if (groups.failed && !groups.anime.length) {
    state.gridErr = {
      msg: navigator.onLine ? "No se pudo realizar la búsqueda." : "Sin conexión. Revisa tu internet e inténtalo de nuevo.",
      retry: () => doSearch(state.searchQuery),
    };
  }
  renderAll();
  enrichMissingPosters(groups.movie, "movie");
  enrichMissingPosters(groups.tv, "series");
}

// Búsquedas sin póster: pedir el meta individual y, si tampoco trae, RPDB
export async function enrichMissingPosters(items, typeStr) {
  for (const it of items) {
    if (it.poster) continue;
    const id = it.imdbId;
    try {
      const res = await fetchJson(`${META_BASE}/meta/${typeStr}/${id}.json`, 6000);
      const p = cleanImg(res?.meta?.poster || res?.meta?.background || "");
      if (p) { it.poster = p; updateCardPoster(id, p); continue; }
    } catch {}
    if (id?.indexOf("tt") === 0) { it.poster = RPDB_POSTER(id); updateCardPoster(id, it.poster); }
  }
}

export function updateCardPoster(imdbId, poster) {
  document.querySelectorAll(`.card[data-id="${CSS.escape(imdbId)}"]`).forEach((card) => {
    const img = card.querySelector("img");
    if (img) img.src = posterSized(poster, "w342");
  });
}

// ============ BUSCADOR: HISTORIAL Y SUGERENCIAS EN VIVO ============
export function closeSuggestions() { $("searchHistory").classList.remove("open"); }

export function renderSearchHistoryDropdown() {
  const box = $("searchHistory");
  const q = norm($("searchInput").value.trim());
  const matches = searchHistory.filter((x) => q === "" || norm(x).includes(q));
  if (!matches.length) { box.classList.remove("open"); return; }
  box.innerHTML = "";
  for (const x of matches.slice(0, 8)) {
    const item = document.createElement("button");
    item.className = "search-history-item";
    item.textContent = x;
    item.addEventListener("mousedown", (e) => e.preventDefault()); // no quitar el foco del campo
    item.addEventListener("click", () => {
      $("searchInput").value = x;
      $("searchBox").classList.add("has-text");
      doSearch(x);
    });
    box.appendChild(item);
  }
  box.classList.add("open");
}

export let suggSeq = 0;

export async function showSuggestions(q) {
  const seq = ++suggSeq;
  const box = $("searchHistory");
  if (!box.classList.contains("open")) {
    box.innerHTML = '<div class="sugg-empty">Buscando…</div>';
    box.classList.add("open");
  }
  const groups = await searchAll(q);
  if (seq !== suggSeq || $("searchInput").value.trim() !== q) return; // ya escribió otra cosa
  box.innerHTML = "";
  const kinds = { movie: "Película", tv: "Serie", anime: "Anime" };
  const picks = [];
  for (const t of ["movie", "tv", "anime"]) (groups[t] || []).slice(0, 3).forEach((it) => picks.push(it));
  if (!picks.length) {
    const empty = document.createElement("div");
    empty.className = "sugg-empty";
    empty.textContent = groups.failed ? "No se pudo buscar. Revisa tu conexión." : "Sin coincidencias.";
    box.appendChild(empty);
  }
  for (const it of picks) {
    const b = document.createElement("button");
    b.className = "sugg-item";
    const thumb = posterSized(it.poster, "w92");
    const meta = [it.year && it.year !== "N/A" ? it.year : "", kinds[it.type]].filter(Boolean).join(" · ");
    b.innerHTML = (thumb ? `<img class="sugg-thumb" alt="" loading="lazy" src="${escapeHtml(thumb)}">` : '<span class="sugg-thumb"></span>')
      + `<span class="sugg-text"><span class="sugg-title">${escapeHtml(it.title)}</span><span class="sugg-meta">${escapeHtml(meta)}</span></span>`;
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => {
      addSearchHistory(q);
      closeSuggestions();
      $("searchInput").blur();
      openDetail(it);
    });
    box.appendChild(b);
  }
  if (!groups.failed) {
    const all = document.createElement("button");
    all.className = "sugg-all";
    all.textContent = `Ver todos los resultados para “${q}”`;
    all.addEventListener("mousedown", (e) => e.preventDefault());
    all.addEventListener("click", () => doSearch(q));
    box.appendChild(all);
  }
  box.classList.add("open");
}

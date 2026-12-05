/* Catálogos y metadatos: populares, filas temáticas, anime de Vimeus y meta del addon. */
import { onTabDataChanged, renderAll, renderGrid, renderRows } from "./browse.js";
import { updateCardYear } from "./cards.js";
import { CACHE_MAX_AGE, CINEMETA, META_BASE } from "./config.js";
import { searchAnimeLocal } from "./search.js";
import { isSearching, state, store } from "./state.js";
import { cleanImg, cleanYear, fetchJson, metaToItem } from "./util.js";

// ============ CATÁLOGOS: POPULARES ============
export async function fetchTrending(typeStr) {
  const key = typeStr === "movie" ? "movie" : "tv";
  const cached = store.get("trending_" + key, null);
  if (cached && cached.items?.length && Date.now() - cached.lastFetch < CACHE_MAX_AGE) {
    state.trending[key] = cached.items;
    onTabDataChanged(key);
    return;
  }
  let metas = null;
  try {
    const res = await fetchJson(`${META_BASE}/catalog/${typeStr}/tmdb.top.json`);
    if (res?.metas?.length) metas = res.metas;
  } catch {}
  if (!metas) {
    try {
      const res = await fetchJson(`${CINEMETA}/catalog/${typeStr}/top.json`);
      if (res?.metas?.length) metas = res.metas;
    } catch {}
  }
  if (!metas) {
    if (cached?.items?.length) { state.trending[key] = cached.items; onTabDataChanged(key); return; }
    if (state.mediaType === key) {
      state.loading = false;
      state.gridErr = { msg: navigator.onLine ? "No se pudieron cargar los títulos." : "Sin conexión. Revisa tu internet e inténtalo de nuevo.", retry: () => { state.loading = true; renderAll(); fetchTrending(typeStr); } };
      renderAll();
    }
    return;
  }
  const items = metas.filter((m) => (m.imdb_id || m.id) && m.poster).map((m) => metaToItem(m, key));
  state.trending[key] = items;
  store.set("trending_" + key, { lastFetch: Date.now(), items });
  onTabDataChanged(key);
}

// ============ FILAS TEMÁTICAS (Tendencias / Recién agregadas) ============
// Mismos catálogos del addon: tmdb.trending y tmdb.latest (formato de tmdb.top)
export async function fetchExtraRows(typeStr) {
  const key = typeStr === "movie" ? "movie" : "tv";
  for (const catalog of ["trending", "latest"]) {
    const cacheKey = `row_${catalog}_${key}`;
    const cached = store.get(cacheKey, null);
    if (cached?.items?.length && Date.now() - cached.lastFetch < CACHE_MAX_AGE) {
      state.extraRows[key][catalog] = cached.items;
      if (state.mediaType === key) renderRows();
      continue;
    }
    try {
      const res = await fetchJson(`${META_BASE}/catalog/${typeStr}/tmdb.${catalog}.json`);
      const metas = res?.metas || [];
      const items = metas.filter((m) => (m.imdb_id || m.id) && m.poster).slice(0, 20).map((m) => metaToItem(m, key));
      if (items.length) {
        state.extraRows[key][catalog] = items;
        store.set(cacheKey, { lastFetch: Date.now(), items });
        if (state.mediaType === key) renderRows();
      }
    } catch {}
  }
}

// ============ CATÁLOGO DE ANIME (Vimeus) ============
// ~1000 animes; la búsqueda de anime filtra esto localmente (no hay endpoint de búsqueda).
export async function fetchAnimeCatalog() {
  const cached = store.get("anime_catalog", null);
  if (cached?.items?.length) {
    state.rawAnimeCatalog = applyAnimeMeta(cached.items);
    applyAnimeTrending();
    if (Date.now() - cached.lastFetch < CACHE_MAX_AGE) return;
  }
  let items = [];
  try {
    // El proxy serverless (api/anime.js) pide todas las páginas en paralelo con la key del servidor
    const res = await fetchJson("/api/anime", 30000);
    for (const r of res?.items || []) {
      items.push({
        imdbId: r.i?.indexOf("tt") === 0 ? r.i : "tmdb:" + r.t,
        title: r.n || "Desconocido",
        poster: r.p ? "https://image.tmdb.org/t/p/w342" + r.p : "",
        backdrop: r.b ? "https://image.tmdb.org/t/p/w780" + r.b : "",
        description: "", type: "anime", year: "N/A", rating: 0,
      });
    }
  } catch {}
  if (items.length) {
    store.set("anime_catalog", { lastFetch: Date.now(), items });
    state.rawAnimeCatalog = applyAnimeMeta(items);
    applyAnimeTrending();
  } else if (!state.rawAnimeCatalog.length && state.mediaType === "anime") {
    state.loading = false;
    state.gridErr = { msg: "No se pudo cargar el catálogo de anime. Si eres el administrador, revisa VIMEUS_API_KEY en Vercel.", retry: () => { state.loading = true; renderAll(); fetchAnimeCatalog(); } };
    renderAll();
  }
}

// El catálogo de Vimeus no trae año/puntaje/sinopsis: se piden al addon de forma
// perezosa (solo lo que se ve en pantalla) y se guardan para siempre.
export let animeMeta = store.get("anime_meta", {});
 // { id: { year, rating, description } }
export function applyAnimeMeta(items) {
  for (const it of items) {
    const m = animeMeta[it.imdbId];
    if (m) { it.year = m.year; it.rating = m.rating; it.description = m.description; }
  }
  return items;
}

export let enrichRunning = false;

export async function enrichAnimeVisible(items) {
  if (enrichRunning) return;
  const todo = items.filter((it) => it.type === "anime" && !animeMeta[it.imdbId]).slice(0, 60);
  if (!todo.length) return;
  enrichRunning = true;
  let idx = 0, done = 0;
  const worker = async () => {
    while (idx < todo.length) {
      const it = todo[idx++];
      const meta = await fetchMeta("series", it.imdbId);
      animeMeta[it.imdbId] = {
        year: cleanYear(meta?.releaseInfo || meta?.year),
        rating: parseFloat(meta?.imdbRating) || 0,
        description: meta?.description || meta?.synopsis || "",
      };
      Object.assign(it, animeMeta[it.imdbId]);
      updateCardYear(it.imdbId, it.year);
      done++;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  enrichRunning = false;
  store.set("anime_meta", animeMeta);
  if (done && state.mediaType === "anime" && /Año|Puntaje/.test(state.sortMode)) renderGrid();
}

export function applyAnimeTrending() {
  state.trending.anime = state.rawAnimeCatalog.slice(0, 60);
  onTabDataChanged("anime");
  // Si hay una búsqueda activa, el catálogo local de anime acaba de llegar
  if (isSearching() && state.searchGroups) {
    state.searchGroups.anime = searchAnimeLocal(state.searchQuery);
    renderGrid();
  }
}

// ============ META / DETALLE ============
export const metaCache = new Map();

export async function fetchMeta(metaType, id) {
  const ck = metaType + "|" + id;
  if (metaCache.has(ck)) return metaCache.get(ck);
  let found = null;
  try {
    const res = await fetchJson(`${META_BASE}/meta/${metaType}/${id}.json`);
    if (res?.meta) found = res.meta;
  } catch {}
  if (!found && id.indexOf("tt") === 0) {
    try {
      const res = await fetchJson(`${CINEMETA}/meta/${metaType}/${id}.json`);
      if (res?.meta) found = res.meta;
    } catch {}
  }
  if (found) metaCache.set(ck, found); // los fallos no se cachean
  return found;
}

// videos[] del meta → { temporada: [episodios] }
export function buildSeasonsMap(videos) {
  const map = {};
  for (const v of videos || []) {
    if (v.season === 0 || v.season == null) continue;
    let epTitle = v.name || v.title || null;
    if (epTitle && /^(episode\s*\d+|episodio\s*\d+|s\d+e\d+|ep\.?\s*\d+)$/i.test(epTitle.trim())) epTitle = null;
    (map[v.season] ||= []).push({
      ep: v.episode,
      title: epTitle || "Episodio " + v.episode,
      thumb: cleanImg(v.thumbnail || ""),
      overview: v.overview || v.description || "",
      runtime: parseInt(v.runtime) || 0,
    });
  }
  for (const k of Object.keys(map)) map[k].sort((a, b) => a.ep - b.ep);
  return map;
}

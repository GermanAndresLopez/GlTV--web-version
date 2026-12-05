/* Estado global de la app y persistencia en localStorage (Mi lista, historial, vistos, ajustes). */
import { renderRows } from "./browse.js";
import { updateFavButtons } from "./cards.js";
import { loadRecommendations } from "./reco.js";
import { haptic } from "./util.js";

// ============ ESTADO ============
export const state = {
  mediaType: "movie",          // movie | tv | anime
  trending: { movie: [], tv: [], anime: [] },
  extraRows: {                 // filas Tendencias / Recién agregadas (solo movie/tv)
    movie: { trending: [], latest: [] },
    tv: { trending: [], latest: [] },
    anime: { trending: [], latest: [] },
  },
  rawAnimeCatalog: [],
  reco: { movie: [], tv: [], anime: [] }, // "Recomendados para ti"
  recoLoading: { movie: false, tv: false, anime: false },
  heroIndex: 0,
  selectedGenre: "",
  selectedGenreLabel: "",
  decade: "",
  feed: { extra: [], skip: 0, hasMore: true, loading: false, error: false, dry: 0, seq: 0 },
  gridErr: null,               // { msg, retry } → bloque de error con botón Reintentar
  searchQuery: "",
  searchGroups: null,          // { movie: [], tv: [], anime: [], failed } (null = cargando)
  searchSeq: 0,
  sortMode: "Por defecto",
  detail: null,                // { imdbId, tmdbId, title, poster, backdrop, description, type, year, rating, seasonsMap, season }
  pendingMedia: null,          // { type, imdbId, tmdbId, title, poster, season, ep, description }
  chosenSource: -1,
  loading: false,
};

export const isBrowsing = () => state.selectedGenre !== "" || state.decade !== "";

export const isSearching = () => state.searchQuery.trim() !== "";

// ============ PERSISTENCIA (localStorage ≈ los JSON del widget) ============
export const store = {
  get(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem("gltv_" + key)); return v ?? fallback; }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("gltv_" + key, JSON.stringify(value)); } catch {}
  },
};

export let favorites = store.get("favorites", []);
          // [{imdbId,title,poster,type}]
export let watchHistory = store.get("watch_history", []);
   // [{imdbId,title,poster,type}] máx 15
export let searchHistory = store.get("search_history", []);
 // [query] máx 10
export let sourcePrefs = store.get("source_prefs", {});
     // { imdbId: serverName }
export let watched = store.get("watched", {});
              // { imdbId: ["1:1", "1:2"] } episodios vistos
export let settings = { defaultServer: "", autoNext: true, ...store.get("settings", {}) };

export const saveSettings = () => store.set("settings", settings);

export const watchKey = (s, e) => s + ":" + e;

export const isWatched = (id, s, e) => !!watched[id]?.includes(watchKey(s, e));

export function setWatched(id, s, e, on) {
  const list = (watched[id] ||= []);
  const k = watchKey(s, e);
  const i = list.indexOf(k);
  if (on && i < 0) list.push(k);
  if (!on && i >= 0) list.splice(i, 1);
  if (!list.length) delete watched[id];
  // Tope de títulos para no crecer sin límite (se descartan los más antiguos)
  const ids = Object.keys(watched);
  if (ids.length > 200) ids.slice(0, ids.length - 200).forEach((x) => delete watched[x]);
  store.set("watched", watched);
}

export function saveFavorites() { store.set("favorites", favorites); }

export function saveWatchHistory() { store.set("watch_history", watchHistory); }
 // incluye season/ep/progress
export function saveSearchHistory() { store.set("search_history", searchHistory); }

export const isFavorite = (id) => favorites.some((f) => f.imdbId === id);

export function toggleFavorite(item) {
  if (!item.imdbId) return;
  const i = favorites.findIndex((f) => f.imdbId === item.imdbId);
  if (i >= 0) favorites.splice(i, 1);
  else {
    haptic(14);
    favorites.unshift({ imdbId: item.imdbId, title: item.title || "", poster: item.poster || "", type: item.type || "movie" });
  }
  saveFavorites();
  renderRows();
  updateFavButtons();
  loadRecommendations();
}

export function addToWatchHistory(item) {
  const prev = watchHistory.find((h) => h.imdbId === item.imdbId);
  watchHistory = watchHistory.filter((h) => h.imdbId !== item.imdbId);
  const entry = {
    imdbId: item.imdbId, title: item.title, poster: item.poster, type: item.type,
    season: item.season || 0, ep: item.ep || 0,
  };
  // Mismo episodio que la última vez → conservar el progreso guardado
  if (prev && prev.season === entry.season && prev.ep === entry.ep) {
    entry.progress = prev.progress || 0;
    entry.position = prev.position || 0;
    entry.duration = prev.duration || 0;
    entry.thumb = prev.thumb;
    entry.thumbFor = prev.thumbFor;
  }
  watchHistory.unshift(entry);
  if (watchHistory.length > 15) watchHistory.length = 15;
  saveWatchHistory();
  renderRows();
}

// Progreso reportado por el reproductor (postMessage) → entrada del historial
export function updateWatchProgress(imdbId, position, duration) {
  const h = watchHistory.find((x) => x.imdbId === imdbId);
  if (!h || !duration) return;
  h.position = Math.floor(position);
  h.duration = Math.floor(duration);
  h.progress = Math.min(100, Math.round((position / duration) * 100));
  saveWatchHistory();
  if (h.progress >= 90 && h.season > 0 && !isWatched(imdbId, h.season, h.ep)) setWatched(imdbId, h.season, h.ep, true);
  // Refresca solo la barrita de la tarjeta, sin re-render completo
  document.querySelectorAll(`.card[data-id="${CSS.escape(imdbId)}"] .card-progress > span`)
    .forEach((bar) => { bar.style.width = h.progress + "%"; });
}

// Vaciar listas (las reasigna el módulo dueño; los importadores no pueden)
export function clearFavorites() { favorites = []; saveFavorites(); }

export function clearWatchHistory() { watchHistory = []; saveWatchHistory(); }

export function clearSearchHistory() { searchHistory = []; saveSearchHistory(); }

export function addSearchHistory(q) {
  q = q.trim();
  if (!q) return;
  searchHistory = searchHistory.filter((s) => s.toLowerCase() !== q.toLowerCase());
  searchHistory.unshift(q);
  if (searchHistory.length > 10) searchHistory.length = 10;
  saveSearchHistory();
}

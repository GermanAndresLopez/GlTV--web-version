/* ==========================================================================
   GlTV Web — port del widget MovieWidget.qml (Quickshell) a página responsive.
   Mismo contrato de datos: addon TMDB de Stremio (es-MX) + Cinemeta fallback,
   catálogo de anime de Vimeus, géneros de anime vía Kitsu, 11 servidores embed.
   Persistencia: localStorage (mismos esquemas que los JSON del widget).
   ========================================================================== */

"use strict";

// ============ CONFIG ============
const META_BASE = "https://tmdb.elfhosted.com/es-MX";
const CINEMETA = "https://v3-cinemeta.strem.io";
const KITSU_BASE = "https://anime-kitsu.strem.fun";
const VIMEUS_VIEW_KEY = "5fmzncjtj3tUi0wzhMbDMaJwIgiccypB79VCtaOsg48";
// La API key de Vimeus vive en el servidor (api/anime.js, env VIMEUS_API_KEY)
// Personalización del reproductor configurada en el panel de Vimeus
const VIMEUS_PLAYER_OPTS = "title=GlTV&theme=cosmic&loader=v2&font=v2&overlay=v2&selector=v3&playUI=v3&epanel=v3&splash=v3&autoplay=1";
const RPDB_POSTER = (tt) => `https://api.ratingposterdb.com/imdb/poster-default/${tt}.jpg`;
const CACHE_MAX_AGE = 12 * 60 * 60 * 1000; // 12 h, igual que el widget

// idKind: "tmdb" (id numérico) o "imdb" (tt...).
// lang: "latino" = verificado (Vimeus sirve audio latino); "multi" = el reproductor
// ofrece varios idiomas pero no está verificado que haya latino para cada título.
// urlAnime solo existe en Vimeus; el resto reproduce anime con su URL de series.
const SERVERS = [
  { name: "Vimeus",    lang: "latino",  idKind: "tmdb",
    urlMovie: `https://vimeus.net/e/movie?tmdb={id}&view_key=${VIMEUS_VIEW_KEY}&${VIMEUS_PLAYER_OPTS}`,
    urlTv:    `https://vimeus.net/e/serie?tmdb={id}&se={s}&ep={e}&view_key=${VIMEUS_VIEW_KEY}&${VIMEUS_PLAYER_OPTS}`,
    urlAnime: `https://vimeus.net/e/anime?tmdb={id}&se={s}&ep={e}&view_key=${VIMEUS_VIEW_KEY}&${VIMEUS_PLAYER_OPTS}` },
  { name: "Videasy",   lang: "multi", startParam: "progress",  idKind: "tmdb",
    urlMovie: "https://player.videasy.net/movie/{id}?progress=true",
    urlTv:    "https://player.videasy.net/tv/{id}/{s}/{e}?progress=true" },
  { name: "VidFast",   lang: "multi", startParam: "startAt",  idKind: "tmdb",
    urlMovie: "https://vidfast.pro/movie/{id}?autoPlay=true",
    urlTv:    "https://vidfast.pro/tv/{id}/{s}/{e}?autoPlay=true" },
  { name: "111Movies", lang: "", idKind: "tmdb",
    urlMovie: "https://111movies.com/movie/{id}",
    urlTv:    "https://111movies.com/tv/{id}/{s}/{e}" },
  { name: "VidLink",   lang: "", startParam: "startAt", idKind: "tmdb",
    urlMovie: "https://vidlink.pro/movie/{id}?autoplay=1",
    urlTv:    "https://vidlink.pro/tv/{id}/{s}/{e}?autoplay=1" },
  { name: "RiveStream", lang: "", idKind: "tmdb",
    urlMovie: "https://rivestream.app/embed?type=movie&id={id}",
    urlTv:    "https://rivestream.app/embed?type=tv&id={id}&season={s}&episode={e}" },
  { name: "VidSrc.cc", lang: "", idKind: "imdb",
    urlMovie: "https://vidsrc.cc/v2/embed/movie/{id}?autoPlay=true",
    urlTv:    "https://vidsrc.cc/v2/embed/tv/{id}/{s}/{e}?autoPlay=true" },
  { name: "VidSrc.net", lang: "", idKind: "imdb",
    urlMovie: "https://vidsrc.net/embed/movie/{id}?ds_lang=es",
    urlTv:    "https://vidsrc.net/embed/tv/{id}/{s}/{e}?ds_lang=es" },
  { name: "Embed.su",  lang: "", idKind: "imdb",
    urlMovie: "https://embed.su/embed/movie/{id}",
    urlTv:    "https://embed.su/embed/tv/{id}/{s}/{e}" },
  { name: "2Embed",    lang: "", idKind: "imdb",
    urlMovie: "https://www.2embed.cc/embed/{id}",
    urlTv:    "https://www.2embed.cc/embedtv/{id}&s={s}&e={e}" },
  { name: "AutoEmbed", lang: "", idKind: "imdb",
    urlMovie: "https://autoembed.to/movie/imdb/{id}",
    urlTv:    "https://autoembed.to/tv/imdb/{id}-{s}-{e}" },
];

const MOVIE_GENRES = ["Acción","Animación","Aventura","Bélica","Ciencia ficción","Comedia","Crimen","Documental","Drama","Familia","Fantasía","Historia","Misterio","Música","Romance","Suspense","Terror","Western"];
const TV_GENRES = ["Action & Adventure","Animación","Comedia","Crimen","Documental","Drama","Familia","Kids","Misterio","Reality","Sci-Fi & Fantasy","Soap","War & Politics","Western"];
const ANIME_GENRES = [
  { label: "Acción", value: "Action" }, { label: "Aventura", value: "Adventure" },
  { label: "Comedia", value: "Comedy" }, { label: "Drama", value: "Drama" },
  { label: "Ciencia ficción", value: "Sci-Fi" }, { label: "Fantasía", value: "Fantasy" },
  { label: "Romance", value: "Romance" }, { label: "Misterio", value: "Mystery" },
  { label: "Sobrenatural", value: "Supernatural" }, { label: "Deportes", value: "Sports" },
  { label: "Terror", value: "Horror" }, { label: "Psicológico", value: "Psychological" },
  { label: "Thriller", value: "Thriller" }, { label: "Recuentos de la vida", value: "Slice of Life" },
  { label: "Escolar", value: "School" }, { label: "Artes marciales", value: "Martial Arts" },
  { label: "Histórico", value: "Historical" },
];

// ============ ESTADO ============
const state = {
  mediaType: "movie",          // movie | tv | anime
  trending: { movie: [], tv: [], anime: [] },
  extraRows: {                 // filas Tendencias / Recién agregadas (solo movie/tv)
    movie: { trending: [], latest: [] },
    tv: { trending: [], latest: [] },
    anime: { trending: [], latest: [] },
  },
  rawAnimeCatalog: [],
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

const isBrowsing = () => state.selectedGenre !== "" || state.decade !== "";
const isSearching = () => state.searchQuery.trim() !== "";

// ============ PERSISTENCIA (localStorage ≈ los JSON del widget) ============
const store = {
  get(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem("gltv_" + key)); return v ?? fallback; }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("gltv_" + key, JSON.stringify(value)); } catch {}
  },
};

let favorites = store.get("favorites", []);          // [{imdbId,title,poster,type}]
let watchHistory = store.get("watch_history", []);   // [{imdbId,title,poster,type}] máx 15
let searchHistory = store.get("search_history", []); // [query] máx 10
let sourcePrefs = store.get("source_prefs", {});     // { imdbId: serverName }
let watched = store.get("watched", {});              // { imdbId: ["1:1", "1:2"] } episodios vistos
let settings = { defaultServer: "", autoNext: true, ...store.get("settings", {}) };
const saveSettings = () => store.set("settings", settings);

const watchKey = (s, e) => s + ":" + e;
const isWatched = (id, s, e) => !!watched[id]?.includes(watchKey(s, e));
function setWatched(id, s, e, on) {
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

function saveFavorites() { store.set("favorites", favorites); }
function saveWatchHistory() { store.set("watch_history", watchHistory); } // incluye season/ep/progress
function saveSearchHistory() { store.set("search_history", searchHistory); }

const isFavorite = (id) => favorites.some((f) => f.imdbId === id);

function toggleFavorite(item) {
  if (!item.imdbId) return;
  const i = favorites.findIndex((f) => f.imdbId === item.imdbId);
  if (i >= 0) favorites.splice(i, 1);
  else favorites.unshift({ imdbId: item.imdbId, title: item.title || "", poster: item.poster || "", type: item.type || "movie" });
  saveFavorites();
  renderRows();
  updateFavButtons();
}

function addToWatchHistory(item) {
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
  }
  watchHistory.unshift(entry);
  if (watchHistory.length > 15) watchHistory.length = 15;
  saveWatchHistory();
  renderRows();
}

// Progreso reportado por el reproductor (postMessage) → entrada del historial
function updateWatchProgress(imdbId, position, duration) {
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

function addSearchHistory(q) {
  q = q.trim();
  if (!q) return;
  searchHistory = searchHistory.filter((s) => s.toLowerCase() !== q.toLowerCase());
  searchHistory.unshift(q);
  if (searchHistory.length > 10) searchHistory.length = 10;
  saveSearchHistory();
}

// ============ HELPERS ============
const $ = (id) => document.getElementById(id);
const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Sin tildes y en minúsculas: "pokémon" encuentra "Pokemon"
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0"), ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Añade o reemplaza ?clave=valor en una URL
function withParam(url, key, value) {
  const re = new RegExp("([?&])" + key + "=[^&]*");
  if (re.test(url)) return url.replace(re, `$1${key}=${value}`);
  return url + (url.includes("?") ? "&" : "?") + `${key}=${value}`;
}

function showToast(msg, ms = 3200) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  $("toasts").appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// Texto para lectores de pantalla (región aria-live)
function announce(msg) { const el = $("srStatus"); if (el.textContent !== msg) el.textContent = msg; }

async function fetchJson(url, timeoutMs = 10000, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

// El addon concatena "null" cuando TMDB no tiene imagen → tratar como vacía
function cleanImg(url) {
  if (!url || url.slice(-4) === "null") return "";
  return url;
}

function posterSized(url, size) {
  if (!url) return "";
  if (url.includes("image.tmdb.org")) return url.replace(/\/t\/p\/(w\d+|original)\//, `/t/p/${size}/`);
  return url;
}

function cleanYear(v) {
  return String(v || "N/A").replace(/[-–].*$/, "");
}

function metaToItem(m, type) {
  return {
    imdbId: m.imdb_id || m.id,
    title: m.name || "Desconocido",
    poster: cleanImg(m.poster || m.background || m.logo || ""),
    backdrop: cleanImg(m.background || ""),
    description: m.description || "",
    type,
    year: cleanYear(m.releaseInfo || m.year),
    rating: parseFloat(m.imdbRating) || 0,
  };
}

function sortItems(items) {
  const mode = state.sortMode;
  const yr = (it) => parseInt(it.year) || 0;
  const ti = (it) => (it.title || "").toString();
  const ra = (it) => parseFloat(it.rating) || 0;
  const arr = items.slice();
  if (mode === "Año (recientes)") arr.sort((a, b) => yr(b) - yr(a));
  else if (mode === "Año (antiguas)") arr.sort((a, b) => yr(a) - yr(b));
  else if (mode === "Título (A-Z)") arr.sort((a, b) => ti(a).localeCompare(ti(b)));
  else if (mode === "Título (Z-A)") arr.sort((a, b) => ti(b).localeCompare(ti(a)));
  else if (mode === "Puntaje (mejor)") arr.sort((a, b) => ra(b) - ra(a));
  else if (mode === "Puntaje (peor)") arr.sort((a, b) => ra(a) - ra(b));
  return arr;
}

// ============ CATÁLOGOS: POPULARES ============
async function fetchTrending(typeStr) {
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
async function fetchExtraRows(typeStr) {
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
async function fetchAnimeCatalog() {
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
let animeMeta = store.get("anime_meta", {}); // { id: { year, rating, description } }
function applyAnimeMeta(items) {
  for (const it of items) {
    const m = animeMeta[it.imdbId];
    if (m) { it.year = m.year; it.rating = m.rating; it.description = m.description; }
  }
  return items;
}
let enrichRunning = false;
async function enrichAnimeVisible(items) {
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
      done++;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  enrichRunning = false;
  store.set("anime_meta", animeMeta);
  if (done && state.mediaType === "anime" && /Año|Puntaje/.test(state.sortMode)) renderGrid();
}

function applyAnimeTrending() {
  state.trending.anime = state.rawAnimeCatalog.slice(0, 60);
  onTabDataChanged("anime");
  // Si hay una búsqueda activa, el catálogo local de anime acaba de llegar
  if (isSearching() && state.searchGroups) {
    state.searchGroups.anime = searchAnimeLocal(state.searchQuery);
    renderGrid();
  }
}

function onTabDataChanged(key) {
  if (state.mediaType !== key) return;
  state.gridErr = null;
  renderHero();
  if (!isSearching()) { state.loading = false; renderGrid(); }
}

// ============ FEED (scroll infinito) ============
// Lo que muestra el grid = base (populares ya cargados) + extra (páginas que se van
// pidiendo al llegar al final). Con género elegido la base está vacía.
const FEED_PAGE_LOCAL = 60;   // anime sin género: porciones del catálogo local
const FEED_MAX_SKIP = 600;    // tope de seguridad para no pedir sin fin

function feedBase() {
  if (state.selectedGenre !== "") return [];
  if (state.mediaType === "anime") return state.rawAnimeCatalog.slice(0, FEED_PAGE_LOCAL);
  return state.trending[state.mediaType];
}
const feedItems = () => feedBase().concat(state.feed.extra);

function resetFeed() {
  state.feed = { extra: [], skip: 0, hasMore: true, loading: false, error: false, dry: 0, seq: state.feed.seq + 1 };
}

function feedCanLoadMore() {
  const f = state.feed;
  if (isSearching() || f.error) return false;
  if (state.mediaType === "anime" && state.selectedGenre === "") {
    return FEED_PAGE_LOCAL + f.extra.length < state.rawAnimeCatalog.length;
  }
  return f.hasMore;
}

async function loadMore() {
  const f = state.feed;
  if (f.loading || !feedCanLoadMore()) return;
  const mt = state.mediaType, genre = state.selectedGenre;

  // Anime sin género: se pagina localmente el catálogo de Vimeus
  if (mt === "anime" && genre === "") {
    const start = FEED_PAGE_LOCAL + f.extra.length;
    f.extra.push(...state.rawAnimeCatalog.slice(start, start + FEED_PAGE_LOCAL));
    renderGrid();
    return;
  }
  // Populares: esperar a que llegue la primera página antes de pedir las siguientes
  if (genre === "" && feedBase().length === 0) return;

  const seq = f.seq;
  const skip = f.skip || (genre === "" ? feedBase().length : 0);
  let url;
  if (mt === "anime") {
    url = `${KITSU_BASE}/catalog/anime/kitsu-anime-popular/genre=${encodeURIComponent(genre)}`
      + (skip > 0 ? `&skip=${skip}` : "") + ".json";
  } else {
    const extras = [];
    if (genre !== "") extras.push("genre=" + encodeURIComponent(genre));
    if (skip > 0) extras.push("skip=" + skip);
    url = `${META_BASE}/catalog/${mt === "movie" ? "movie" : "series"}/tmdb.top`
      + (extras.length ? "/" + extras.join("&") : "") + ".json";
  }

  f.loading = true;
  f.error = false;
  renderGrid();
  let metas = [], failed = false;
  try {
    const res = await fetchJson(url);
    metas = res?.metas || [];
  } catch { failed = true; }
  if (seq !== state.feed.seq) return; // cambió el género/pestaña mientras tanto
  f.loading = false;
  if (failed) { f.error = true; renderGrid(); return; }

  f.skip = skip + metas.length;
  const seen = new Set(feedItems().map((it) => it.imdbId));
  let added = 0;
  for (const m of metas) {
    const mid = m.imdb_id || m.id;
    // En Kitsu solo sirven entradas con id IMDB (las kitsu: no se pueden reproducir)
    if (mt === "anime" && (!m.imdb_id || m.imdb_id.indexOf("tt") !== 0)) continue;
    if (!mid || seen.has(mid)) continue;
    seen.add(mid);
    f.extra.push({ ...metaToItem(m, mt), imdbId: mid });
    added++;
  }
  // Sin resultados nuevos dos veces seguidas (o tope alcanzado) → no hay más
  f.dry = added === 0 ? f.dry + 1 : 0;
  f.hasMore = metas.length > 0 && f.dry < 2 && f.skip < FEED_MAX_SKIP;
  renderGrid();
}

// Si el final del grid ya está a la vista, pedir la siguiente tanda
function maybeLoadMore() {
  if (!feedCanLoadMore() || state.feed.loading) return;
  const s = $("feedSentinel");
  if (!s || s.offsetParent === null) return;
  if (s.getBoundingClientRect().top < window.innerHeight + 700) loadMore();
}

// ============ BÚSQUEDA (películas + series + anime a la vez) ============
async function searchCatalog(q, kind) {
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

function searchAnimeLocal(q) {
  const nq = norm(q);
  return state.rawAnimeCatalog.filter((a) => norm(a.title).includes(nq));
}

const searchCache = new Map(); // norm(q) -> { at, groups }
async function searchAll(q) {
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

async function doSearch(query) {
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
async function enrichMissingPosters(items, typeStr) {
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

function updateCardPoster(imdbId, poster) {
  document.querySelectorAll(`.card[data-id="${CSS.escape(imdbId)}"]`).forEach((card) => {
    const img = card.querySelector("img");
    if (img) img.src = posterSized(poster, "w342");
  });
}

// ============ META / DETALLE ============
const metaCache = new Map();
async function fetchMeta(metaType, id) {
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
function buildSeasonsMap(videos) {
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

let pushedDetailHash = false;

async function openDetail(item) {
  const kind = item.type === "series" ? "tv" : item.type;
  state.detail = { ...item, type: kind, seasonsMap: null, season: 1, metaFailed: false };
  $("similarSection").hidden = true;
  renderDetail();
  $("detailOverlay").hidden = false;
  $("detailOverlay").scrollTop = 0;
  document.body.style.overflow = "hidden";

  // URL con hash: permite compartir el título y que "atrás" cierre el detalle
  const targetHash = "#/t/" + kind + "/" + encodeURIComponent(item.imdbId);
  if (location.hash !== targetHash) { pushedDetailHash = true; location.hash = targetHash; }

  loadDetailMeta();
}

async function loadDetailMeta() {
  const d0 = state.detail;
  if (!d0) return;
  const kind = d0.type, id = d0.imdbId;
  const metaType = kind === "movie" ? "movie" : "series";
  d0.metaFailed = false;
  $("episodesSpinner").hidden = kind === "movie";
  const meta = await fetchMeta(metaType, id);
  if (!state.detail || state.detail.imdbId !== id) return;
  $("episodesSpinner").hidden = true;
  if (!meta) { state.detail.metaFailed = true; renderDetail(); return; }

  const d = state.detail;
  if (meta.imdb_id) d.imdbId = meta.imdb_id;
  if (meta.id?.indexOf("tmdb:") === 0) d.tmdbId = meta.id.substring(5);
  d.title = d.title || meta.name || "";
  d.description = d.description || meta.description || meta.synopsis || "";
  d.poster = d.poster || cleanImg(meta.poster || "");
  d.backdrop = cleanImg(meta.background || "") || d.backdrop || "";
  if (!d.year || d.year === "N/A") d.year = cleanYear(meta.releaseInfo || meta.year);
  if (!d.rating) d.rating = parseFloat(meta.imdbRating) || 0;
  // Ficha rica: el meta del addon trae género, duración, reparto, director y tráiler
  d.genres = meta.genres || meta.genre || [];
  d.runtime = meta.runtime || "";
  d.cast = (meta.cast || []).slice(0, 6);
  d.director = meta.director || [];
  d.trailerYt = (meta.trailers || []).find((t) => t.source)?.source || meta.trailerStreams?.[0]?.ytId || "";

  if (d.type !== "movie") {
    const map = buildSeasonsMap(meta.videos);
    const seasons = Object.keys(map).map(Number).sort((a, b) => a - b);
    if (seasons.length === 0 && d.type === "anime") {
      // Película de anime (sin episodios): se reproduce directo como película
      d.type = "movie";
    } else if (seasons.length > 0) {
      d.seasonsMap = map;
      // Abrir en la temporada que estabas viendo, si la hay
      const last = watchHistory.find((h) => h.imdbId === d.imdbId);
      d.season = last && map[last.season] ? last.season : seasons[0];
    }
  }
  renderDetail();
  fetchSimilar(d);
}

// Abrir desde la URL (#/t/{kind}/{id}): el título/póster los completa el meta
function openDetailById(kind, id) {
  openDetail({ imdbId: id, title: "", poster: "", type: kind });
}

function closeDetail(fromHash = false) {
  state.detail = null;
  $("detailOverlay").hidden = true;
  if ($("sourceOverlay").hidden && $("playerOverlay").hidden) document.body.style.overflow = "";
  if (!fromHash && location.hash.indexOf("#/t/") === 0) {
    if (pushedDetailHash) { pushedDetailHash = false; history.back(); }
    else history.replaceState(null, "", location.pathname + location.search);
  }
}

// ============ MÁS COMO ESTO ============
// Busca en el catálogo por el primer género del título (Kitsu para anime)
let similarSeq = 0;
async function fetchSimilar(d) {
  const seq = ++similarSeq;
  $("similarSection").hidden = true;
  const genres = d.genres || [];
  if (!genres.length) return;
  let url = null;
  if (d.type === "anime") {
    const g = ANIME_GENRES.find((x) => genres.includes(x.label) || genres.includes(x.value));
    if (g) url = `${KITSU_BASE}/catalog/anime/kitsu-anime-popular/genre=${encodeURIComponent(g.value)}.json`;
  } else {
    url = `${META_BASE}/catalog/${d.type === "movie" ? "movie" : "series"}/tmdb.top/genre=${encodeURIComponent(genres[0])}.json`;
  }
  if (!url) return;
  try {
    const res = await fetchJson(url);
    if (seq !== similarSeq || !state.detail || state.detail.imdbId !== d.imdbId) return;
    const items = (res?.metas || [])
      .filter((m) => (m.imdb_id || m.id) && (m.imdb_id || m.id) !== d.imdbId && m.poster)
      .filter((m) => d.type !== "anime" || (m.imdb_id && m.imdb_id.indexOf("tt") === 0))
      .slice(0, 12)
      .map((m) => metaToItem(m, d.type));
    if (!items.length) return;
    const row = $("similarRow");
    row.innerHTML = "";
    items.forEach((it) => row.appendChild(makeCard(it, { showRating: false })));
    $("similarSection").hidden = false;
  } catch {}
}

// ============ MODAL DE FUENTES ============
function buildSourceUrl(idx, media) {
  const src = SERVERS[idx];
  const id = src.idKind === "tmdb" ? media.tmdbId || "" : media.imdbId || "";
  if (!id || (src.idKind === "imdb" && id.indexOf("tt") !== 0)) return "";
  let tpl;
  if (media.type === "movie") tpl = src.urlMovie;
  else tpl = media.type === "anime" && src.urlAnime ? src.urlAnime : src.urlTv;
  let url = tpl.replace("{id}", id).replace("{s}", media.season).replace("{e}", media.ep);
  // Reanudar: solo los servidores con parámetro de inicio lo entienden
  if (media.startAt > 0 && src.startParam) url = withParam(url, src.startParam, Math.floor(media.startAt));
  return url;
}

// --- Disponibilidad por servidor: /api/check (serverless) consulta cada URL desde el
// servidor y devuelve ok | no | down | unk. "strict" = la comprobación es del título
// (Vimeus, VidLink); si no, solo sabemos que el servidor está en línea.
const checkCache = new Map(); // url -> { at, r }
const CHECK_TTL = 10 * 60 * 1000;

async function checkServers(media) {
  const urls = SERVERS.map((_, i) => buildSourceUrl(i, media));
  const out = new Array(SERVERS.length).fill(null);
  const pending = [];
  urls.forEach((u, i) => {
    if (!u) { out[i] = { s: "skip" }; return; }
    const c = checkCache.get(u);
    if (c && Date.now() - c.at < CHECK_TTL) out[i] = c.r;
    else pending.push(i);
  });
  if (pending.length) {
    try {
      const res = await fetchJson("/api/check", 15000, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urls: pending.map((i) => urls[i]) }),
      });
      pending.forEach((i, k) => {
        const r = res?.results?.[k] || { s: "unk" };
        out[i] = r;
        if (r.s !== "unk") checkCache.set(urls[i], { at: Date.now(), r });
      });
    } catch {
      pending.forEach((i) => { out[i] = { s: "unk" }; }); // sin backend (local) → no concluyente
    }
  }
  return out;
}

// Mejor servidor: preferido del usuario > disponible > desconocido; empata Latino > multi > resto.
// Nunca elige uno confirmado como no disponible mientras exista otra opción.
function pickBestSource(media, statuses, exclude = -1) {
  const pref = sourcePrefs[media.imdbId];
  const rank = (i) => {
    const st = statuses?.[i]?.s;
    if (st === "no" || st === "down" || st === "skip") return 9;
    let r = st === "ok" ? 0 : 1;
    r += SERVERS[i].lang === "latino" ? 0 : SERVERS[i].lang === "multi" ? 0.3 : 0.6;
    if (SERVERS[i].name === pref) r -= 2;
    else if (settings.defaultServer && SERVERS[i].name === settings.defaultServer) r -= 1;
    return r;
  };
  let best = -1;
  SERVERS.forEach((_, i) => {
    if (i === exclude || !buildSourceUrl(i, media)) return;
    if (best < 0 || rank(i) < rank(best)) best = i;
  });
  return best;
}

async function openSourceModal(type, rawId, title, poster, season, ep, description, opts = {}) {
  rawId = rawId || "";
  const media = {
    type,
    imdbId: rawId.indexOf("tt") === 0 ? rawId : "",
    tmdbId: rawId.indexOf("tmdb:") === 0 ? rawId.substring(5) : "",
    title, poster, season: season || 0, ep: ep || 0,
    description: description || "",
    historyKey: rawId, // clave con la que quedó en "Seguir viendo" (puede ser tmdb:...)
  };
  state.pendingMedia = media;
  state.chosenSource = -1;
  state.serverStatus = null;
  state.userPicked = false;
  state.checking = !opts.autoplay; // el modal queda bloqueado hasta terminar la comprobación
  // Mismo episodio a medias → ofrecer continuar en ese minuto (antes de que el historial se reescriba)
  const prev = watchHistory.find((h) => h.imdbId === rawId);
  if (prev && prev.season === media.season && prev.ep === media.ep && prev.position > 30 && prev.progress < 95) {
    media.startAt = prev.position;
  }
  addToWatchHistory({ imdbId: rawId, title, poster, type, season: media.season, ep: media.ep });
  renderSourceModal();
  if (!opts.autoplay) {
    $("sourceOverlay").hidden = false;
    document.body.style.overflow = "hidden";
  }

  // Una sola llamada meta rellena el id que falte (tmdb <-> imdb) y la sinopsis
  if (!media.tmdbId || !media.imdbId || !media.description) {
    const metaType = type === "movie" ? "movie" : "series";
    const metaId = media.tmdbId ? "tmdb:" + media.tmdbId : media.imdbId;
    if (metaId) {
      const meta = await fetchMeta(metaType, metaId);
      if (meta && state.pendingMedia === media) {
        if (meta.imdb_id) media.imdbId = meta.imdb_id;
        if (meta.id?.indexOf("tmdb:") === 0) media.tmdbId = meta.id.substring(5);
        if (!media.description) media.description = meta.description || meta.synopsis || "";
      }
    }
  }
  if (state.pendingMedia !== media) return;

  // Selección provisional (preferido/latino) y comprobación de disponibilidad en paralelo
  state.chosenSource = pickBestSource(media, null);
  if (opts.autoplay) {
    // Siguiente episodio: no esperar la comprobación; mismo servidor si sirve este episodio
    const idx = opts.preferIdx >= 0 && buildSourceUrl(opts.preferIdx, media) ? opts.preferIdx : state.chosenSource;
    state.chosenSource = idx;
    if (idx >= 0) playChosen();
    checkServers(media).then((st) => { if (state.pendingMedia === media) { state.serverStatus = st; renderSourceModal(); } });
    return;
  }
  const statuses = await checkServers(media);
  if (state.pendingMedia !== media) return;
  state.checking = false;
  state.serverStatus = statuses;
  // Si el usuario no eligió a mano (o el provisional resultó caído), re-elegir con los datos reales
  const cur = state.chosenSource;
  const curBad = cur < 0 || ["no", "down"].includes(statuses[cur]?.s);
  if (!state.userPicked || curBad) {
    state.chosenSource = pickBestSource(media, statuses);
  }
  renderSourceModal();
}

function closeSourceModal() {
  state.pendingMedia = null;
  state.chosenSource = -1;
  state.serverStatus = null;
  state.checking = false;
  $("sourceOverlay").hidden = true;
  if ($("detailOverlay").hidden && $("playerOverlay").hidden) document.body.style.overflow = "";
}

function statusBadge(st) {
  if (!st) return "";
  if (st.s === "ok") return st.strict ? `<span class="srv-status ok" title="El servidor tiene este título">✓ disponible</span>`
                                      : `<span class="srv-status ok" title="El servidor responde; no se puede confirmar el título">✓ en línea</span>`;
  if (st.s === "no") return `<span class="srv-status bad" title="El servidor respondió que no tiene este título">✕ no lo tiene</span>`;
  if (st.s === "down") return `<span class="srv-status bad" title="No respondió a tiempo">✕ sin respuesta</span>`;
  return "";
}

function renderSourceModal() {
  const m = state.pendingMedia;
  if (!m) return;
  $("sourceTitle").textContent = m.title;
  $("sourceSub").textContent = m.type === "movie" ? "Película" : `T${m.season} · E${m.ep} · ${m.type === "anime" ? "Anime" : "Serie"}`;
  const checking = !!state.checking;
  // Mientras se comprueba, el modal muestra únicamente el aviso de "Comprobando servidores…"
  $("sourceModal").classList.toggle("checking", checking);
  $("sourceCheck").hidden = !checking;
  $("sourceList").hidden = checking;
  const showResume = !checking && m.startAt > 0;
  $("sourceResume").hidden = !showResume;
  if (showResume) {
    const names = SERVERS.filter((x) => x.startParam).map((x) => x.name).join(", ");
    $("sourceResumeText").textContent = `Continuarás en ${fmtTime(m.startAt)} (servidores compatibles: ${names}).`;
  }
  const list = $("sourceList");
  list.innerHTML = "";
  const preferred = sourcePrefs[m.imdbId];
  SERVERS.forEach((src, i) => {
    const url = buildSourceUrl(i, m);
    const st = state.serverStatus?.[i];
    const btn = document.createElement("button");
    btn.className = "source-item" + (i === state.chosenSource ? " selected" : "")
      + (st && (st.s === "no" || st.s === "down") ? " unavailable" : "");
    btn.disabled = url === "";
    btn.style.opacity = url === "" ? ".35" : "";
    btn.innerHTML = `<span class="num">${i + 1}</span><span>${escapeHtml(src.name)}</span>`
      + (src.lang === "latino" ? `<span class="badge">Latino</span>` : "")
      + (src.lang === "multi" ? `<span class="badge badge-multi" title="Ofrece varios idiomas; no se garantiza español latino en cada título">Multi-idioma</span>` : "")
      + (src.name === preferred ? `<span class="star">★ preferido</span>` : "")
      + (url !== "" ? statusBadge(st) : "");
    btn.addEventListener("click", () => {
      if (url === "") return;
      state.chosenSource = i;
      state.userPicked = true;
      renderSourceModal();
    });
    list.appendChild(btn);
  });

  const hasChoice = !checking && state.chosenSource >= 0 && buildSourceUrl(state.chosenSource, m) !== "";
  $("sourcePlay").disabled = !hasChoice;
  $("sourcePrefer").disabled = !hasChoice || !m.imdbId;
  $("sourceBrowser").disabled = !hasChoice;
}

// ============ REPRODUCTOR ============
let nowPlaying = null;   // { key } → entrada del historial que recibe el progreso
let trailerMode = false; // el overlay está mostrando un tráiler de YouTube
let nextEp = null;       // { s, e } del episodio siguiente al que suena (o null)
let nextUpTimer = null;  // cuenta atrás de 10 s
let nextUpShown = false; // ya se mostró el aviso para este episodio

function loadPlayerFrame(url) {
  $("playerFrame").src = url;
}

function playChosen() {
  const m = state.pendingMedia;
  if (!m || state.chosenSource < 0) return;
  const url = buildSourceUrl(state.chosenSource, m);
  if (!url) return;
  nowPlaying = { key: m.historyKey || m.imdbId };
  trailerMode = false;
  cancelNextUp();
  nextUpShown = false;
  $("playerMore").hidden = false;
  closePlayerMenu();
  $("playerTitle").textContent = m.title + (m.type !== "movie" ? ` · T${m.season} E${m.ep}` : "") + ` — ${SERVERS[state.chosenSource].name}`;
  loadPlayerFrame(url);
  $("playerOverlay").hidden = false;
  $("sourceOverlay").hidden = true;
  document.body.style.overflow = "hidden";
  prepareNextEpisode(m);
}

// "Otro servidor": salta al siguiente mejor servidor (sin repetir el actual ni los caídos)
function playNextServer() {
  const m = state.pendingMedia;
  if (!m || trailerMode) return;
  const st = state.serverStatus;
  const cur = state.chosenSource;
  // Orden circular a partir del actual, saltando caídos/no disponibles y no construibles
  for (let k = 1; k < SERVERS.length; k++) {
    const i = (cur + k) % SERVERS.length;
    if (!buildSourceUrl(i, m)) continue;
    if (st && ["no", "down"].includes(st[i]?.s)) continue;
    state.chosenSource = i;
    state.userPicked = true;
    playChosen();
    return;
  }
}

// --- Siguiente episodio ---
async function findNextEpisode(m) {
  if (m.type === "movie") return null;
  const id = m.imdbId || (m.tmdbId ? "tmdb:" + m.tmdbId : "");
  if (!id) return null;
  const meta = await fetchMeta("series", id);
  const map = buildSeasonsMap(meta?.videos);
  const seasons = Object.keys(map).map(Number).sort((a, b) => a - b);
  if (!seasons.length) return null;
  const sameSeason = (map[m.season] || []).find((x) => x.ep > m.ep);
  if (sameSeason) return { s: m.season, e: sameSeason.ep };
  const ns = seasons.find((n) => n > m.season);
  return ns ? { s: ns, e: map[ns][0].ep } : null;
}

async function prepareNextEpisode(m) {
  nextEp = null;
  $("playerNextEp").hidden = true;
  const next = await findNextEpisode(m);
  if (state.pendingMedia !== m || $("playerOverlay").hidden) return;
  nextEp = next;
  $("playerNextEp").hidden = !next;
  if (next) $("playerNextEp").textContent = `Siguiente: T${next.s} E${next.e} ▶`;
}

function playNextEpisode() {
  const m = state.pendingMedia;
  if (!m || !nextEp) return;
  cancelNextUp();
  const { s, e } = nextEp;
  setWatched(m.historyKey || m.imdbId, m.season, m.ep, true); // al pasar al siguiente, este cuenta como visto
  const keep = state.chosenSource;
  $("playerFrame").src = "about:blank";
  openSourceModal(m.type, m.historyKey || m.imdbId, m.title, m.poster, s, e, m.description, { autoplay: true, preferIdx: keep });
}

function showNextUp() {
  if (!nextEp || nextUpShown || trailerMode || !settings.autoNext) return;
  nextUpShown = true;
  let left = 10;
  const box = $("nextUp");
  const label = () => { $("nextUpText").textContent = `Siguiente episodio (T${nextEp.s} E${nextEp.e}) en ${left} s`; };
  label();
  box.hidden = false;
  nextUpTimer = setInterval(() => {
    left--;
    if (left <= 0) playNextEpisode();
    else label();
  }, 1000);
}

function cancelNextUp() {
  clearInterval(nextUpTimer);
  nextUpTimer = null;
  $("nextUp").hidden = true;
}

// --- Progreso real: Videasy y VidLink emiten eventos postMessage desde su iframe con
// posición/duración (formatos distintos). Vimeus y otros no emiten nada al padre.
// Se busca en el payload (hasta 3 niveles) un objeto con posición y duración.
function extractProgress(obj, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 3) return null;
  const num = (v) => { const n = Number(v); return isFinite(n) ? n : NaN; };
  const pos = num(obj.currentTime ?? obj.timestamp ?? obj.watched ?? obj.position ?? obj.time);
  const dur = num(obj.duration ?? obj.total);
  if (isFinite(pos) && isFinite(dur) && dur > 0) return { pos, dur };
  // progress puede ser { watched, duration } (VidLink) o un número (Videasy, % con timestamp aparte)
  for (const v of Object.values(obj)) {
    if (v && typeof v === "object") {
      const r = extractProgress(v, depth + 1);
      if (r) return r;
    }
  }
  return null;
}

let lastProgressSave = 0;
window.addEventListener("message", (ev) => {
  if (!nowPlaying || $("playerOverlay").hidden) return;
  if (ev.source !== $("playerFrame").contentWindow) return; // solo del reproductor actual
  let data = ev.data;
  if (typeof data === "string") { try { data = JSON.parse(data); } catch { return; } }
  const p = extractProgress(data);
  if (!p) return;
  // Aviso de siguiente episodio al ~95 %: no depende del límite de guardado
  if (p.pos / p.dur >= 0.95) showNextUp();
  const now = Date.now();
  if (now - lastProgressSave < 5000) return; // guardar cada ~5 s alcanza
  lastProgressSave = now;
  updateWatchProgress(nowPlaying.key, p.pos, p.dur);
});

function closePlayerMenu() {
  $("playerMenu").hidden = true;
  $("playerMore").setAttribute("aria-expanded", "false");
}

// Tráiler de YouTube en el mismo overlay del reproductor
function playTrailer(ytId, title) {
  trailerMode = true;
  nowPlaying = null;
  cancelNextUp();
  $("playerMore").hidden = true;
  closePlayerMenu();
  $("playerNextEp").hidden = true;
  $("playerTitle").textContent = "Tráiler — " + title;
  $("playerFrame").src = `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1`;
  $("playerOverlay").hidden = false;
  document.body.style.overflow = "hidden";
}

function playInTab() {
  const m = state.pendingMedia;
  if (!m || state.chosenSource < 0) return;
  const url = buildSourceUrl(state.chosenSource, m);
  if (url) window.open(url, "_blank", "noopener");
}

function closePlayer() {
  $("playerFrame").src = "about:blank";
  $("playerOverlay").hidden = true;
  nowPlaying = null;
  nextEp = null;
  cancelNextUp();
  closePlayerMenu();
  if (state.detail) renderEpisodes(); // refresca vistos / continuar
  if (!trailerMode && state.pendingMedia) {
    $("sourceOverlay").hidden = false; // volver al modal para cambiar de servidor
  } else if ($("detailOverlay").hidden && $("sourceOverlay").hidden) {
    document.body.style.overflow = "";
  }
  trailerMode = false;
  renderRows(); // refresca progreso/orden de "Seguir viendo"
}

// ============ RENDER: TARJETAS ============
function makeCard(item, { showRating = true, history = false } = {}) {
  const card = document.createElement("article");
  card.className = "card";
  card.tabIndex = 0;
  card.dataset.id = item.imdbId;
  card.setAttribute("aria-label", item.title);

  const poster = posterSized(item.poster, "w342");
  if (poster) {
    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = item.title;
    img.src = poster;
    img.addEventListener("error", () => {
      img.remove();
      const ph = document.createElement("div");
      ph.className = "no-poster";
      ph.textContent = item.title;
      card.prepend(ph);
    });
    card.appendChild(img);
  } else {
    const ph = document.createElement("div");
    ph.className = "no-poster";
    ph.textContent = item.title;
    card.appendChild(ph);
  }

  if (showRating && parseFloat(item.rating) > 0) {
    const r = document.createElement("span");
    r.className = "card-rating";
    r.textContent = "★ " + item.rating;
    card.appendChild(r);
  }

  const fav = document.createElement("button");
  fav.className = "card-fav" + (isFavorite(item.imdbId) ? " faved" : "");
  fav.textContent = isFavorite(item.imdbId) ? "✓" : "+";
  fav.title = "Mi lista";
  fav.setAttribute("aria-label", "Agregar a Mi lista");
  fav.addEventListener("click", (e) => { e.stopPropagation(); toggleFavorite(item); });
  card.appendChild(fav);

  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = item.title;
  card.appendChild(title);

  // Extras de "Seguir viendo": chip T·E, botón siguiente episodio y barra de progreso
  if (history) {
    if (item.season > 0) {
      const badge = document.createElement("span");
      badge.className = "card-ep-badge";
      badge.textContent = `T${item.season}·E${item.ep}`;
      card.appendChild(badge);

      const resume = document.createElement("button");
      resume.className = "card-resume";
      resume.textContent = "▶";
      resume.title = "Siguiente episodio";
      resume.setAttribute("aria-label", "Reproducir siguiente episodio");
      resume.addEventListener("click", (e) => { e.stopPropagation(); resumeNext(item); });
      card.appendChild(resume);
    }
    if (item.progress > 0) {
      const prog = document.createElement("div");
      prog.className = "card-progress";
      prog.innerHTML = `<span style="width:${item.progress}%"></span>`;
      card.appendChild(prog);
    }
  }

  const open = () => openDetail(item);
  card.addEventListener("click", open);
  card.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target === card) { e.preventDefault(); open(); }
  });
  return card;
}

// "Siguiente episodio": con el meta de la serie ubica el episodio que sigue al
// último visto (misma temporada, o primera de la siguiente) y abre las fuentes.
// Si quedó a medias (<95%), ofrece el mismo episodio.
async function resumeNext(item) {
  const meta = await fetchMeta("series", item.imdbId);
  const map = buildSeasonsMap(meta?.videos);
  const seasons = Object.keys(map).map(Number).sort((a, b) => a - b);
  let s = item.season, e = item.ep;
  if (seasons.length && !(item.progress > 0 && item.progress < 95)) {
    const inSeason = (map[item.season] || []).filter((ep) => ep.ep > item.ep);
    if (inSeason.length) {
      e = inSeason[0].ep;
    } else {
      const nextSeason = seasons.find((n) => n > item.season);
      if (nextSeason) { s = nextSeason; e = map[nextSeason][0].ep; }
    }
  }
  const desc = meta?.description || meta?.synopsis || "";
  openSourceModal(item.type === "anime" ? "anime" : "tv", item.imdbId, item.title, item.poster, s, e, desc);
}

function updateFavButtons() {
  document.querySelectorAll(".card").forEach((card) => {
    const btn = card.querySelector(".card-fav");
    if (!btn) return;
    const faved = isFavorite(card.dataset.id);
    btn.classList.toggle("faved", faved);
    btn.textContent = faved ? "✓" : "+";
  });
  const d = state.detail;
  if (d) {
    const b = $("detailFav");
    b.classList.toggle("faved", isFavorite(d.imdbId));
    b.textContent = isFavorite(d.imdbId) ? "✓ En Mi lista" : "+ Mi lista";
  }
  const h = currentHeroItem();
  if (h) {
    const b = $("heroFav");
    b.classList.toggle("faved", isFavorite(h.imdbId));
    b.textContent = isFavorite(h.imdbId) ? "✓ Mi lista" : "+ Mi lista";
  }
}

// ============ RENDER: HERO ============
let heroTimer = null;

function currentHeroList() {
  return state.trending[state.mediaType].slice(0, 8);
}
function currentHeroItem() {
  const list = currentHeroList();
  return list.length ? list[state.heroIndex % list.length] : null;
}

let heroPaused = false; // el usuario tiene el cursor/foco encima o está deslizando
function renderHero() {
  const hero = $("hero");
  const list = currentHeroList();
  const idle = !isSearching() && !isBrowsing();
  const showHero = list.length > 0 && idle;
  const skeleton = list.length === 0 && idle && state.loading;
  hero.classList.toggle("is-skeleton", skeleton);
  hero.hidden = !(showHero || skeleton);
  if (heroTimer) { clearInterval(heroTimer); heroTimer = null; }
  if (!showHero) return;

  if (state.heroIndex >= list.length) state.heroIndex = 0;
  const it = list[state.heroIndex];
  $("heroTitle").textContent = it.title;
  $("heroDesc").textContent = it.description || "";
  const bg = posterSized(it.backdrop || it.poster, "w780");
  $("heroBg").style.backgroundImage = bg ? `url("${bg}")` : "none";

  // La descripción de los animes de Vimeus no viene en el catálogo → pedirla al addon
  if (!it.description) {
    const want = it.imdbId;
    fetchMeta(it.type === "movie" ? "movie" : "series", want).then((meta) => {
      if (meta?.description && currentHeroItem()?.imdbId === want) {
        it.description = meta.description;
        $("heroDesc").textContent = meta.description;
      }
    });
  }

  const dots = $("heroDots");
  dots.innerHTML = "";
  list.forEach((_, i) => {
    const d = document.createElement("button");
    d.className = "hero-dot" + (i === state.heroIndex ? " active" : "");
    d.setAttribute("aria-label", "Destacado " + (i + 1));
    d.setAttribute("aria-current", String(i === state.heroIndex));
    d.addEventListener("click", () => { state.heroIndex = i; renderHero(); });
    dots.appendChild(d);
  });

  updateFavButtons();

  // Rotación cada 8 s; se detiene con cursor/foco encima, pestaña oculta, modal abierto
  // o si el usuario pidió menos movimiento
  if (list.length > 1 && !reduceMotion) {
    heroTimer = setInterval(() => {
      if (heroPaused || document.hidden || anyModalOpen()) return;
      state.heroIndex = (state.heroIndex + 1) % list.length;
      renderHero();
    }, 8000);
  }
}

// ============ RENDER: FILAS ============
function renderRows() {
  const showRows = !isSearching() && !isBrowsing();
  const ex = state.extraRows[state.mediaType];
  $("favRow").hidden = !showRows || favorites.length === 0;
  $("historyRow").hidden = !showRows || watchHistory.length === 0;
  $("trendingRow").hidden = !showRows || ex.trending.length === 0;
  $("latestRow").hidden = !showRows || ex.latest.length === 0;
  if (!showRows) return;

  const favInner = $("favRowInner");
  favInner.innerHTML = "";
  favorites.forEach((f) => favInner.appendChild(makeCard(f, { showRating: false })));

  const histInner = $("historyRowInner");
  histInner.innerHTML = "";
  watchHistory.forEach((h) => histInner.appendChild(makeCard(h, { showRating: false, history: true })));

  const trendInner = $("trendingRowInner");
  trendInner.innerHTML = "";
  ex.trending.forEach((it) => trendInner.appendChild(makeCard(it)));

  const latestInner = $("latestRowInner");
  latestInner.innerHTML = "";
  ex.latest.forEach((it) => latestInner.appendChild(makeCard(it)));
}

// ============ RENDER: GÉNEROS ============
function currentGenres() {
  const all = [{ label: state.mediaType === "anime" ? "Todos" : "Todas", value: "" }];
  if (state.mediaType === "movie") return all.concat(MOVIE_GENRES.map((g) => ({ label: g, value: g })));
  if (state.mediaType === "tv") return all.concat(TV_GENRES.map((g) => ({ label: g, value: g })));
  return all.concat(ANIME_GENRES);
}

function syncNav() {
  document.querySelectorAll(".nav-btn").forEach((b) => {
    const on = b.dataset.type === state.mediaType;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $("decadeSelect").hidden = state.mediaType === "anime"; // el catálogo de anime no trae año
}

function renderChips() {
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

function selectGenre(label, value) {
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

const DECADE_LABELS = { "2020": "2020s", "2010": "2010s", "2000": "2000s", "1990": "1990s", "1980": "1980s", "pre1980": "Antes de 1980" };

function setDecade(v) {
  state.decade = v;
  $("decadeSelect").value = v;
  state.gridErr = null;
  saveUiState();
  renderAll();
}

function setSort(mode) {
  state.sortMode = mode;
  $("sortSelect").value = mode;
  saveUiState();
  renderGrid();
}

function decadeMatch(it) {
  const d = state.decade;
  if (!d) return true;
  const y = parseInt(it.year);
  if (!y) return false;
  if (d === "pre1980") return y < 1980;
  const start = parseInt(d);
  return y >= start && y < start + 10;
}
const filterByDecade = (items) => (state.decade ? items.filter(decadeMatch) : items);

// Resumen visible de los filtros activos, cada uno con ✕ para quitarlo
function renderActiveFilters() {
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
function showEmpty(msg) {
  $("gridEmpty").textContent = msg;
  $("gridEmpty").hidden = false;
}

function skeletonCards(n) {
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
function showGridState(count, busy, emptyMsg) {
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

function renderGrid() {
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

  grid.innerHTML = "";
  grid.setAttribute("aria-busy", String(loading));
  if (loading) {
    grid.appendChild(skeletonCards(18));
  } else {
    const frag = document.createDocumentFragment();
    items.forEach((it) => frag.appendChild(makeCard(it)));
    grid.appendChild(frag);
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
function renderSearchResults() {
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

// ============ RENDER: DETALLE ============
function renderDetail() {
  const d = state.detail;
  if (!d) return;
  $("detailTitle").textContent = d.title;
  $("detailDesc").textContent = d.description || "";
  const bg = posterSized(d.backdrop || d.poster, "w780");
  $("detailBackdrop").style.backgroundImage = bg ? `url("${bg}")` : "none";

  const meta = $("detailMeta");
  meta.innerHTML = "";
  if (d.year && d.year !== "N/A") meta.insertAdjacentHTML("beforeend", `<span>${escapeHtml(d.year)}</span>`);
  if (parseFloat(d.rating) > 0) meta.insertAdjacentHTML("beforeend", `<span class="rating">★ ${escapeHtml(d.rating)}</span>`);
  if (d.runtime) meta.insertAdjacentHTML("beforeend", `<span>${escapeHtml(String(d.runtime))}</span>`);
  meta.insertAdjacentHTML("beforeend", `<span class="kind">${d.type === "movie" ? "Película" : d.type === "anime" ? "Anime" : "Serie"}</span>`);

  const genresBox = $("detailGenres");
  genresBox.innerHTML = "";
  (d.genres || []).slice(0, 6).forEach((g) => {
    genresBox.insertAdjacentHTML("beforeend", `<span class="genre-tag">${escapeHtml(g)}</span>`);
  });
  genresBox.hidden = !(d.genres || []).length;

  const cast = $("detailCast");
  let castHtml = "";
  if (d.director?.length) castHtml += `<b>Dirección:</b> ${escapeHtml(d.director.slice(0, 3).join(", "))}`;
  if (d.cast?.length) castHtml += (castHtml ? " &nbsp;·&nbsp; " : "") + `<b>Reparto:</b> ${escapeHtml(d.cast.join(", "))}`;
  cast.innerHTML = castHtml;
  cast.hidden = !castHtml;

  $("detailTrailer").hidden = !d.trailerYt;
  // Una serie sin lista de episodios no se puede reproducir (antes caía a URL de película)
  const noEps = d.type !== "movie" && !d.seasonsMap;
  $("detailPlay").disabled = noEps;
  $("detailPlay").title = noEps ? "Cargando episodios… (si no aparecen, no hay datos de este título)" : "";

  updateFavButtons();

  const epSection = $("episodesSection");
  if (d.seasonsMap) {
    epSection.hidden = false;
    $("seasonSelect").hidden = false;
    const seasons = Object.keys(d.seasonsMap).map(Number).sort((a, b) => a - b);
    const sel = $("seasonSelect");
    sel.innerHTML = "";
    for (const s of seasons) {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = "Temporada " + s;
      if (s === d.season) opt.selected = true;
      sel.appendChild(opt);
    }
    renderEpisodes();
  } else if (d.metaFailed && d.type !== "movie") {
    epSection.hidden = false;
    $("seasonSelect").hidden = true;
    const list = $("episodeList");
    list.innerHTML = "";
    const box = document.createElement("div");
    box.className = "episode-error";
    box.innerHTML = "<span>No se pudieron cargar los episodios.</span>";
    const b = document.createElement("button");
    b.className = "btn btn-secondary";
    b.textContent = "↻ Reintentar";
    b.addEventListener("click", () => { if (state.detail) { state.detail.metaFailed = false; renderDetail(); loadDetailMeta(); } });
    box.appendChild(b);
    list.appendChild(box);
  } else {
    epSection.hidden = true;
  }
}

function renderEpisodes() {
  const d = state.detail;
  const list = $("episodeList");
  list.innerHTML = "";
  if (!d?.seasonsMap) return;
  const eps = d.seasonsMap[d.season] || [];
  const last = watchHistory.find((h) => h.imdbId === d.imdbId); // último episodio que abriste
  const checkLabel = (n, on) => on ? `Marcar episodio ${n} como no visto` : `Marcar episodio ${n} como visto`;
  for (const ep of eps) {
    const seen = isWatched(d.imdbId, d.season, ep.ep);
    const isCurrent = !!last && last.season === d.season && last.ep === ep.ep;
    const row = document.createElement("div");
    row.className = "episode-row" + (seen ? " watched" : "") + (isCurrent ? " current" : "");

    const btn = document.createElement("button");
    btn.className = "episode-item";
    const thumb = ep.thumb
      ? `<img class="episode-thumb" loading="lazy" src="${escapeHtml(ep.thumb)}" alt="" onerror="this.style.visibility='hidden'">`
      : `<div class="episode-thumb"></div>`;
    const showBar = isCurrent && Number(last.progress) > 0 && Number(last.progress) < 95;
    btn.innerHTML = `
      <span class="episode-num">${escapeHtml(ep.ep)}</span>
      ${thumb}
      <span class="episode-info">
        <span class="episode-title-row"><span>${escapeHtml(ep.title)}${isCurrent ? '<span class="episode-tag">Continuar</span>' : ""}</span><span class="episode-runtime">${ep.runtime > 0 ? escapeHtml(ep.runtime) + " min" : ""}</span></span>
        <span class="episode-overview">${escapeHtml(ep.overview)}</span>
        ${showBar ? `<span class="episode-bar"><span style="width:${Number(last.progress)}%"></span></span>` : ""}
      </span>`;
    btn.addEventListener("click", () => {
      openSourceModal(d.type === "anime" ? "anime" : "tv", d.imdbId, d.title, d.poster, d.season, ep.ep, d.description);
    });

    const chk = document.createElement("button");
    chk.className = "episode-check";
    chk.textContent = "✓";
    chk.setAttribute("aria-pressed", String(seen));
    chk.setAttribute("aria-label", checkLabel(ep.ep, seen));
    chk.title = seen ? "Visto" : "Marcar como visto";
    chk.addEventListener("click", () => {
      const on = !isWatched(d.imdbId, d.season, ep.ep);
      setWatched(d.imdbId, d.season, ep.ep, on);
      row.classList.toggle("watched", on);
      chk.setAttribute("aria-pressed", String(on));
      chk.setAttribute("aria-label", checkLabel(ep.ep, on));
      chk.title = on ? "Visto" : "Marcar como visto";
    });

    row.appendChild(btn);
    row.appendChild(chk);
    list.appendChild(row);
  }
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ============ RENDER GLOBAL ============
function renderAll() {
  renderHero();
  renderRows();
  renderGrid();
}

// ============ SESIÓN (equivale a qs_ui_state.json del widget) ============
function saveUiState() {
  store.set("ui_state", {
    mediaType: state.mediaType,
    selectedGenre: state.selectedGenre,
    selectedGenreLabel: state.selectedGenreLabel,
    decade: state.decade,
    sortMode: state.sortMode,
    searchQuery: state.searchQuery,
  });
}

function restoreUiState() {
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

function clearSearch() {
  $("searchInput").value = "";
  $("searchBox").classList.remove("has-text");
  doSearch("");
}

// ============ NAVEGACIÓN DE PESTAÑAS ============
function setMediaType(t) {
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
  window.scrollTo({ top: 0 });
}

function goHome() {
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

// ============ EVENTOS ============
function setupEvents() {
  // Pestañas
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => setMediaType(btn.dataset.type));
  });
  $("logoBtn").addEventListener("click", (e) => { e.preventDefault(); goHome(); });

  // Búsqueda: sugerencias en vivo al escribir; Enter muestra todos los resultados agrupados
  const input = $("searchInput");
  let debounce = null;
  input.addEventListener("input", () => {
    $("searchBox").classList.toggle("has-text", input.value !== "");
    clearTimeout(debounce);
    const q = input.value.trim();
    if (!q) {
      renderSearchHistoryDropdown();
      if (isSearching()) debounce = setTimeout(() => doSearch(""), 400); // vaciar el campo limpia los resultados
      return;
    }
    debounce = setTimeout(() => showSuggestions(q), 300);
  });
  input.addEventListener("focus", () => { if (!input.value.trim()) renderSearchHistoryDropdown(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { clearTimeout(debounce); doSearch(input.value); input.blur(); }
    else if (e.key === "ArrowDown") {
      const first = $("searchHistory").querySelector("button");
      if (first) { e.preventDefault(); first.focus(); }
    } else if (e.key === "Escape" && $("searchHistory").classList.contains("open")) {
      closeSuggestions();
      e.stopPropagation();
    }
  });
  $("searchHistory").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...$("searchHistory").querySelectorAll("button")];
    const i = items.indexOf(document.activeElement);
    e.preventDefault();
    if (e.key === "ArrowDown") (items[i + 1] || items[0])?.focus();
    else if (i <= 0) input.focus();
    else items[i - 1].focus();
  });
  document.addEventListener("click", (e) => {
    if (!$("searchBox").contains(e.target)) closeSuggestions();
  });
  $("searchClear").addEventListener("click", () => { clearSearch(); input.focus(); });

  // Orden, década, reintentos y scroll infinito
  $("sortSelect").addEventListener("change", (e) => setSort(e.target.value));
  $("decadeSelect").addEventListener("change", (e) => setDecade(e.target.value));
  $("gridErrorRetry").addEventListener("click", () => {
    const r = state.gridErr?.retry;
    state.gridErr = null;
    r?.();
  });
  $("feedRetry").addEventListener("click", () => { state.feed.error = false; renderGrid(); loadMore(); });
  new IntersectionObserver((entries) => {
    if (entries.some((en) => en.isIntersecting)) maybeLoadMore();
  }, { rootMargin: "700px" }).observe($("feedSentinel"));

  // Hero
  $("heroPlay").addEventListener("click", () => {
    const it = currentHeroItem();
    if (!it) return;
    if (it.type === "movie") openSourceModal("movie", it.imdbId, it.title, it.poster, 0, 0, it.description);
    else openDetail(it);
  });
  $("heroInfo").addEventListener("click", () => { const it = currentHeroItem(); if (it) openDetail(it); });
  $("heroFav").addEventListener("click", () => { const it = currentHeroItem(); if (it) toggleFavorite(it); });

  // Hero: pausa con cursor/foco encima y deslizar para cambiar en táctil
  const heroEl = $("hero");
  heroEl.addEventListener("mouseenter", () => { heroPaused = true; });
  heroEl.addEventListener("mouseleave", () => { heroPaused = false; });
  heroEl.addEventListener("focusin", () => { heroPaused = true; });
  heroEl.addEventListener("focusout", () => { heroPaused = false; });
  let swipeX = null;
  heroEl.addEventListener("touchstart", (e) => { swipeX = e.touches[0].clientX; heroPaused = true; }, { passive: true });
  heroEl.addEventListener("touchend", (e) => {
    heroPaused = false;
    if (swipeX === null) return;
    const dx = e.changedTouches[0].clientX - swipeX;
    swipeX = null;
    const n = currentHeroList().length;
    if (Math.abs(dx) > 50 && n > 1) {
      state.heroIndex = (state.heroIndex + (dx < 0 ? 1 : -1) + n) % n;
      renderHero();
    }
  }, { passive: true });

  // Detalle (sin pasar el MouseEvent: closeDetail(fromHash) lo malinterpretaría)
  $("detailClose").addEventListener("click", () => closeDetail());
  $("detailOverlay").addEventListener("click", (e) => { if (e.target === $("detailOverlay")) closeDetail(); });
  $("detailFav").addEventListener("click", () => { if (state.detail) toggleFavorite(state.detail); });
  $("detailPlay").addEventListener("click", () => {
    const d = state.detail;
    if (!d) return;
    if (d.type === "movie") {
      openSourceModal("movie", d.imdbId, d.title, d.poster, 0, 0, d.description);
    } else if (d.seasonsMap) {
      const eps = d.seasonsMap[d.season] || [];
      const first = eps[0];
      if (first) openSourceModal(d.type === "anime" ? "anime" : "tv", d.imdbId, d.title, d.poster, d.season, first.ep, d.description);
    }
  });
  $("seasonSelect").addEventListener("change", (e) => {
    if (state.detail) { state.detail.season = parseInt(e.target.value); renderEpisodes(); }
  });
  $("detailTrailer").addEventListener("click", () => {
    const d = state.detail;
    if (d?.trailerYt) playTrailer(d.trailerYt, d.title);
  });

  // Fuentes
  $("sourceClose").addEventListener("click", closeSourceModal);
  $("sourceOverlay").addEventListener("click", (e) => { if (e.target === $("sourceOverlay")) closeSourceModal(); });
  $("sourcePlay").addEventListener("click", playChosen);
  $("sourceBrowser").addEventListener("click", playInTab);
  $("sourcePrefer").addEventListener("click", () => {
    const m = state.pendingMedia;
    if (!m?.imdbId || state.chosenSource < 0) return;
    sourcePrefs[m.imdbId] = SERVERS[state.chosenSource].name;
    store.set("source_prefs", sourcePrefs);
    renderSourceModal();
  });

  // Reproductor
  $("playerClose").addEventListener("click", closePlayer);
  $("playerSources").addEventListener("click", () => {
    $("playerFrame").src = "about:blank";
    $("playerOverlay").hidden = true;
    cancelNextUp();
    $("sourceOverlay").hidden = false;
  });
  $("sourceResumeReset").addEventListener("click", () => {
    if (state.pendingMedia) { state.pendingMedia.startAt = 0; renderSourceModal(); }
  });
  $("playerNextServer").addEventListener("click", () => { closePlayerMenu(); playNextServer(); });
  $("playerSources").addEventListener("click", closePlayerMenu); // además de volver al modal de servidores
  $("playerMore").addEventListener("click", (e) => {
    e.stopPropagation();
    const open = $("playerMenu").hidden;
    $("playerMenu").hidden = !open;
    $("playerMore").setAttribute("aria-expanded", String(open));
    if (open) $("playerMenu").querySelector("button")?.focus();
  });
  document.addEventListener("click", (e) => {
    if (!$("playerMenu").hidden && !$("playerMenu").contains(e.target)) closePlayerMenu();
  });
  $("playerNextEp").addEventListener("click", playNextEpisode);
  $("nextUpNow").addEventListener("click", playNextEpisode);
  $("nextUpCancel").addEventListener("click", cancelNextUp);


  // Escape cierra en cascada: reproductor → fuentes → detalle → búsqueda (como el widget)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("playerMenu").hidden) closePlayerMenu();
    else if (!$("playerOverlay").hidden) closePlayer();
    else if (!$("sourceOverlay").hidden) closeSourceModal();
    else if (!$("settingsOverlay").hidden) closeSettings();
    else if (!$("detailOverlay").hidden) closeDetail();
    else if (isSearching()) clearSearch();
  });

  // Flechas navegan el grid (Enter abre — ya lo maneja cada tarjeta)
  document.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    if (anyModalOpen()) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    const cards = [...document.querySelectorAll("#mediaGrid .card")];
    if (!cards.length) return;
    let idx = cards.indexOf(document.activeElement);
    if (idx === -1) { cards[0].focus(); e.preventDefault(); return; }
    const firstTop = cards[0].offsetTop;
    let cols = cards.findIndex((c) => c.offsetTop > firstTop);
    if (cols <= 0) cols = cards.length;
    if (e.key === "ArrowLeft") idx -= 1;
    else if (e.key === "ArrowRight") idx += 1;
    else if (e.key === "ArrowUp") idx -= cols;
    else idx += cols;
    if (idx >= 0 && idx < cards.length) {
      cards[idx].focus();
      cards[idx].scrollIntoView({ block: "center", behavior: "smooth" });
    }
    e.preventDefault();
  });

  // Hash routing: #/t/{kind}/{id} ↔ modal de detalle (atrás/adelante funcionan)
  window.addEventListener("hashchange", () => {
    const m = location.hash.match(/^#\/t\/(movie|tv|anime)\/(.+)$/);
    if (m) {
      const id = decodeURIComponent(m[2]);
      if (!state.detail || state.detail.imdbId !== id) { pushedDetailHash = false; openDetailById(m[1], id); }
    } else if (state.detail) {
      closeDetail(true);
    }
  });
}

// ============ BUSCADOR: HISTORIAL Y SUGERENCIAS EN VIVO ============
function closeSuggestions() { $("searchHistory").classList.remove("open"); }

function renderSearchHistoryDropdown() {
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

let suggSeq = 0;
async function showSuggestions(q) {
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

// ============ ACCESIBILIDAD: foco en modales ============
// Al abrir un modal el resto de la página queda "inert" (no se puede tabular ni leer
// detrás) y el foco entra en el modal; al cerrarlo vuelve a donde estaba.
const LAYERS = ["detailOverlay", "sourceOverlay", "settingsOverlay", "playerOverlay"]; // de abajo a arriba
const anyModalOpen = () => LAYERS.some((id) => !$(id).hidden);
const lastFocus = {};

function syncModals() {
  const visible = LAYERS.filter((id) => !$(id).hidden);
  const top = visible[visible.length - 1] || null;
  for (const id of ["topbar", "main", ...LAYERS]) {
    const el = $(id);
    if (el) el.inert = !!top && id !== top;
  }
}

function setupModalFocus() {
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

// ============ AJUSTES ============
function openSettings() {
  renderSettings();
  $("settingsOverlay").hidden = false;
  document.body.style.overflow = "hidden";
}

function closeSettings() {
  $("settingsOverlay").hidden = true;
  if ($("detailOverlay").hidden && $("sourceOverlay").hidden && $("playerOverlay").hidden) document.body.style.overflow = "";
}

function renderSettings() {
  const sel = $("setServer");
  sel.innerHTML = "";
  const auto = document.createElement("option");
  auto.value = "";
  auto.textContent = "Automático (el mejor disponible)";
  sel.appendChild(auto);
  for (const sv of SERVERS) {
    const o = document.createElement("option");
    o.value = sv.name;
    o.textContent = sv.name;
    sel.appendChild(o);
  }
  sel.value = settings.defaultServer;
  $("setAutoNext").checked = !!settings.autoNext;
  $("setCounts").textContent = `Mi lista: ${favorites.length} · Seguir viendo: ${watchHistory.length}`;
  updateInstallUi();
}

// Botón de acción destructiva: el primer clic pide confirmar, el segundo ejecuta
function armConfirm(btn, action) {
  btn.addEventListener("click", () => {
    if (btn.classList.contains("armed")) {
      clearTimeout(btn._t);
      btn.classList.remove("armed");
      btn.textContent = btn.dataset.label;
      action();
      return;
    }
    btn.dataset.label = btn.textContent;
    btn.classList.add("armed");
    btn.textContent = "¿Seguro? Pulsa otra vez";
    btn._t = setTimeout(() => { btn.classList.remove("armed"); btn.textContent = btn.dataset.label; }, 4000);
  });
}

function exportBackup() {
  const data = {
    app: "gltv", version: 1, exportedAt: new Date().toISOString(),
    favorites, watchHistory, searchHistory, sourcePrefs, watched, settings,
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = `gltv-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  showToast("Respaldo exportado");
}

// Importar = combinar: lo que ya tienes manda, se añade lo que falta
async function importBackup(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { showToast("El archivo no es un respaldo válido"); return; }
  if (!data || data.app !== "gltv") { showToast("El archivo no es un respaldo de GlTV"); return; }
  const unsafe = (k) => k === "__proto__" || k === "constructor" || k === "prototype";
  const kind = (t) => (["movie", "tv", "anime"].includes(t) ? t : "movie");
  const valid = (x) => x && typeof x.imdbId === "string" && x.imdbId && !unsafe(x.imdbId);

  let addedFav = 0, addedHist = 0;
  for (const f of Array.isArray(data.favorites) ? data.favorites : []) {
    if (!valid(f) || isFavorite(f.imdbId)) continue;
    favorites.push({ imdbId: f.imdbId, title: String(f.title || ""), poster: String(f.poster || ""), type: kind(f.type) });
    addedFav++;
  }
  for (const h of Array.isArray(data.watchHistory) ? data.watchHistory : []) {
    if (!valid(h) || watchHistory.some((x) => x.imdbId === h.imdbId)) continue;
    watchHistory.push({
      imdbId: h.imdbId, title: String(h.title || ""), poster: String(h.poster || ""), type: kind(h.type),
      season: Number(h.season) || 0, ep: Number(h.ep) || 0,
      progress: Number(h.progress) || 0, position: Number(h.position) || 0, duration: Number(h.duration) || 0,
    });
    addedHist++;
  }
  if (watchHistory.length > 15) watchHistory.length = 15;
  if (data.sourcePrefs && typeof data.sourcePrefs === "object") {
    for (const [k, v] of Object.entries(data.sourcePrefs)) {
      if (!unsafe(k) && typeof v === "string" && !(k in sourcePrefs)) sourcePrefs[k] = v;
    }
  }
  if (data.watched && typeof data.watched === "object") {
    for (const [id, list] of Object.entries(data.watched)) {
      if (unsafe(id) || !Array.isArray(list)) continue;
      for (const k of list) {
        if (typeof k !== "string" || !/^\d+:\d+$/.test(k)) continue;
        const [sn, en] = k.split(":").map(Number);
        setWatched(id, sn, en, true);
      }
    }
  }
  if (Array.isArray(data.searchHistory)) {
    for (const q of data.searchHistory.slice().reverse()) if (typeof q === "string") addSearchHistory(q);
  }
  saveFavorites(); saveWatchHistory();
  store.set("source_prefs", sourcePrefs);
  renderAll();
  updateFavButtons();
  renderSettings();
  showToast(`Importado: ${addedFav} en Mi lista, ${addedHist} en Seguir viendo`);
}

// ============ INSTALAR LA APP (PWA) ============
let deferredInstall = null;
function updateInstallUi() {
  const can = !!deferredInstall;
  $("installBtn").hidden = !can;
  $("setInstall").hidden = !can;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  $("iosHint").hidden = !(ios && !standalone && !can);
}
async function doInstall() {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  try { await deferredInstall.userChoice; } catch {}
  deferredInstall = null;
  updateInstallUi();
}

function syncOnline() { $("netBanner").hidden = navigator.onLine; }

function setupExtras() {
  setupModalFocus();

  // Ajustes
  $("settingsBtn").addEventListener("click", openSettings);
  $("settingsClose").addEventListener("click", closeSettings);
  $("settingsOverlay").addEventListener("click", (e) => { if (e.target === $("settingsOverlay")) closeSettings(); });
  $("setServer").addEventListener("change", (e) => { settings.defaultServer = e.target.value; saveSettings(); });
  $("setAutoNext").addEventListener("change", (e) => { settings.autoNext = e.target.checked; saveSettings(); });
  $("setExport").addEventListener("click", exportBackup);
  $("setImport").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) importBackup(file);
  });
  armConfirm($("setClearHistory"), () => {
    watchHistory = []; saveWatchHistory(); renderRows(); renderSettings(); showToast("“Seguir viendo” borrado");
  });
  armConfirm($("setClearSearch"), () => {
    searchHistory = []; saveSearchHistory(); renderSettings(); showToast("Búsquedas borradas");
  });
  armConfirm($("setClearList"), () => {
    favorites = []; saveFavorites(); renderRows(); updateFavButtons(); renderSettings(); showToast("Mi lista vaciada");
  });
  $("setClearCache").addEventListener("click", () => {
    Object.keys(localStorage)
      .filter((k) => /^gltv_(trending_|row_|anime_catalog|anime_meta)/.test(k))
      .forEach((k) => localStorage.removeItem(k));
    location.reload();
  });

  // Instalación
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; updateInstallUi(); });
  window.addEventListener("appinstalled", () => { deferredInstall = null; updateInstallUi(); showToast("GlTV instalada"); });
  $("installBtn").addEventListener("click", doInstall);
  $("setInstall").addEventListener("click", doInstall);
  updateInstallUi();

  // Conexión
  syncOnline();
  window.addEventListener("offline", syncOnline);
  window.addEventListener("online", () => {
    syncOnline();
    showToast("Conexión restablecida");
    const r = state.gridErr?.retry;
    if (r) { state.gridErr = null; r(); }
    else if (state.feed.error) { state.feed.error = false; renderGrid(); loadMore(); }
  });
}

// ============ INIT ============
function init() {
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

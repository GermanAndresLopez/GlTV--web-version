/* Feed del grid con scroll infinito (páginas extra de populares / género). */
import { renderGrid } from "./browse.js";
import { KITSU_BASE, META_BASE } from "./config.js";
import { isSearching, state } from "./state.js";
import { $, fetchJson, metaToItem } from "./util.js";

// ============ FEED (scroll infinito) ============
// Lo que muestra el grid = base (populares ya cargados) + extra (páginas que se van
// pidiendo al llegar al final). Con género elegido la base está vacía.
export const FEED_PAGE_LOCAL = 60;
   // anime sin género: porciones del catálogo local
export const FEED_MAX_SKIP = 600;
    // tope de seguridad para no pedir sin fin

export function feedBase() {
  if (state.selectedGenre !== "") return [];
  if (state.mediaType === "anime") return state.rawAnimeCatalog.slice(0, FEED_PAGE_LOCAL);
  return state.trending[state.mediaType];
}

export const feedItems = () => feedBase().concat(state.feed.extra);

export function resetFeed() {
  state.feed = { extra: [], skip: 0, hasMore: true, loading: false, error: false, dry: 0, seq: state.feed.seq + 1 };
}

export function feedCanLoadMore() {
  const f = state.feed;
  if (isSearching() || f.error) return false;
  if (state.mediaType === "anime" && state.selectedGenre === "") {
    return FEED_PAGE_LOCAL + f.extra.length < state.rawAnimeCatalog.length;
  }
  return f.hasMore;
}

export async function loadMore() {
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
export function maybeLoadMore() {
  if (!feedCanLoadMore() || state.feed.loading) return;
  const s = $("feedSentinel");
  if (!s || s.offsetParent === null) return;
  if (s.getBoundingClientRect().top < window.innerHeight + 700) loadMore();
}

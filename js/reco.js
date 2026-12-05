/* "Recomendados para ti": títulos de los géneros más frecuentes en tu lista e historial. */
import { renderRows } from "./browse.js";
import { ANIME_GENRES, KITSU_BASE, META_BASE } from "./config.js";
import { fetchMeta } from "./catalog.js";
import { favorites, state, watchHistory } from "./state.js";
import { fetchJson, metaToItem } from "./util.js";

let seq = 0;
const doneKey = { movie: "", tv: "", anime: "" }; // evita repetir la misma consulta
const token = { movie: 0, tv: 0, anime: 0 };      // última consulta de cada pestaña

export async function loadRecommendations() {
  const type = state.mediaType;
  const mySeq = ++seq;
  const owned = new Set([...favorites, ...watchHistory].map((x) => x.imdbId));
  const seeds = [];
  for (const x of [...favorites, ...watchHistory]) {
    if ((x.type || "movie") === type && !seeds.some((s) => s.imdbId === x.imdbId)) seeds.push(x);
  }
  const top = seeds.slice(0, 6);
  const key = top.map((s) => s.imdbId).join(",");
  if (!top.length) { doneKey[type] = ""; state.reco[type] = []; renderRows(); return; }
  if (key === doneKey[type]) return;

  // Mientras se calcula, la fila muestra esqueletos
  token[type] = mySeq;
  state.recoLoading[type] = true;
  renderRows();
  try {
    const metas = await Promise.all(top.map((s) => fetchMeta(type === "movie" ? "movie" : "series", s.imdbId)));
    const count = {};
    for (const m of metas) for (const g of m?.genres || []) count[g] = (count[g] || 0) + 1;
    const genres = Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 2);
    if (!genres.length) return;

    const urls = genres.map((g) => {
      if (type === "anime") {
        const ag = ANIME_GENRES.find((x) => x.label === g || x.value === g);
        return ag ? `${KITSU_BASE}/catalog/anime/kitsu-anime-popular/genre=${encodeURIComponent(ag.value)}.json` : null;
      }
      return `${META_BASE}/catalog/${type === "movie" ? "movie" : "series"}/tmdb.top/genre=${encodeURIComponent(g)}.json`;
    }).filter(Boolean);

    const lists = await Promise.all(urls.map((u) => fetchJson(u).then((r) => r?.metas || []).catch(() => [])));
    if (token[type] !== mySeq) return;
    const seen = new Set(owned), out = [];
    for (let i = 0; out.length < 20 && lists.some((l) => i < l.length); i++) {
      for (const l of lists) {
        const m = l[i];
        if (!m) continue;
        const id = m.imdb_id || m.id;
        if (!id || seen.has(id) || !m.poster) continue;
        if (type === "anime" && String(m.imdb_id || "").indexOf("tt") !== 0) continue;
        seen.add(id);
        out.push({ ...metaToItem(m, type), imdbId: id });
      }
    }
    doneKey[type] = key;
    state.reco[type] = out;
  } finally {
    if (token[type] === mySeq) {
      state.recoLoading[type] = false;
      renderRows();
    }
  }
}

/* Modal de detalle: ficha, episodios, vistos, similares y enrutado por hash. */
import { makeCard, popEl, updateFavButtons } from "./cards.js";
import { buildSeasonsMap, fetchMeta } from "./catalog.js";
import { ANIME_GENRES, KITSU_BASE, META_BASE } from "./config.js";
import { openSourceModal } from "./sources.js";
import { isWatched, setWatched, state, watchHistory } from "./state.js";
import { $, cleanImg, cleanYear, escapeHtml, fetchJson, haptic, metaToItem, posterSized } from "./util.js";

export let pushedDetailHash = false;

export async function openDetail(item) {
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

export async function loadDetailMeta() {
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

// Cambio de hash (atrás/adelante o enlace directo) → abrir o cerrar el detalle
export function handleHashChange() {
  const m = location.hash.match(/^#\/t\/(movie|tv|anime)\/(.+)$/);
  if (m) {
    const id = decodeURIComponent(m[2]);
    if (!state.detail || state.detail.imdbId !== id) { pushedDetailHash = false; openDetailById(m[1], id); }
  } else if (state.detail) {
    closeDetail(true);
  }
}

// Abrir desde la URL (#/t/{kind}/{id}): el título/póster los completa el meta
export function openDetailById(kind, id) {
  openDetail({ imdbId: id, title: "", poster: "", type: kind });
}

export function closeDetail(fromHash = false) {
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
export let similarSeq = 0;

export async function fetchSimilar(d) {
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

// ============ RENDER: DETALLE ============
export function renderDetail() {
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

export function renderEpisodes() {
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
      if (on) { haptic(10); popEl(chk); }
    });

    row.appendChild(btn);
    if (ep.overview) {
      // Desplegar/contraer la sinopsis completa sin abrir el reproductor
      const more = document.createElement("button");
      more.className = "episode-check episode-more";
      more.textContent = "▾";
      more.setAttribute("aria-expanded", "false");
      more.setAttribute("aria-label", `Ver sinopsis completa del episodio ${ep.ep}`);
      more.title = "Ver sinopsis completa";
      more.addEventListener("click", () => {
        const open = row.classList.toggle("expanded");
        more.setAttribute("aria-expanded", String(open));
        more.title = open ? "Ocultar sinopsis" : "Ver sinopsis completa";
      });
      row.appendChild(more);
    }
    row.appendChild(chk);
    list.appendChild(row);
  }
}

/* Modal de servidores: URLs de embed, comprobación de disponibilidad y selección. */
import { fetchMeta } from "./catalog.js";
import { SERVERS } from "./config.js";
import { playChosen } from "./player.js";
import { addToWatchHistory, settings, sourcePrefs, state, watchHistory } from "./state.js";
import { $, escapeHtml, fetchJson, fmtTime, withParam } from "./util.js";

// ============ MODAL DE FUENTES ============
export function buildSourceUrl(idx, media) {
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
export const checkCache = new Map();
 // url -> { at, r }
export const CHECK_TTL = 10 * 60 * 1000;

export async function checkServers(media) {
  // La posición de reanudación no cambia la disponibilidad: se comprueba sin ella para que
  // la clave de caché (en el navegador, en la CDN y en el servidor) sea la misma para todos
  const base = { ...media, startAt: 0 };
  const urls = SERVERS.map((_, i) => buildSourceUrl(i, base));
  const out = new Array(SERVERS.length).fill(null);
  const pending = [];
  urls.forEach((u, i) => {
    if (!u) { out[i] = { s: "skip" }; return; }
    const c = checkCache.get(u);
    if (c && Date.now() - c.at < CHECK_TTL) out[i] = c.r;
    else pending.push(i);
  });
  // Una consulta por servidor: cada resultado se cachea por separado (CDN + servidor), así un
  // título comprobado hace poco no vuelve a consultar a los 11 servidores. Sin backend (local
  // sin /api) o si falla → "unk" (no concluyente, no se guarda).
  await Promise.all(pending.map(async (i) => {
    let r;
    try {
      r = await fetchJson("/api/check?url=" + encodeURIComponent(urls[i]), 10000);
      if (!r || typeof r.s !== "string") r = { s: "unk" };
    } catch {
      r = { s: "unk" };
    }
    out[i] = r;
    if (r.s !== "unk") checkCache.set(urls[i], { at: Date.now(), r });
  }));
  return out;
}

// Mejor servidor: preferido del usuario > disponible > desconocido; empata Latino > multi > resto.
// Nunca elige uno confirmado como no disponible mientras exista otra opción.
export function pickBestSource(media, statuses, exclude = -1) {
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

export async function openSourceModal(type, rawId, title, poster, season, ep, description, opts = {}) {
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

export function closeSourceModal() {
  state.pendingMedia = null;
  state.chosenSource = -1;
  state.serverStatus = null;
  state.checking = false;
  $("sourceOverlay").hidden = true;
  if ($("detailOverlay").hidden && $("playerOverlay").hidden) document.body.style.overflow = "";
}

export function statusBadge(st) {
  if (!st) return "";
  if (st.s === "ok") return st.strict ? `<span class="srv-status ok" title="El servidor tiene este título">✓ disponible</span>`
                                      : `<span class="srv-status ok" title="El servidor responde; no se puede confirmar el título">✓ en línea</span>`;
  if (st.s === "no") return `<span class="srv-status bad" title="El servidor respondió que no tiene este título">✕ no lo tiene</span>`;
  if (st.s === "down") return `<span class="srv-status bad" title="No respondió a tiempo">✕ sin respuesta</span>`;
  return "";
}

export function renderSourceModal() {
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

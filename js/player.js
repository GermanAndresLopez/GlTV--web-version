/* Reproductor: iframe, cambio de servidor, siguiente episodio, progreso y tráiler. */
import { renderRows } from "./browse.js";
import { buildSeasonsMap, fetchMeta } from "./catalog.js";
import { SERVERS } from "./config.js";
import { renderEpisodes } from "./detail.js";
import { buildSourceUrl, openSourceModal } from "./sources.js";
import { setWatched, settings, state, updateWatchProgress } from "./state.js";
import { $ } from "./util.js";

// ============ REPRODUCTOR ============
export let nowPlaying = null;
   // { key } → entrada del historial que recibe el progreso
export let trailerMode = false;
 // el overlay está mostrando un tráiler de YouTube
export let nextEp = null;
       // { s, e } del episodio siguiente al que suena (o null)
export let nextUpTimer = null;
  // cuenta atrás de 10 s
export let nextUpShown = false;
 // ya se mostró el aviso para este episodio

export function loadPlayerFrame(url) {
  $("playerFrame").src = url;
}

export function playChosen() {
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
export function playNextServer() {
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
export async function findNextEpisode(m) {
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

export async function prepareNextEpisode(m) {
  nextEp = null;
  $("playerNextEp").hidden = true;
  const next = await findNextEpisode(m);
  if (state.pendingMedia !== m || $("playerOverlay").hidden) return;
  nextEp = next;
  $("playerNextEp").hidden = !next;
  if (next) $("playerNextEp").textContent = `Siguiente: T${next.s} E${next.e} ▶`;
}

export function playNextEpisode() {
  const m = state.pendingMedia;
  if (!m || !nextEp) return;
  cancelNextUp();
  const { s, e } = nextEp;
  setWatched(m.historyKey || m.imdbId, m.season, m.ep, true); // al pasar al siguiente, este cuenta como visto
  const keep = state.chosenSource;
  $("playerFrame").src = "about:blank";
  openSourceModal(m.type, m.historyKey || m.imdbId, m.title, m.poster, s, e, m.description, { autoplay: true, preferIdx: keep });
}

export function showNextUp() {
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

export function cancelNextUp() {
  clearInterval(nextUpTimer);
  nextUpTimer = null;
  $("nextUp").hidden = true;
}

// --- Progreso real: Videasy y VidLink emiten eventos postMessage desde su iframe con
// posición/duración (formatos distintos). Vimeus y otros no emiten nada al padre.
// Se busca en el payload (hasta 3 niveles) un objeto con posición y duración.
export function extractProgress(obj, depth = 0) {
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

export let lastProgressSave = 0;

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

export function closePlayerMenu() {
  $("playerMenu").hidden = true;
  $("playerMore").setAttribute("aria-expanded", "false");
}

// Tráiler de YouTube en el mismo overlay del reproductor
export function playTrailer(ytId, title) {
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

export function playInTab() {
  const m = state.pendingMedia;
  if (!m || state.chosenSource < 0) return;
  const url = buildSourceUrl(state.chosenSource, m);
  if (url) window.open(url, "_blank", "noopener");
}

export function closePlayer() {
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

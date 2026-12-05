/* Utilidades puras: DOM, red, formato de texto, avisos y normalización de metadatos. */
import { state } from "./state.js";

// ============ HELPERS ============
export const $ = (id) => document.getElementById(id);

export const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Vibración corta de confirmación (solo donde existe; iOS Safari no la soporta)
export function haptic(ms = 12) {
  try { if (!reduceMotion) navigator.vibrate?.(ms); } catch {}
}

// Sin tildes y en minúsculas: "pokémon" encuentra "Pokemon"
export const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0"), ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Añade o reemplaza ?clave=valor en una URL
export function withParam(url, key, value) {
  const re = new RegExp("([?&])" + key + "=[^&]*");
  if (re.test(url)) return url.replace(re, `$1${key}=${value}`);
  return url + (url.includes("?") ? "&" : "?") + `${key}=${value}`;
}

export function showToast(msg, ms = 3200) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  $("toasts").appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// Texto para lectores de pantalla (región aria-live)
export function announce(msg) { const el = $("srStatus"); if (el.textContent !== msg) el.textContent = msg; }

export async function fetchJson(url, timeoutMs = 10000, opts = {}) {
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
export function cleanImg(url) {
  if (!url || url.slice(-4) === "null") return "";
  return url;
}

export function posterSized(url, size) {
  if (!url) return "";
  if (url.includes("image.tmdb.org")) return url.replace(/\/t\/p\/(w\d+|original)\//, `/t/p/${size}/`);
  return url;
}

export function cleanYear(v) {
  return String(v || "N/A").replace(/[-–].*$/, "");
}

export function metaToItem(m, type) {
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

export function sortItems(items) {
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

export function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

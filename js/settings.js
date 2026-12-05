/* Ajustes, respaldo (exportar/importar), instalación PWA y estado de conexión. */
import { setupModalFocus } from "./a11y.js";
import { renderAll, renderGrid, renderRows } from "./browse.js";
import { updateFavButtons } from "./cards.js";
import { SERVERS } from "./config.js";
import { loadMore } from "./feed.js";
import { addSearchHistory, clearFavorites, clearSearchHistory, clearWatchHistory, favorites, isFavorite, saveFavorites, saveSettings, saveWatchHistory, searchHistory, setWatched, settings, sourcePrefs, state, store, watchHistory, watched } from "./state.js";
import { $, showToast } from "./util.js";

// Borra la caché de catálogos y recarga la app (botón de Ajustes y arrastrar para recargar)
export function reloadCatalogs() {
  Object.keys(localStorage)
    .filter((k) => /^gltv_(trending_|row_|anime_catalog|anime_meta)/.test(k))
    .forEach((k) => localStorage.removeItem(k));
  location.reload();
}

// ============ AJUSTES ============
export function openSettings() {
  renderSettings();
  $("settingsOverlay").hidden = false;
  document.body.style.overflow = "hidden";
}

export function closeSettings() {
  $("settingsOverlay").hidden = true;
  if ($("detailOverlay").hidden && $("sourceOverlay").hidden && $("playerOverlay").hidden) document.body.style.overflow = "";
}

export function renderSettings() {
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
export function armConfirm(btn, action) {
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

export function exportBackup() {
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
export async function importBackup(file) {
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
export let deferredInstall = null;

export function updateInstallUi() {
  const can = !!deferredInstall;
  $("installBtn").hidden = !can;
  $("setInstall").hidden = !can;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  $("iosHint").hidden = !(ios && !standalone && !can);
}

export async function doInstall() {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  try { await deferredInstall.userChoice; } catch {}
  deferredInstall = null;
  updateInstallUi();
}

export function syncOnline() { $("netBanner").hidden = navigator.onLine; }

export function setupExtras() {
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
    clearWatchHistory(); renderRows(); renderSettings(); showToast("“Seguir viendo” borrado");
  });
  armConfirm($("setClearSearch"), () => {
    clearSearchHistory(); renderSettings(); showToast("Búsquedas borradas");
  });
  armConfirm($("setClearList"), () => {
    clearFavorites(); renderRows(); updateFavButtons(); renderSettings(); showToast("Mi lista vaciada");
  });
  $("setClearCache").addEventListener("click", reloadCatalogs);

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

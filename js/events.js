/* Registro de eventos de la interfaz (clics, teclado, hash, hero, reproductor). */
import { anyModalOpen } from "./a11y.js";
import { clearSearch, goHome, renderGrid, selectGenre, setDecade, setMediaType, setSort } from "./browse.js";
import { SERVERS } from "./config.js";
import { closeDetail, handleHashChange, openDetail, renderEpisodes } from "./detail.js";
import { loadMore, maybeLoadMore } from "./feed.js";
import { currentHeroItem, currentHeroList, renderHero, setHeroPaused } from "./hero.js";
import { cancelNextUp, closePlayer, closePlayerMenu, playChosen, playInTab, playNextEpisode, playNextServer, playTrailer } from "./player.js";
import { closeSuggestions, doSearch, renderSearchHistoryDropdown, showSuggestions } from "./search.js";
import { closeSettings } from "./settings.js";
import { closeSourceModal, openSourceModal, renderSourceModal } from "./sources.js";
import { favorites, isBrowsing, isSearching, sourcePrefs, state, store, toggleFavorite } from "./state.js";
import { $, showToast } from "./util.js";

// ============ EVENTOS ============
export function setupEvents() {
  // Pestañas
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => setMediaType(btn.dataset.type));
  });
  // Navegación inferior (móvil)
  document.querySelectorAll(".bn-btn[data-type]").forEach((btn) => {
    btn.addEventListener("click", () => { setMediaType(btn.dataset.type); window.scrollTo({ top: 0, behavior: "smooth" }); });
  });
  $("bnSearch").addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    $("searchInput").focus();
  });
  $("bnList").addEventListener("click", () => {
    if (!favorites.length) { showToast("Tu lista está vacía. Toca + en un título para agregarlo."); return; }
    if (isSearching()) clearSearch();
    if (isBrowsing()) { setDecade(""); selectGenre("", ""); }
    requestAnimationFrame(() => $("favRow").scrollIntoView({ behavior: "smooth", block: "center" }));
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
  heroEl.addEventListener("mouseenter", () => { setHeroPaused(true); });
  heroEl.addEventListener("mouseleave", () => { setHeroPaused(false); });
  heroEl.addEventListener("focusin", () => { setHeroPaused(true); });
  heroEl.addEventListener("focusout", () => { setHeroPaused(false); });
  // Tocar la sinopsis la expande/contrae (y deja de rotar mientras se lee)
  $("heroDesc").addEventListener("click", (e) => {
    const open = e.currentTarget.classList.toggle("expanded");
    setHeroPaused(open);
  });
  let swipeX = null;
  const heroContent = heroEl.querySelector(".hero-content");
  heroEl.addEventListener("touchstart", (e) => { swipeX = e.touches[0].clientX; setHeroPaused(true); }, { passive: true });
  // El contenido sigue al dedo mientras se desliza
  heroEl.addEventListener("touchmove", (e) => {
    if (swipeX === null) return;
    const dx = e.touches[0].clientX - swipeX;
    if (Math.abs(dx) < 12) return;
    heroContent.style.transition = "none";
    heroContent.style.transform = `translateX(${dx * 0.35}px)`;
    heroContent.style.opacity = String(1 - Math.min(Math.abs(dx) / 320, 0.5));
  }, { passive: true });
  heroEl.addEventListener("touchend", (e) => {
    setHeroPaused(false);
    heroContent.style.transition = "transform .25s ease, opacity .25s ease";
    heroContent.style.transform = "";
    heroContent.style.opacity = "";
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
  window.addEventListener("hashchange", handleHashChange);
}

/* Vista previa al pasar el cursor sobre una tarjeta (solo escritorio con ratón). */
import { anyModalOpen } from "./a11y.js";
import { fetchMeta } from "./catalog.js";
import { openDetail } from "./detail.js";
import { openSourceModal } from "./sources.js";
import { isFavorite, toggleFavorite } from "./state.js";
import { posterSized } from "./util.js";

const canHover = window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 900px)");
const SHOW_DELAY = 450, HIDE_DELAY = 180;
let pop = null, showT = 0, hideT = 0, curCard = null, curItem = null;

function build() {
  pop = document.createElement("div");
  pop.className = "hover-preview";
  pop.setAttribute("aria-hidden", "true"); // el teclado y los lectores usan la tarjeta y la ficha
  pop.innerHTML = `
    <div class="hp-img"></div>
    <div class="hp-body">
      <div class="hp-actions">
        <button class="hp-btn hp-play" title="Reproducir" tabindex="-1">▶</button>
        <button class="hp-btn hp-fav" title="Mi lista" tabindex="-1">+</button>
        <button class="hp-btn hp-info" title="Más información" tabindex="-1">ⓘ</button>
      </div>
      <div class="hp-title"></div>
      <div class="hp-meta"></div>
      <p class="hp-desc"></p>
      <div class="hp-genres"></div>
    </div>`;
  document.body.appendChild(pop);
  pop.addEventListener("mouseenter", () => clearTimeout(hideT));
  pop.addEventListener("mouseleave", scheduleHide);
  pop.querySelector(".hp-play").addEventListener("click", () => {
    const it = curItem;
    if (!it) return;
    hide();
    if (it.type === "movie") openSourceModal("movie", it.imdbId, it.title, it.poster, 0, 0, it.description);
    else openDetail(it);
  });
  pop.querySelector(".hp-info").addEventListener("click", () => {
    const it = curItem;
    hide();
    if (it) openDetail(it);
  });
  pop.querySelector(".hp-fav").addEventListener("click", () => {
    if (!curItem) return;
    toggleFavorite(curItem);
    syncFav();
  });
}

function syncFav() {
  const b = pop.querySelector(".hp-fav");
  const on = curItem && isFavorite(curItem.imdbId);
  b.textContent = on ? "✓" : "+";
  b.classList.toggle("faved", !!on);
}

function place() {
  if (!pop || !curCard) return;
  const r = curCard.getBoundingClientRect();
  const w = Math.min(Math.max(r.width * 1.75, 280), 340);
  pop.style.width = w + "px";
  const h = pop.offsetHeight;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
  const top = Math.min(Math.max(70, r.top + r.height / 2 - h / 2), window.innerHeight - h - 8);
  pop.style.left = left + "px";
  pop.style.top = top + "px";
}

function show(card) {
  const it = card._item;
  if (!it || anyModalOpen()) return;
  if (!pop) build();
  curCard = card;
  curItem = it;
  const img = posterSized(it.backdrop || it.poster, "w500");
  pop.querySelector(".hp-img").style.backgroundImage = img ? `url("${img}")` : "none";
  pop.querySelector(".hp-title").textContent = it.title;
  const kind = it.type === "movie" ? "Película" : it.type === "anime" ? "Anime" : "Serie";
  const year = it.year && it.year !== "N/A" ? it.year : "";
  pop.querySelector(".hp-meta").textContent = [year, parseFloat(it.rating) > 0 ? "★ " + it.rating : "", kind].filter(Boolean).join("  ·  ");
  const desc = pop.querySelector(".hp-desc");
  desc.textContent = it.description || "";
  pop.querySelector(".hp-genres").textContent = "";
  syncFav();
  pop.classList.add("show");
  place();

  // Sinopsis y géneros llegan del meta (se cachea, así que repetir sale gratis)
  fetchMeta(it.type === "movie" ? "movie" : "series", it.imdbId).then((m) => {
    if (!m || curItem !== it) return;
    if (!it.description && (m.description || m.synopsis)) desc.textContent = m.description || m.synopsis;
    pop.querySelector(".hp-genres").textContent = (m.genres || []).slice(0, 3).join(" • ");
    place();
  });
}

function hide() {
  clearTimeout(showT);
  clearTimeout(hideT);
  pop?.classList.remove("show");
  curCard = null;
  curItem = null;
}

function scheduleHide() {
  clearTimeout(showT);
  clearTimeout(hideT);
  hideT = setTimeout(hide, HIDE_DELAY);
}

export function setupPreview() {
  document.addEventListener("mouseover", (e) => {
    if (!canHover.matches) return;
    const card = e.target.closest?.(".card");
    if (!card || card.classList.contains("skeleton") || !card._item) return;
    clearTimeout(hideT);
    if (card === curCard) return;
    clearTimeout(showT);
    showT = setTimeout(() => show(card), curCard ? 120 : SHOW_DELAY);
  });
  document.addEventListener("mouseout", (e) => {
    const card = e.target.closest?.(".card");
    if (!card) return;
    if (e.relatedTarget && (card.contains(e.relatedTarget) || pop?.contains(e.relatedTarget))) return;
    scheduleHide();
  });
  document.addEventListener("click", (e) => { if (e.target.closest?.(".card")) hide(); }, true);
  window.addEventListener("scroll", hide, { passive: true });
  document.addEventListener("keydown", hide);
}

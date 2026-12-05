/* Tarjetas de título, «Seguir viendo» y botones de Mi lista. */
import { buildSeasonsMap, fetchMeta } from "./catalog.js";
import { openDetail } from "./detail.js";
import { currentHeroItem } from "./hero.js";
import { openSourceModal } from "./sources.js";
import { isFavorite, saveWatchHistory, state, toggleFavorite } from "./state.js";
import { $, cleanImg, posterSized, reduceMotion } from "./util.js";

// ============ RENDER: TARJETAS ============
const yearText = (y) => (y && y !== "N/A" && y !== "0" ? String(y) : "");

// Los animes traen el año después (carga perezosa): actualiza las tarjetas ya dibujadas
export function updateCardYear(id, year) {
  document.querySelectorAll(`.card[data-id="${CSS.escape(id)}"] .card-year`)
    .forEach((el) => { el.textContent = yearText(year); });
}
export function makeCard(item, { showRating = true } = {}) {
  const card = document.createElement("article");
  card.className = "card";
  card.tabIndex = 0;
  card.dataset.id = item.imdbId;
  card._item = item; // lo usa la vista previa al pasar el cursor
  card.setAttribute("aria-label", item.title);

  const poster = posterSized(item.poster, "w342");
  if (poster) {
    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = item.title;
    // srcset: w185 en pantallas chicas, w342 en el resto (menos datos en móvil)
    img.srcset = `${posterSized(item.poster, "w185")} 185w, ${poster} 342w`;
    img.sizes = "(max-width: 700px) 31vw, 165px";
    img.src = poster;
    img.className = "card-img";
    img.addEventListener("load", () => card.classList.add("img-loaded"), { once: true });
    if (img.complete && img.naturalWidth) card.classList.add("img-loaded");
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

  card.appendChild(favButton(item));

  const title = document.createElement("div");
  title.className = "card-title";
  const name = document.createElement("span");
  name.className = "card-name";
  name.textContent = item.title;
  const year = document.createElement("span");
  year.className = "card-year";
  year.textContent = yearText(item.year);
  title.append(name, year);
  card.appendChild(title);

  bindOpen(card, item);
  return card;
}

function favButton(item) {
  const fav = document.createElement("button");
  fav.className = "card-fav" + (isFavorite(item.imdbId) ? " faved" : "");
  fav.textContent = isFavorite(item.imdbId) ? "✓" : "+";
  fav.title = "Mi lista";
  fav.setAttribute("aria-label", "Agregar a Mi lista");
  fav.addEventListener("click", (e) => { e.stopPropagation(); toggleFavorite(item); });
  return fav;
}

function bindOpen(card, item) {
  const open = () => openDetail(item);
  card.addEventListener("click", open);
  card.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target === card) { e.preventDefault(); open(); }
  });
}

// "Quedan 23 min" a partir de lo que reporta el reproductor
function remainText(it) {
  if (!(it.duration > 0)) return "";
  if (it.progress >= 95) return "Completado";
  const m = Math.max(1, Math.round((it.duration - (it.position || 0)) / 60));
  return m >= 60 ? `Quedan ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `Quedan ${m} min`;
}

// Miniatura horizontal: la del episodio si existe, si no el fondo del título, si no el póster.
// Se guarda en la entrada del historial para no volver a pedirla.
async function loadHistoryThumb(item, img) {
  const key = `${item.season}:${item.ep}`;
  if (item.thumb && item.thumbFor === key) { img.src = item.thumb; return; }
  const meta = await fetchMeta(item.type === "movie" ? "movie" : "series", item.imdbId);
  let url = "";
  if (meta) {
    if (item.season > 0) {
      const v = (meta.videos || []).find((x) => x.season === item.season && x.episode === item.ep);
      url = cleanImg(v?.thumbnail || "");
    }
    url = url || cleanImg(meta.background || "");
  }
  url = url || posterSized(item.poster, "w342");
  if (!url) return;
  item.thumb = url;
  item.thumbFor = key;
  saveWatchHistory();
  img.src = url;
}

// ============ RENDER: «SEGUIR VIENDO» (tarjeta horizontal) ============
export function makeHistoryCard(item) {
  const card = document.createElement("article");
  card.className = "card card-wide";
  card.tabIndex = 0;
  card.dataset.id = item.imdbId;
  card._item = item;
  card.setAttribute("aria-label", item.title);

  const img = document.createElement("img");
  img.className = "card-img";
  img.alt = item.title;
  img.decoding = "async";
  let fellBack = false;
  img.addEventListener("load", () => card.classList.add("img-loaded"));
  img.addEventListener("error", () => {
    const p = posterSized(item.poster, "w342");
    if (!fellBack && p && img.src !== p) { fellBack = true; img.src = p; }
  });
  card.appendChild(img);
  loadHistoryThumb(item, img);

  card.appendChild(favButton(item));

  const title = document.createElement("div");
  title.className = "card-title";
  const name = document.createElement("span");
  name.className = "card-name";
  name.textContent = item.title;
  const sub = document.createElement("span");
  sub.className = "card-sub";
  sub.textContent = [item.season > 0 ? `T${item.season}·E${item.ep}` : "", remainText(item)].filter(Boolean).join(" · ");
  title.append(name, sub);
  card.appendChild(title);

  const resume = document.createElement("button");
  resume.className = "card-resume";
  resume.textContent = "▶";
  resume.title = "Continuar";
  resume.setAttribute("aria-label", "Continuar viendo " + item.title);
  resume.addEventListener("click", (e) => {
    e.stopPropagation();
    if (item.season > 0) resumeNext(item);
    else openSourceModal("movie", item.imdbId, item.title, item.poster, 0, 0, "");
  });
  card.appendChild(resume);

  if (item.progress > 0) {
    const prog = document.createElement("div");
    prog.className = "card-progress";
    prog.innerHTML = `<span style="width:${item.progress}%"></span>`;
    card.appendChild(prog);
  }

  bindOpen(card, item);
  return card;
}

// "Siguiente episodio": con el meta de la serie ubica el episodio que sigue al
// último visto (misma temporada, o primera de la siguiente) y abre las fuentes.
// Si quedó a medias (<95%), ofrece el mismo episodio.
export async function resumeNext(item) {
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

// Rebote breve al confirmar una acción (agregar a Mi lista, marcar visto)
export function popEl(el) {
  if (reduceMotion) return;
  el.classList.remove("pop");
  void el.offsetWidth;
  el.classList.add("pop");
  el.addEventListener("animationend", () => el.classList.remove("pop"), { once: true });
}

export function updateFavButtons() {
  document.querySelectorAll(".card").forEach((card) => {
    const btn = card.querySelector(".card-fav");
    if (!btn) return;
    const faved = isFavorite(card.dataset.id);
    const was = btn.classList.contains("faved");
    btn.classList.toggle("faved", faved);
    btn.textContent = faved ? "✓" : "+";
    if (faved && !was) popEl(btn);
  });
  const d = state.detail;
  if (d) {
    const b = $("detailFav");
    const was = b.classList.contains("faved");
    b.classList.toggle("faved", isFavorite(d.imdbId));
    b.textContent = isFavorite(d.imdbId) ? "✓ En Mi lista" : "+ Mi lista";
    if (isFavorite(d.imdbId) && !was) popEl(b);
  }
  const h = currentHeroItem();
  if (h) {
    const b = $("heroFav");
    const was = b.classList.contains("faved");
    b.classList.toggle("faved", isFavorite(h.imdbId));
    b.textContent = isFavorite(h.imdbId) ? "✓ Mi lista" : "+ Mi lista";
    if (isFavorite(h.imdbId) && !was) popEl(b);
  }
}

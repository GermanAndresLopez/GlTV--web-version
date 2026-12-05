/* Tarjetas de título, «Seguir viendo» y botones de Mi lista. */
import { buildSeasonsMap, fetchMeta } from "./catalog.js";
import { openDetail } from "./detail.js";
import { currentHeroItem } from "./hero.js";
import { openSourceModal } from "./sources.js";
import { isFavorite, state, toggleFavorite } from "./state.js";
import { $, posterSized } from "./util.js";

// ============ RENDER: TARJETAS ============
const yearText = (y) => (y && y !== "N/A" && y !== "0" ? String(y) : "");

// Los animes traen el año después (carga perezosa): actualiza las tarjetas ya dibujadas
export function updateCardYear(id, year) {
  document.querySelectorAll(`.card[data-id="${CSS.escape(id)}"] .card-year`)
    .forEach((el) => { el.textContent = yearText(year); });
}
export function makeCard(item, { showRating = true, history = false } = {}) {
  const card = document.createElement("article");
  card.className = "card" + (history ? " is-history" : "");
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

  const fav = document.createElement("button");
  fav.className = "card-fav" + (isFavorite(item.imdbId) ? " faved" : "");
  fav.textContent = isFavorite(item.imdbId) ? "✓" : "+";
  fav.title = "Mi lista";
  fav.setAttribute("aria-label", "Agregar a Mi lista");
  fav.addEventListener("click", (e) => { e.stopPropagation(); toggleFavorite(item); });
  card.appendChild(fav);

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

  // Extras de "Seguir viendo": chip T·E, botón siguiente episodio y barra de progreso
  if (history) {
    if (item.season > 0) {
      const badge = document.createElement("span");
      badge.className = "card-ep-badge";
      badge.textContent = `T${item.season}·E${item.ep}`;
      card.appendChild(badge);

      const resume = document.createElement("button");
      resume.className = "card-resume";
      resume.textContent = "▶";
      resume.title = "Siguiente episodio";
      resume.setAttribute("aria-label", "Reproducir siguiente episodio");
      resume.addEventListener("click", (e) => { e.stopPropagation(); resumeNext(item); });
      card.appendChild(resume);
    }
    if (item.progress > 0) {
      const prog = document.createElement("div");
      prog.className = "card-progress";
      prog.innerHTML = `<span style="width:${item.progress}%"></span>`;
      card.appendChild(prog);
    }
  }

  const open = () => openDetail(item);
  card.addEventListener("click", open);
  card.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target === card) { e.preventDefault(); open(); }
  });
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

export function updateFavButtons() {
  document.querySelectorAll(".card").forEach((card) => {
    const btn = card.querySelector(".card-fav");
    if (!btn) return;
    const faved = isFavorite(card.dataset.id);
    btn.classList.toggle("faved", faved);
    btn.textContent = faved ? "✓" : "+";
  });
  const d = state.detail;
  if (d) {
    const b = $("detailFav");
    b.classList.toggle("faved", isFavorite(d.imdbId));
    b.textContent = isFavorite(d.imdbId) ? "✓ En Mi lista" : "+ Mi lista";
  }
  const h = currentHeroItem();
  if (h) {
    const b = $("heroFav");
    b.classList.toggle("faved", isFavorite(h.imdbId));
    b.textContent = isFavorite(h.imdbId) ? "✓ Mi lista" : "+ Mi lista";
  }
}

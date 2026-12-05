/* Carrusel destacado de la portada. */
import { anyModalOpen } from "./a11y.js";
import { updateFavButtons } from "./cards.js";
import { fetchMeta } from "./catalog.js";
import { isBrowsing, isSearching, state } from "./state.js";
import { $, posterSized, reduceMotion } from "./util.js";

// ============ RENDER: HERO ============
export let heroTimer = null;

export function currentHeroList() {
  return state.trending[state.mediaType].slice(0, 8);
}

export function currentHeroItem() {
  const list = currentHeroList();
  return list.length ? list[state.heroIndex % list.length] : null;
}

let lastHeroIndex = -1;
export let heroPaused = false;
 // el usuario tiene el cursor/foco encima o está deslizando
export function setHeroPaused(v) { heroPaused = v; }

export function renderHero() {
  const hero = $("hero");
  const list = currentHeroList();
  const idle = !isSearching() && !isBrowsing();
  const showHero = list.length > 0 && idle;
  const skeleton = list.length === 0 && idle && state.loading;
  hero.classList.toggle("is-skeleton", skeleton);
  hero.hidden = !(showHero || skeleton);
  if (heroTimer) { clearInterval(heroTimer); heroTimer = null; }
  if (!showHero) return;

  if (state.heroIndex >= list.length) state.heroIndex = 0;
  const it = list[state.heroIndex];
  $("heroTitle").textContent = it.title;
  $("heroDesc").textContent = it.description || "";
  $("heroDesc").classList.remove("expanded");
  const bg = posterSized(it.backdrop || it.poster, "w780");
  $("heroBg").style.backgroundImage = bg ? `url("${bg}")` : "none";

  // La descripción de los animes de Vimeus no viene en el catálogo → pedirla al addon
  if (!it.description) {
    const want = it.imdbId;
    fetchMeta(it.type === "movie" ? "movie" : "series", want).then((meta) => {
      if (meta?.description && currentHeroItem()?.imdbId === want) {
        it.description = meta.description;
        $("heroDesc").textContent = meta.description;
      }
    });
  }

  if (lastHeroIndex !== -1 && lastHeroIndex !== state.heroIndex && !reduceMotion) {
    const hc = hero.querySelector(".hero-content");
    hc.classList.remove("hero-enter");
    void hc.offsetWidth;
    hc.classList.add("hero-enter");
  }
  lastHeroIndex = state.heroIndex;

  const dots = $("heroDots");
  dots.innerHTML = "";
  list.forEach((_, i) => {
    const d = document.createElement("button");
    d.className = "hero-dot" + (i === state.heroIndex ? " active" : "");
    d.setAttribute("aria-label", "Destacado " + (i + 1));
    d.setAttribute("aria-current", String(i === state.heroIndex));
    d.addEventListener("click", () => { state.heroIndex = i; renderHero(); });
    dots.appendChild(d);
  });

  updateFavButtons();

  // Rotación cada 8 s; se detiene con cursor/foco encima, pestaña oculta, modal abierto
  // o si el usuario pidió menos movimiento
  if (list.length > 1 && !reduceMotion) {
    heroTimer = setInterval(() => {
      if (heroPaused || document.hidden || anyModalOpen()) return;
      state.heroIndex = (state.heroIndex + 1) % list.length;
      renderHero();
    }, 8000);
  }
}

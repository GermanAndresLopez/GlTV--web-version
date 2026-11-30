/* Configuración: URLs, claves públicas, servidores de video y géneros. */
// ============ CONFIG ============
export const META_BASE = "https://tmdb.elfhosted.com/es-MX";

export const CINEMETA = "https://v3-cinemeta.strem.io";

export const KITSU_BASE = "https://anime-kitsu.strem.fun";

export const VIMEUS_VIEW_KEY = "5fmzncjtj3tUi0wzhMbDMaJwIgiccypB79VCtaOsg48";

// La API key de Vimeus vive en el servidor (api/anime.js, env VIMEUS_API_KEY)
// Personalización del reproductor configurada en el panel de Vimeus
export const VIMEUS_PLAYER_OPTS = "title=GlTV&theme=cosmic&loader=v2&font=v2&overlay=v2&selector=v3&playUI=v3&epanel=v3&splash=v3&autoplay=1";

export const RPDB_POSTER = (tt) => `https://api.ratingposterdb.com/imdb/poster-default/${tt}.jpg`;

export const CACHE_MAX_AGE = 12 * 60 * 60 * 1000;
 // 12 h, igual que el widget

// idKind: "tmdb" (id numérico) o "imdb" (tt...).
// lang: "latino" = verificado (Vimeus sirve audio latino); "multi" = el reproductor
// ofrece varios idiomas pero no está verificado que haya latino para cada título.
// urlAnime solo existe en Vimeus; el resto reproduce anime con su URL de series.
export const SERVERS = [
  { name: "Vimeus",    lang: "latino",  idKind: "tmdb",
    urlMovie: `https://vimeus.net/e/movie?tmdb={id}&view_key=${VIMEUS_VIEW_KEY}&${VIMEUS_PLAYER_OPTS}`,
    urlTv:    `https://vimeus.net/e/serie?tmdb={id}&se={s}&ep={e}&view_key=${VIMEUS_VIEW_KEY}&${VIMEUS_PLAYER_OPTS}`,
    urlAnime: `https://vimeus.net/e/anime?tmdb={id}&se={s}&ep={e}&view_key=${VIMEUS_VIEW_KEY}&${VIMEUS_PLAYER_OPTS}` },
  { name: "Videasy",   lang: "multi", startParam: "progress",  idKind: "tmdb",
    urlMovie: "https://player.videasy.net/movie/{id}?progress=true",
    urlTv:    "https://player.videasy.net/tv/{id}/{s}/{e}?progress=true" },
  { name: "VidFast",   lang: "multi", startParam: "startAt",  idKind: "tmdb",
    urlMovie: "https://vidfast.pro/movie/{id}?autoPlay=true",
    urlTv:    "https://vidfast.pro/tv/{id}/{s}/{e}?autoPlay=true" },
  { name: "111Movies", lang: "", idKind: "tmdb",
    urlMovie: "https://111movies.com/movie/{id}",
    urlTv:    "https://111movies.com/tv/{id}/{s}/{e}" },
  { name: "VidLink",   lang: "", startParam: "startAt", idKind: "tmdb",
    urlMovie: "https://vidlink.pro/movie/{id}?autoplay=1",
    urlTv:    "https://vidlink.pro/tv/{id}/{s}/{e}?autoplay=1" },
  { name: "RiveStream", lang: "", idKind: "tmdb",
    urlMovie: "https://rivestream.app/embed?type=movie&id={id}",
    urlTv:    "https://rivestream.app/embed?type=tv&id={id}&season={s}&episode={e}" },
  { name: "VidSrc.cc", lang: "", idKind: "imdb",
    urlMovie: "https://vidsrc.cc/v2/embed/movie/{id}?autoPlay=true",
    urlTv:    "https://vidsrc.cc/v2/embed/tv/{id}/{s}/{e}?autoPlay=true" },
  { name: "VidSrc.net", lang: "", idKind: "imdb",
    urlMovie: "https://vidsrc.net/embed/movie/{id}?ds_lang=es",
    urlTv:    "https://vidsrc.net/embed/tv/{id}/{s}/{e}?ds_lang=es" },
  { name: "Embed.su",  lang: "", idKind: "imdb",
    urlMovie: "https://embed.su/embed/movie/{id}",
    urlTv:    "https://embed.su/embed/tv/{id}/{s}/{e}" },
  { name: "2Embed",    lang: "", idKind: "imdb",
    urlMovie: "https://www.2embed.cc/embed/{id}",
    urlTv:    "https://www.2embed.cc/embedtv/{id}&s={s}&e={e}" },
  { name: "AutoEmbed", lang: "", idKind: "imdb",
    urlMovie: "https://autoembed.to/movie/imdb/{id}",
    urlTv:    "https://autoembed.to/tv/imdb/{id}-{s}-{e}" },
];

export const MOVIE_GENRES = ["Acción","Animación","Aventura","Bélica","Ciencia ficción","Comedia","Crimen","Documental","Drama","Familia","Fantasía","Historia","Misterio","Música","Romance","Suspense","Terror","Western"];

export const TV_GENRES = ["Action & Adventure","Animación","Comedia","Crimen","Documental","Drama","Familia","Kids","Misterio","Reality","Sci-Fi & Fantasy","Soap","War & Politics","Western"];

export const ANIME_GENRES = [
  { label: "Acción", value: "Action" }, { label: "Aventura", value: "Adventure" },
  { label: "Comedia", value: "Comedy" }, { label: "Drama", value: "Drama" },
  { label: "Ciencia ficción", value: "Sci-Fi" }, { label: "Fantasía", value: "Fantasy" },
  { label: "Romance", value: "Romance" }, { label: "Misterio", value: "Mystery" },
  { label: "Sobrenatural", value: "Supernatural" }, { label: "Deportes", value: "Sports" },
  { label: "Terror", value: "Horror" }, { label: "Psicológico", value: "Psychological" },
  { label: "Thriller", value: "Thriller" }, { label: "Recuentos de la vida", value: "Slice of Life" },
  { label: "Escolar", value: "School" }, { label: "Artes marciales", value: "Martial Arts" },
  { label: "Histórico", value: "Historical" },
];

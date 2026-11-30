// Proxy del catálogo de anime de Vimeus: la API key vive solo en el servidor
// (variable de entorno VIMEUS_API_KEY en Vercel) y el navegador nunca la ve.
// Pide todas las páginas en paralelo y devuelve un JSON compacto cacheado en el edge.
const BASE = "https://vimeus.net/api/listing/animes";
const MAX_PAGES = 30;

module.exports = async (req, res) => {
  const key = process.env.VIMEUS_API_KEY;
  if (!key) {
    res.status(500).json({ error: "Falta la variable de entorno VIMEUS_API_KEY" });
    return;
  }
  const getPage = async (p) => {
    const r = await fetch(`${BASE}?page=${p}`, { headers: { "X-API-Key": key } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  };
  try {
    const first = await getPage(1);
    const pages = Math.min(Number(first?.data?.pages) || 1, MAX_PAGES);
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => getPage(i + 2).catch(() => null))
    );
    const items = [];
    for (const page of [first, ...rest]) {
      for (const r of page?.data?.result || []) {
        if (!r.tmdb_id && !r.imdb_id) continue;
        items.push({ t: r.tmdb_id || 0, i: r.imdb_id || "", n: r.title || "", p: r.poster || "", b: r.backdrop || "" });
      }
    }
    if (!items.length) { res.status(502).json({ error: "Catálogo vacío" }); return; }
    res.setHeader("Cache-Control", "public, s-maxage=43200, stale-while-revalidate=86400");
    res.status(200).json({ items });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
};

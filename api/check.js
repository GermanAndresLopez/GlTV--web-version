// Comprueba desde el servidor si un servidor de video responde para un título.
// El navegador no puede leer el estado HTTP de otro origen (CORS), el servidor sí.
//
// GET /api/check?url=<URL de embed codificada>  →  { s: "ok"|"no"|"down"|"unk", strict }
//
// Caché en dos capas (una consulta por servidor+título, así un título comprobado por
// alguien hace poco no vuelve a consultar a los 11 servidores):
//  1. CDN de Vercel: cabecera Cache-Control s-maxage (compartida entre instancias).
//  2. Memoria de la instancia: Map con TTL (también sirve en local y si la CDN no cachea).
// Solo acepta hosts de la lista blanca (evita que se use como proxy abierto/SSRF).
const HOSTS = new Set([
  "vimeus.net", "player.videasy.net", "player.videasy.to", "vidfast.pro", "111movies.com", "vidlink.pro",
  "rivestream.app", "vidsrc.cc", "vidsrc.net", "embed.su", "www.2embed.cc", "autoembed.to",
]);
// En estos hosts un título inexistente devuelve 404/5xx → la comprobación es real.
// En el resto (SPAs) responden 200 siempre: solo sabemos que el servidor está en línea.
const STRICT = new Set(["vimeus.net", "vidlink.pro"]);
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

// Cuánto dura cada resultado. Lo que es un fallo puntual (caído / no concluyente) se olvida pronto.
const TTL_SECONDS = { ok: 300, no: 300, down: 60, unk: 30 };
const MAX_ENTRIES = 500;
const cache = new Map(); // url normalizada -> { until, r }

// Parámetros que no cambian el resultado (la posición de reanudación) se quitan de la clave
function normalize(u) {
  const c = new URL(u.href);
  c.searchParams.delete("startAt");
  if (c.searchParams.get("progress") && c.searchParams.get("progress") !== "true") c.searchParams.set("progress", "true");
  return c.href;
}

async function probe(u) {
  const strict = STRICT.has(u.hostname);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(u, { headers: { "User-Agent": UA }, redirect: "follow", signal: ctrl.signal });
    r.body?.cancel().catch(() => {});
    const c = r.status;
    if (c === 404 || c === 410 || c >= 500) return { s: "no", strict };
    if (c >= 200 && c < 300) return { s: "ok", strict };
    return { s: "unk", strict }; // 3xx/401/403/429: bloqueo anti-bot, no concluyente
  } catch {
    return { s: "down", strict };
  } finally {
    clearTimeout(timer);
  }
}

async function check(u) {
  const key = normalize(u);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return { r: hit.r, from: "memory" };
  const r = await probe(u);
  while (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value); // descarta las más antiguas
  cache.set(key, { until: Date.now() + TTL_SECONDS[r.s] * 1000, r });
  return { r, from: "origin" };
}

module.exports = async (req, res) => {
  if (req.method !== "GET") { res.status(405).json({ error: "GET" }); return; }
  let u;
  try {
    u = new URL(new URL(req.url, "http://localhost").searchParams.get("url"));
  } catch {
    res.status(400).json({ error: "url inválida" });
    return;
  }
  if (u.protocol !== "https:" || !HOSTS.has(u.hostname)) {
    res.status(400).json({ error: "host no permitido" });
    return;
  }
  const { r, from } = await check(u);
  const ttl = TTL_SECONDS[r.s];
  res.setHeader("Cache-Control", `public, s-maxage=${ttl}, stale-while-revalidate=${ttl}`);
  res.setHeader("X-Gltv-Cache", from);
  res.status(200).json(r);
};

// Solo para pruebas
module.exports._cache = cache;

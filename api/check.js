// Comprueba desde el servidor qué servidores de video responden para un título.
// El navegador no puede leer el estado HTTP de otro origen (CORS), el servidor sí.
// Solo acepta hosts de la lista blanca (evita que se use como proxy abierto/SSRF).
const HOSTS = new Set([
  "vimeus.net", "player.videasy.net", "vidfast.pro", "111movies.com", "vidlink.pro",
  "rivestream.app", "vidsrc.cc", "vidsrc.net", "embed.su", "www.2embed.cc", "autoembed.to",
]);
// En estos hosts un título inexistente devuelve 404/5xx → la comprobación es real.
// En el resto (SPAs) responden 200 siempre: solo sabemos que el servidor está en línea.
const STRICT = new Set(["vimeus.net", "vidlink.pro"]);
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

async function probe(raw) {
  let u;
  try { u = new URL(raw); } catch { return { s: "skip" }; }
  if (u.protocol !== "https:" || !HOSTS.has(u.hostname)) return { s: "skip" };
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

module.exports = async (req, res) => {
  if (req.method !== "POST") { res.status(405).json({ error: "POST" }); return; }
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const urls = Array.isArray(body?.urls) ? body.urls.slice(0, 12) : null;
  if (!urls) { res.status(400).json({ error: "urls[] requerido" }); return; }
  const results = await Promise.all(urls.map(probe));
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ results });
};

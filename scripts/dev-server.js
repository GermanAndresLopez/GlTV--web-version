// Servidor local sin dependencias: sirve los archivos estáticos y ejecuta las
// funciones de api/ igual que Vercel. Uso:  node scripts/dev-server.js  [puerto]
// La key de Vimeus se lee de VIMEUS_API_KEY o de un archivo .env.local (no se sube a git).
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.argv[2]) || 3000;

try {
  for (const line of fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

const apiMtimes = new Map();

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon",
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const pathname = decodeURIComponent(url.pathname);

  // Funciones serverless: /api/<nombre> → api/<nombre>.js (adaptador mínimo estilo Vercel)
  const api = pathname.match(/^\/api\/([a-z0-9_-]+)$/i);
  if (api) {
    const file = path.join(ROOT, "api", api[1] + ".js");
    if (!fs.existsSync(file)) { res.writeHead(404); res.end("not found"); return; }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let body = raw;
    if ((req.headers["content-type"] || "").includes("json")) { try { body = JSON.parse(raw); } catch {} }
    req.body = body;
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
    // Recarga en caliente solo si el archivo cambió (así la caché en memoria de la función se conserva)
    const mtime = fs.statSync(file).mtimeMs;
    if (apiMtimes.get(file) !== mtime) { delete require.cache[require.resolve(file)]; apiMtimes.set(file, mtime); }
    try { await require(file)(req, res); }
    catch (e) { res.statusCode = 500; res.end(String(e)); }
    return;
  }

  let file = path.join(ROOT, pathname === "/" ? "index.html" : pathname);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`GlTV en http://localhost:${PORT}  (VIMEUS_API_KEY ${process.env.VIMEUS_API_KEY ? "cargada" : "NO configurada"})`));

// HTTP server for the traffic dashboard and its JSON API. No dependencies.
// Under Crew it binds 127.0.0.1:$PORT and, when KIROCREW_PROXY_SECRET is set, answers only requests the gateway signed.
//   GET /health            liveness for Crew's health check (never signed)
//   GET .../api/traffic    newest rows from data/traffic.jsonl as JSON (?limit=, default 200, max 1000)
//   GET .../api/status     data/status.json written by the last poll
//   GET .../api/net-log    latest hourly net-log entry, the last 24 entries and the after-action text
//   GET /...               static files from ui/
// The API routes match on their suffix so they also work behind a path prefix such as /apps/qsolink-crew.
import { createServer as httpServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseJsonl, summarize } from "./traffic.mjs";
import { parseNetLog } from "./netlog.mjs";
import { createProxyVerifier } from "./proxy-auth.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

export function createDashboard({ dataDir = join(root, "data"), uiDir = join(root, "ui"), proxySecret = "" } = {}) {
  const verify = createProxyVerifier(proxySecret);
  return httpServer(async (req, res) => {
    const send = (code, body, type = "application/json; charset=utf-8") => {
      res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
      res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    try {
      if (req.method !== "GET" && req.method !== "HEAD") return send(405, { error: "GET only" });
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname;
      if (path === "/health") return send(200, { ok: true });
      if (proxySecret) {
        const signed = verify({ method: req.method, target: req.url, signature: req.headers["x-kirocrew-proxy-v2"], nonce: req.headers["x-kirocrew-proxy-nonce"] });
        if (!signed) return send(401, { error: "unsigned request" });
      }
      if (path.endsWith("/api/traffic")) {
        const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit")) || 200));
        const text = await readFile(join(dataDir, "traffic.jsonl"), "utf8").catch(() => "");
        const all = parseJsonl(text);
        return send(200, { rows: all.slice(-limit).reverse(), summary: summarize(all) });
      }
      if (path.endsWith("/api/net-log")) {
        const entries = parseNetLog(await readFile(join(dataDir, "net-log.jsonl"), "utf8").catch(() => ""));
        const text = await readFile(join(dataDir, "net-log.txt"), "utf8").catch(() => "");
        return send(200, { latest: entries.at(-1) ?? null, entries: entries.slice(-24).reverse(), text });
      }
      if (path.endsWith("/api/status")) {
        const text = await readFile(join(dataDir, "status.json"), "utf8").catch(() => "null");
        return send(200, text.trim() || "null");
      }
      let rel;
      try {
        rel = decodeURIComponent(path);
      } catch {
        return send(400, { error: "bad path" });
      }
      if (rel.endsWith("/")) rel += "index.html";
      const file = normalize(join(uiDir, rel));
      if (!file.startsWith(uiDir + sep)) return send(404, "not found", "text/plain");
      const body = await readFile(file).catch(() => null);
      if (!body) return send(404, "not found", "text/plain");
      send(200, req.method === "HEAD" ? "" : body, TYPES[extname(file)] ?? "application/octet-stream");
    } catch {
      if (!res.headersSent) send(500, { error: "server error" });
      else res.end();
    }
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT) || 8790;
  const server = createDashboard({ dataDir: process.env.DATA_DIR || undefined, proxySecret: process.env.KIROCREW_PROXY_SECRET });
  server.listen(port, "127.0.0.1", () => console.log(`QSOLink Crew dashboard on http://127.0.0.1:${port}`));
}

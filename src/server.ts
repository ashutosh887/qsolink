// HTTP server for the site: serves the built page from site/dist and runs one line over the simulated link at /api/key.
import { createServer as httpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { handleDetailed, longLineGhost, type Agent } from "./gateway.ts";
import { directAgentWith, kiroAgent } from "./agents.ts";
import { adaptionFromEnv, limitAdaption, quotaFromEnv, type Adaption, type Quota } from "./adaption.ts";
import { ThrottledLink, createRadio } from "./transport.ts";
import { mayKey, type KissTransport } from "./kiss.ts";
import { BAUD, budgetFor, byteLength, modeFromEnv, type Mode } from "./budget.ts";
import { stationCallsign } from "./part97.ts";
import { readReport } from "./report.ts";
import { drillAgent, drillFromEnv, markHandled, markReply } from "./drill.ts";
import { exportAllowed, exportWinlink, readStored } from "./winlink.ts";

const SITE = resolve(fileURLToPath(new URL("../site/dist", import.meta.url)));
const MAX_LINE = 300;
const MAX_BODY = 2048;
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

interface ServerOptions {
  agent?: Agent;
  adaption?: Adaption | null; // model steps; defaults to ADAPTION_API_KEY with QSOLINK_ADAPTION=1, else none
  callsign?: string;
  mode?: Mode; // byte-budget mode; defaults to QSOLINK_MODE, then hf300
  quota?: Quota; // hourly caps on model-step requests; defaults to QSOLINK_ADAPTION_PER_IP_HOUR and QSOLINK_ADAPTION_GLOBAL_HOUR
  rateLimit?: number; // requests per minute per IP
  dropRate?: number;
  fadeRate?: number;
  webDir?: string; // static files to serve; defaults to the built site
  trafficLog?: string; // traffic.jsonl for GET /api/report; defaults to QSOLINK_TRAFFIC, then data/traffic.jsonl
  mailbox?: string; // MSG mailbox for the report; defaults to QSOLINK_MAILBOX
  drill?: boolean; // exercise mode: replies and stored messages are marked EXERCISE; defaults to QSOLINK_DRILL=1
  radioGraceMs?: number; // how long a reply waits to learn whether the TNC took its frame before answering "queued"; default 250
  radio?: KissTransport | null; // KISS transport for replies; defaults to createRadio() (QSOLINK_TRANSPORT=kiss, never on Vercel)
}

interface TimelineEvent { t: number; event: string; bytes?: number }

function envRate(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return process.env[name] !== undefined && Number.isFinite(v) && v >= 0 && v <= 1 ? v : fallback;
}

function pickAgent(adaption: Adaption | null): Agent {
  return process.env.QSOLINK_AGENT === "kiro" ? kiroAgent() : directAgentWith(adaption);
}

// The next line to key, taken from a ghost reply ("ERR:... KEY:<line> <CALLSIGN>").
function nextLineFrom(reply: string, callsign: string): string | null {
  const i = reply.indexOf(" KEY:");
  if (i < 0) return null;
  let s = reply.slice(i + 5);
  if (s.endsWith(" " + callsign)) s = s.slice(0, -(callsign.length + 1));
  return s.trim() || null;
}

// Vercel sets x-forwarded-for, whose first entry is the client; elsewhere it is client-controlled, so a local server uses the socket.
export function clientIp(headers: IncomingMessage["headers"], remote: string | undefined, onVercel = !!process.env.VERCEL): string {
  const fwd = onVercel ? String(headers["x-forwarded-for"] ?? "").split(",")[0].trim() : "";
  return fwd || remote || "?";
}

const MAX_TRACKED_IPS = 5000;

// A sliding one-minute window per IP, kept in this process. Each IP's list holds at most `limit` timestamps (a refused
// request is not recorded), expired entries are swept at most every 10 seconds, and the map never holds more than
// MAX_TRACKED_IPS addresses: past that the least recently seen go first.
export function slidingLimiter(limit: number, now: () => number = Date.now): (ip: string) => boolean {
  const hits = new Map<string, number[]>();
  let swept = 0;
  return (ip) => {
    const t = now();
    const recent = (hits.get(ip) ?? []).filter((x) => t - x < 60_000);
    const refuse = recent.length >= limit;
    if (!refuse) recent.push(t);
    hits.delete(ip); // re-insert so Map order is least recently seen first
    if (recent.length) hits.set(ip, recent);
    if (t - swept >= 10_000 || hits.size > MAX_TRACKED_IPS) {
      swept = t;
      for (const [k, v] of hits) if (t - v[v.length - 1] >= 60_000) hits.delete(k);
      while (hits.size > MAX_TRACKED_IPS) hits.delete(hits.keys().next().value as string);
    }
    return refuse;
  };
}

export function createServer(opts: ServerOptions = {}): Server {
  return httpServer(createHandler(opts));
}

// The request handler on its own, so a serverless function (api/key.mjs) can run it too.
export function createHandler(opts: ServerOptions = {}): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const adaption = opts.adaption === undefined ? adaptionFromEnv() : opts.adaption;
  const quota = opts.quota ?? quotaFromEnv();
  // The direct agent holds the model steps, so each request builds its own with its quota-limited copy.
  const sharedAgent = opts.agent ?? (process.env.QSOLINK_AGENT === "kiro" || !adaption ? pickAgent(adaption) : null);
  const callsign = opts.callsign?.trim() || stationCallsign(); // blank is unset: a reply is never sent unsigned
  const mode = opts.mode ?? modeFromEnv();
  const drill = opts.drill ?? drillFromEnv();
  const limit = opts.rateLimit ?? 20;
  const dropRate = opts.dropRate ?? envRate("QSOLINK_DROP_RATE", 0.05);
  const fadeRate = opts.fadeRate ?? envRate("QSOLINK_FADE_RATE", 0.08);
  const limited = slidingLimiter(limit);
  const adminLimited = slidingLimiter(12); // report and export: reading the logs is the costly part
  const radio = opts.radio === undefined ? createRadio(process.env, mode) : opts.radio; // throws without a licensed callsign: the server refuses to start

  // Hands the signed reply to the radio's bounded queue and never waits on the TNC for long: the HTTP reply goes out after at
  // most radioGraceMs, with "queued" when the TNC has not answered yet. A failure is logged and never changes the reply.
  // Only a loopback client (or a bearer token, QSOLINK_KISS_TOKEN) may key the transmitter; anyone else gets the reply and "refused".
  const graceMs = opts.radioGraceMs ?? 250;
  async function transmit(reply: string, allowed: boolean): Promise<"sent" | "failed" | "queued" | "refused" | null> {
    if (!radio) return null;
    if (!allowed) return "refused";
    const job = radio.send(reply).then(() => "sent" as const, (e: Error) => {
      console.error(`radio: not sent: ${e.message}`);
      return "failed" as const;
    });
    return Promise.race([job, new Promise<"queued">((r) => setTimeout(() => r("queued"), graceMs).unref())]);
  }
  const WEB = resolve(opts.webDir ?? SITE);

  return async (req, res) => {
    const send = (code: number, body: unknown, type = "application/json; charset=utf-8") => {
      res.writeHead(code, { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "no-store" });
      res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (url.pathname === "/api/report") {
        if (req.method !== "GET" && req.method !== "HEAD") return send(405, { error: "GET only" });
        if (!exportAllowed(req.socket?.remoteAddress, req.headers)) return send(403, { error: "the report is for the station's own operator" });
        if (adminLimited(req.socket?.remoteAddress ?? "?")) return send(429, { error: "too many report requests, wait a minute" });
        const md = await readReport({
          traffic: opts.trafficLog ?? process.env.QSOLINK_TRAFFIC ?? "data/traffic.jsonl",
          mailbox: opts.mailbox ?? process.env.QSOLINK_MAILBOX,
          callsign, limit: Number(url.searchParams.get("limit")) || undefined,
        });
        return send(200, req.method === "HEAD" ? "" : md, "text/markdown; charset=utf-8");
      }
      if (url.pathname === "/api/export/winlink") {
        if (req.method !== "GET" && req.method !== "HEAD") return send(405, { error: "GET only" });
        if (!exportAllowed(req.socket?.remoteAddress, req.headers)) return send(403, { error: "export is for the station's own operator" });
        if (adminLimited(req.socket?.remoteAddress ?? "?")) return send(429, { error: "too many export requests, wait a minute" });
        const file = opts.mailbox ?? process.env.QSOLINK_MAILBOX;
        if (!file) return send(404, { error: "QSOLINK_MAILBOX is not set" });
        const id = url.searchParams.get("id") ?? undefined;
        const text = exportWinlink(readStored(file), callsign, id);
        if (id !== undefined && !text) return send(404, { error: "no such message" });
        return send(200, req.method === "HEAD" ? "" : text, "text/plain; charset=us-ascii");
      }
      if (url.pathname === "/api/key") {
        if (req.method !== "POST") return send(405, { error: "POST only" });
        const ip = clientIp(req.headers, req.socket?.remoteAddress);
        if (limited(ip)) return send(429, { error: `The gateway takes ${limit} lines a minute. Wait a minute, then key the same line.` });
        // Collect bytes and decode once, so a multi-byte character split across chunks stays whole.
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of req) {
          const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += b.length;
          if (size > MAX_BODY) return send(413, { error: "body too large" });
          chunks.push(b);
        }
        let data: { line?: unknown; seed?: unknown } | null;
        try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return send(400, { error: "bad JSON" }); }
        if (data === null || typeof data !== "object" || typeof data.line !== "string") return send(400, { error: "line must be a string" });
        if (data.line.length > MAX_LINE) return send(400, { error: `line over ${MAX_LINE} chars` });
        const line = data.line.trim();
        const seed = typeof data.seed === "number" && Number.isFinite(data.seed) ? data.seed : Math.floor(Math.random() * 2 ** 32);
        const link = new ThrottledLink({ baud: BAUD[mode], dropRate, fadeRate, seed });

        const timeline: TimelineEvent[] = [];
        const up = await link.send(line);
        const upBytes = byteLength(up.status === "dropped" ? line : up.payload);
        timeline.push({ t: 0, event: "tx-start", bytes: byteLength(line) });
        if (up.status !== "delivered") {
          const cut = up.status === "cut";
          timeline.push({ t: up.ms, event: cut ? "tx-cut" : "tx-dropped" });
          // A line too long to repeat within the budget gets the TOO LONG ghost with a shorter valid KEY instead of itself.
          const short = longLineGhost(line, callsign, mode);
          const plain = short ?? `ERR:${cut ? "TX CUT" : "LINK DROPPED"} KEY:${line}`;
          const reply = drill ? markReply(plain, callsign, mode) : plain;
          return send(200, {
            status: cut ? "cut-up" : "lost-up",
            up: { ms: up.ms, bytes: cut ? byteLength(up.payload) : upBytes },
            reply, down: { ms: 0, bytes: 0 }, ghost: true, nextLine: (short && nextLineFrom(reply, callsign)) || line, timeline,
            ...(drill ? { drill: true } : {}),
          });
        }
        timeline.push({ t: up.ms, event: "tx-end" });
        const guard = adaption ? limitAdaption(adaption, quota, ip) : null;
        const base = sharedAgent ?? directAgentWith(guard?.adaption ?? null);
        const agent = drill ? drillAgent(base) : base;
        const handled = await handleDetailed(line, { agent, callsign, mode, adaption: guard?.adaption ?? null });
        const { reply, decisions, noSource, translated } = drill ? markHandled(handled, callsign, mode) : handled;
        const use = guard?.use() ?? null;
        const onAir = await transmit(reply, mayKey(req.socket?.remoteAddress, req.headers));
        const radioField = onAir ? { radio: onAir } : {};
        timeline.push({ t: up.ms, event: "gateway-reply", bytes: byteLength(reply) });
        const down = await link.send(reply);
        const ghost = reply.startsWith("ERR:");
        if (down.status !== "delivered") {
          const cut = down.status === "cut";
          const part = cut ? down.payload : "";
          timeline.push({ t: up.ms + down.ms, event: cut ? "rx-cut" : "rx-dropped" });
          return send(200, {
            status: "lost-down",
            up: { ms: up.ms, bytes: upBytes },
            // A lost ghost reply still names the corrected line, not the operator's own malformed one.
            reply: part, down: { ms: down.ms, bytes: byteLength(part) }, ghost: true,
            nextLine: (ghost && nextLineFrom(reply, callsign)) || line, timeline, decisions,
            ...(drill ? { drill: true } : {}),
            ...(noSource ? { noSource } : {}),
          ...(translated !== undefined ? { translated } : {}),
            ...radioField,
            ...(use ? { adaption: use } : {}),
          });
        }
        timeline.push({ t: up.ms + down.ms, event: "rx-end", bytes: byteLength(reply) });
        return send(200, {
          status: "ok",
          up: { ms: up.ms, bytes: upBytes },
          reply, down: { ms: down.ms, bytes: byteLength(reply) }, ghost,
          nextLine: ghost ? nextLineFrom(reply, callsign) : null,
          budget: budgetFor(mode), callsign, timeline, decisions,
          ...(drill ? { drill: true } : {}),
          ...(noSource ? { noSource } : {}),
          ...(translated !== undefined ? { translated } : {}),
          ...radioField,
          ...(use ? { adaption: use } : {}),
        });
      }

      if (req.method !== "GET" && req.method !== "HEAD") return send(405, { error: "GET only" });
      let rel: string;
      try { rel = decodeURIComponent(url.pathname); } catch { return send(400, "bad path", "text/plain"); }
      if (rel.includes("\0")) return send(400, "bad path", "text/plain");
      if (rel.endsWith("/")) rel += "index.html";
      else if (!extname(rel)) rel += ".html"; // clean page URLs: /demo serves demo.html
      const file = normalize(join(WEB, rel));
      if (file !== WEB && !file.startsWith(WEB + sep)) return send(404, "not found", "text/plain");
      const body = await readFile(file).catch(() => null);
      if (!body) return send(404, "not found", "text/plain");
      send(200, req.method === "HEAD" ? "" : body, TYPES[extname(file)] ?? "application/octet-stream");
    } catch (e) {
      console.error(`server: ${(e as Error)?.message ?? e}`);
      if (!res.headersSent) send(500, { error: "server error" });
      else res.end();
    }
  };
}

if (import.meta.main) {
  const port = Number(process.env.PORT) || 8787;
  // Loopback unless QSOLINK_HOST says otherwise: the report and the Winlink export hold other people's traffic.
  const host = process.env.QSOLINK_HOST?.trim() || "127.0.0.1";
  createServer().listen(port, host, () => console.log(`QSOLink on http://${host}:${port}`));
}

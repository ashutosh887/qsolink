// Optional KISS-over-TCP transport: AX.25 UI frames to a TNC such as Direwolf. Off unless QSOLINK_TRANSPORT=kiss.
import net from "node:net";
import { timingSafeEqual } from "node:crypto";
import { budgetFor, byteLength, DEFAULT_MODE, type Mode } from "./budget.ts";
import type { SendResult, Transport } from "./transport.ts";

export const FEND = 0xc0;
export const FESC = 0xdb;
export const TFEND = 0xdc;
export const TFESC = 0xdd;

const PID_NO_L3 = 0xf0;
const CTRL_UI = 0x03;
const CALL_RE = /^([A-Z0-9]{1,6})(?:-(\d{1,2}))?$/;

export function escapeKiss(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (const b of data) {
    if (b === FEND) out.push(FESC, TFEND);
    else if (b === FESC) out.push(FESC, TFESC);
    else out.push(b);
  }
  return Uint8Array.from(out);
}

// Inverse of escapeKiss. An escape followed by anything but TFEND/TFESC is malformed.
export function unescapeKiss(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < data.length; i++) {
    const b = data[i];
    if (b === FESC) {
      const n = data[++i];
      if (n === TFEND) out.push(FEND);
      else if (n === TFESC) out.push(FESC);
      else throw new Error("KISS: bad escape sequence");
    } else if (b === FEND) throw new Error("KISS: unescaped FEND inside frame");
    else out.push(b);
  }
  return Uint8Array.from(out);
}

// One KISS data frame for a TNC port: FEND, command byte (port in the high nibble, 0 = data), escaped body, FEND.
export function kissFrame(body: Uint8Array, port = 0): Uint8Array {
  const esc = escapeKiss(body);
  const out = new Uint8Array(esc.length + 3);
  out[0] = FEND;
  out[1] = (port & 0x0f) << 4;
  out.set(esc, 2);
  out[out.length - 1] = FEND;
  return out;
}

// Streaming decoder: feed raw socket chunks, get back the data-frame bodies (command byte removed).
export class KissDecoder {
  private buf: number[] = [];
  private open = false;

  push(chunk: Uint8Array): Uint8Array[] {
    const frames: Uint8Array[] = [];
    for (const b of chunk) {
      if (b === FEND) {
        if (this.open && this.buf.length > 1) {
          const cmd = this.buf[0];
          if ((cmd & 0x0f) === 0) {
            try {
              frames.push(unescapeKiss(Uint8Array.from(this.buf.slice(1))));
            } catch {
              // drop a malformed frame and resync on the next FEND
            }
          }
        }
        this.buf = [];
        this.open = true;
      } else if (this.open) this.buf.push(b);
    }
    return frames;
  }
}

export interface Callsign {
  call: string;
  ssid: number;
}

export function parseCallsign(raw: string): Callsign {
  const m = CALL_RE.exec(raw.trim().toUpperCase());
  if (!m) throw new Error(`bad callsign: ${raw}`);
  const ssid = m[2] ? Number(m[2]) : 0;
  if (ssid > 15) throw new Error(`bad SSID in callsign: ${raw}`);
  return { call: m[1], ssid };
}

// A licensed callsign has a digit. N0CALL is the placeholder default and never keys a radio.
export function isKeyableCallsign(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const { call } = parseCallsign(raw);
    return /\d/.test(call) && call !== "N0CALL";
  } catch {
    return false;
  }
}

function addressBytes(c: Callsign, flags: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 6; i++) out.push((c.call.charCodeAt(i) || 0x20) << 1);
  out.push(flags | (c.ssid << 1));
  return out;
}

// AX.25 UI frame without FCS (the TNC adds it): destination, source, control 0x03, PID 0xF0, info.
export function buildUiFrame(dest: string, src: string, info: Uint8Array): Uint8Array {
  const d = parseCallsign(dest);
  const s = parseCallsign(src);
  const head = [...addressBytes(d, 0xe0), ...addressBytes(s, 0x61), CTRL_UI, PID_NO_L3];
  const out = new Uint8Array(head.length + info.length);
  out.set(head);
  out.set(info, head.length);
  return out;
}

function readAddress(b: Uint8Array, at: number): Callsign {
  let call = "";
  for (let i = 0; i < 6; i++) call += String.fromCharCode(b[at + i] >> 1);
  return { call: call.trimEnd(), ssid: (b[at + 6] >> 1) & 0x0f };
}

export interface UiFrame {
  dest: Callsign;
  src: Callsign;
  info: Uint8Array;
}

// Parse a UI frame with no digipeaters. Anything else is rejected.
export function parseUiFrame(frame: Uint8Array): UiFrame {
  if (frame.length < 16) throw new Error("AX.25: frame too short");
  if (!(frame[13] & 0x01)) throw new Error("AX.25: digipeater paths are not supported");
  if (frame[14] !== CTRL_UI || frame[15] !== PID_NO_L3) throw new Error("AX.25: not a UI frame with PID F0");
  return { dest: readAddress(frame, 0), src: readAddress(frame, 7), info: frame.slice(16) };
}

export function fmtCall(c: Callsign): string {
  return c.ssid ? `${c.call}-${c.ssid}` : c.call;
}

export interface KissOptions {
  host?: string;
  port?: number;
  callsign?: string; // station callsign, source address of every frame
  mode?: Mode;
  dest?: string; // destination address, default QSOLNK
  tncPort?: number;
  baud?: number;
  connectTimeoutMs?: number;
  maxQueue?: number; // frames waiting for the TNC; past it the oldest is dropped, default 4
}

// Who may key the transmitter through the HTTP server. With QSOLINK_KISS_TOKEN set, only a matching bearer token. Without
// it, only a direct loopback client with a loopback Host (a forwarded request or a rebound hostname is refused), so a
// station that exposes the server on a network keys nothing for strangers: the control operator is whoever is at the station.
export function mayKey(
  remote: string | undefined,
  headers: { authorization?: string; host?: string; "x-forwarded-for"?: string | string[]; forwarded?: string },
  env: Record<string, string | undefined> = process.env,
): boolean {
  const token = env.QSOLINK_KISS_TOKEN;
  if (token) {
    const got = Buffer.from(headers.authorization ?? "");
    const want = Buffer.from(`Bearer ${token}`);
    return got.length === want.length && timingSafeEqual(got, want);
  }
  if (headers["x-forwarded-for"] !== undefined || headers.forwarded !== undefined) return false;
  const host = (headers.host ?? "").replace(/:\d+$/, "").toLowerCase();
  return (host === "localhost" || host === "127.0.0.1" || host === "[::1]")
    && (remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1");
}

// Sends each payload as one AX.25 UI frame through a KISS TNC on TCP. Refuses to key without a station callsign.
export class KissTransport implements Transport {
  private host: string;
  private port: number;
  private callsign: string;
  private mode: Mode;
  private dest: string;
  private tncPort: number;
  private connectTimeoutMs: number;
  private sock: net.Socket | null = null;
  private maxQueue: number;
  private queue: { payload: string; resolve: (r: SendResult) => void; reject: (e: unknown) => void }[] = [];
  private draining = false;

  constructor(opts: KissOptions = {}) {
    if (!isKeyableCallsign(opts.callsign)) {
      throw new Error("KISS transport refused: set QSOLINK_CALLSIGN to your licensed callsign (47 CFR 97.119)");
    }
    this.callsign = opts.callsign!.trim().toUpperCase();
    this.host = opts.host ?? "127.0.0.1";
    this.port = opts.port ?? 8001;
    this.mode = opts.mode ?? DEFAULT_MODE;
    this.dest = opts.dest ?? "QSOLNK";
    this.tncPort = opts.tncPort ?? 0;
    this.connectTimeoutMs = opts.connectTimeoutMs ?? 5000;
    this.maxQueue = Math.max(1, opts.maxQueue ?? 4);
    parseCallsign(this.dest);
  }

  // Queued: one frame at a time, in call order. A failed send does not block the ones behind it. The queue holds at most
  // maxQueue waiting frames; past that the oldest waiting frame is dropped, logged, and its promise rejects.
  send(payload: string): Promise<SendResult> {
    return new Promise((resolve, reject) => {
      this.queue.push({ payload, resolve, reject });
      while (this.queue.length > this.maxQueue) {
        const old = this.queue.shift()!;
        console.error(`radio: queue full (${this.maxQueue}), oldest frame dropped`);
        old.reject(new Error("KISS queue full: oldest frame dropped"));
      }
      void this.drain();
    });
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      for (let job = this.queue.shift(); job; job = this.queue.shift()) {
        try { job.resolve(await this.transmit(job.payload)); } catch (e) { job.reject(e); }
      }
    } finally {
      this.draining = false;
    }
  }

  close(): void {
    this.sock?.destroy();
    this.sock = null;
  }

  private async transmit(payload: string): Promise<SendResult> {
    const max = budgetFor(this.mode);
    const size = byteLength(payload);
    if (size > max) throw new Error(`KISS transport refused: ${size} bytes is over the ${max}-byte ${this.mode} budget`);
    if (payload !== this.callsign && !payload.endsWith(` ${this.callsign}`)) {
      throw new Error("KISS transport refused: reply does not end with the station callsign (47 CFR 97.119)");
    }
    const frame = kissFrame(buildUiFrame(this.dest, this.callsign, new TextEncoder().encode(payload)), this.tncPort);
    const sock = await this.connect();
    const t0 = Date.now();
    await new Promise<void>((resolve, reject) => sock.write(frame, (e) => (e ? reject(e) : resolve())));
    return { status: "delivered", payload, ms: Date.now() - t0 };
  }

  private connect(): Promise<net.Socket> {
    if (this.sock && !this.sock.destroyed) return Promise.resolve(this.sock);
    return new Promise((resolve, reject) => {
      const s = net.connect({ host: this.host, port: this.port });
      const timer = setTimeout(() => s.destroy(new Error("KISS connect timeout")), this.connectTimeoutMs);
      s.once("connect", () => {
        clearTimeout(timer);
        s.on("error", () => s.destroy());
        s.on("close", () => {
          if (this.sock === s) this.sock = null;
        });
        s.on("data", () => undefined); // a TNC may send received frames; this gateway only transmits
        this.sock = s;
        resolve(s);
      });
      s.once("error", (e) => {
        clearTimeout(timer);
        reject(e);
      });
    });
  }
}

// Transport interface and the simulated 300-baud link with fades and drops; the KISS transport is built here only when QSOLINK_TRANSPORT=kiss.
import { airtimeMs, BAUD, DEFAULT_MODE, modeFromEnv, type Mode } from "./budget.ts";
import { KissTransport } from "./kiss.ts";

// A Transport carries one line each way. The default ThrottledLink never transmits on air.
export interface Transport {
  send(payload: string): Promise<SendResult>;
}

export type SendResult =
  | { status: "delivered"; payload: string; ms: number }
  | { status: "cut"; payload: string; ms: number } // fade mid-message: only a prefix arrived
  | { status: "dropped"; ms: number }; // lost packet: nothing arrived

interface LinkOptions {
  baud?: number; // bits per second, default the default mode's rate (BAUD in budget.ts)
  dropRate?: number; // 0..1
  fadeRate?: number; // 0..1, chance a message fades regardless of length
  fadePerByte?: number; // 0..1, chance per byte on air, so longer transmissions fade more often
  seed?: number;
}

// Small seeded PRNG (mulberry32) so runs are repeatable.
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export { airtimeMs };

// Simulated link. Reports the airtime it would take instead of sleeping, so tests and proof runs stay fast.
export class ThrottledLink implements Transport {
  private rand: () => number;
  private baud: number;
  private dropRate: number;
  private fadeRate: number;
  private fadePerByte: number;

  constructor(opts: LinkOptions = {}) {
    this.baud = opts.baud ?? BAUD[DEFAULT_MODE];
    this.dropRate = opts.dropRate ?? 0;
    this.fadeRate = opts.fadeRate ?? 0;
    this.fadePerByte = opts.fadePerByte ?? 0;
    this.rand = rng(opts.seed ?? 1);
  }

  async send(payload: string): Promise<SendResult> {
    const bytes = new TextEncoder().encode(payload);
    if (this.rand() < this.dropRate) return { status: "dropped", ms: airtimeMs(bytes.length, this.baud) };
    const fade = 1 - (1 - this.fadeRate) * (1 - this.fadePerByte) ** bytes.length;
    if (this.rand() < fade && bytes.length > 1) {
      const keep = 1 + Math.floor(this.rand() * (bytes.length - 1));
      const part = new TextDecoder().decode(bytes.slice(0, keep)).replace(/\uFFFD+$/, "");
      return { status: "cut", payload: part, ms: airtimeMs(keep, this.baud) };
    }
    return { status: "delivered", payload, ms: airtimeMs(bytes.length, this.baud) };
  }
}

// The KISS transport built from the environment. Throws without a licensed callsign. The mode defaults to QSOLINK_MODE.
function kissFromEnv(env: Record<string, string | undefined>, mode?: Mode): KissTransport {
  const port = env.QSOLINK_KISS_PORT ? Number(env.QSOLINK_KISS_PORT) : undefined;
  if (port !== undefined && !(Number.isInteger(port) && port >= 1 && port <= 65535)) {
    throw new Error(`QSOLINK_KISS_PORT=${env.QSOLINK_KISS_PORT} is not a port from 1 to 65535`);
  }
  return new KissTransport({ host: env.QSOLINK_KISS_HOST || undefined, port, callsign: env.QSOLINK_CALLSIGN, mode: mode ?? modeFromEnv(env) });
}

// The KISS radio transport for the gateway, or null when QSOLINK_TRANSPORT is not kiss.
// Throws without a licensed callsign. On Vercel it logs an error and returns null: the public function opens no TCP socket.
export function createRadio(env: Record<string, string | undefined> = process.env, mode?: Mode): KissTransport | null {
  if (env.QSOLINK_TRANSPORT?.toLowerCase() !== "kiss") return null;
  if (env.VERCEL) {
    console.error("QSOLINK_TRANSPORT=kiss ignored: the public Vercel function never opens a TCP socket to a TNC");
    return null;
  }
  return kissFromEnv(env, mode);
}

// The simulated link unless QSOLINK_TRANSPORT=kiss. KISS needs QSOLINK_CALLSIGN and throws without a licensed one.
export function createTransport(env: Record<string, string | undefined> = process.env, mode?: Mode): Transport {
  if (env.QSOLINK_TRANSPORT?.toLowerCase() !== "kiss") return new ThrottledLink({ seed: 1, baud: BAUD[mode ?? modeFromEnv(env)] });
  return kissFromEnv(env, mode);
}

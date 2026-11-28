// A Transport carries one line each way. Nothing here transmits on air.
interface Transport {
  send(payload: string): Promise<SendResult>;
}

type SendResult =
  | { status: "delivered"; payload: string; ms: number }
  | { status: "cut"; payload: string; ms: number } // fade mid-message: only a prefix arrived
  | { status: "dropped"; ms: number }; // lost packet: nothing arrived

interface LinkOptions {
  baud?: number; // bits per second, default 300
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

// Async serial framing: 10 bits per byte (start + 8 data + stop).
export function airtimeMs(bytes: number, baud: number): number {
  return Math.round((bytes * 10 * 1000) / baud);
}

// Simulated link. Reports the airtime it would take instead of sleeping, so tests and proof runs stay fast.
export class ThrottledLink implements Transport {
  private rand: () => number;
  private baud: number;
  private dropRate: number;
  private fadeRate: number;
  private fadePerByte: number;

  constructor(opts: LinkOptions = {}) {
    this.baud = opts.baud ?? 300;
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

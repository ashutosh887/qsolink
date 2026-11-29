// Bell 103 style FSK for a reply string at 300 baud: a pure bit/frequency schedule plus opt-in WebAudio playback.
// Framing matches src/budget.ts: start bit (space), 8 data bits LSB first, stop bit (mark), 10 bits per byte.
// The gateway answers, so playback defaults to the Bell 103 ANSWER pair (space 2025 Hz, mark 2225 Hz).
// The ORIGINATE pair (space 1070 Hz, mark 1270 Hz) is available for operator lines.

export const BAUD = 300;
export const BITS_PER_BYTE = 10;
export const PAIRS = {
  originate: { space: 1070, mark: 1270 },
  answer: { space: 2025, mark: 2225 },
} as const;
export type Pair = keyof typeof PAIRS;

export interface Symbol {
  bit: 0 | 1;
  hz: number;
  startS: number;
  durS: number;
}

// First `maxBytes` UTF-8 bytes of text, or all of it when maxBytes is omitted.
export function framedBytes(text: string, maxBytes?: number): Uint8Array {
  const all = new TextEncoder().encode(text);
  return maxBytes === undefined ? all : all.slice(0, Math.max(0, maxBytes));
}

// One byte as 10 bits: start 0, data LSB first, stop 1.
export function byteBits(b: number): (0 | 1)[] {
  const bits: (0 | 1)[] = [0];
  for (let i = 0; i < 8; i++) bits.push(((b >> i) & 1) as 0 | 1);
  bits.push(1);
  return bits;
}

// The full tone schedule for a reply: one symbol per bit, back to back from t=0.
export function schedule(text: string, opts: { pair?: Pair; baud?: number; maxBytes?: number } = {}): Symbol[] {
  const { pair = "answer", baud = BAUD, maxBytes } = opts;
  const { space, mark } = PAIRS[pair];
  const dur = 1 / baud;
  const out: Symbol[] = [];
  let i = 0;
  for (const b of framedBytes(text, maxBytes)) {
    for (const bit of byteBits(b)) {
      out.push({ bit, hz: bit ? mark : space, startS: i * dur, durS: dur });
      i++;
    }
  }
  return out;
}

export function durationSeconds(text: string, opts: { baud?: number; maxBytes?: number } = {}): number {
  return (framedBytes(text, opts.maxBytes).length * BITS_PER_BYTE) / (opts.baud ?? BAUD);
}

export const SHORT_BYTES = 24; // short mode: about 0.8 s, so a demo never blocks on a 256-byte reply (8.5 s)

export interface Playback {
  stop: () => void;
  done: Promise<void>;
  seconds: number;
}

// Plays the schedule as one phase-continuous oscillator (no clicks between bits). Call only after the user
// turned Sound on, from or after a user gesture; pass the page's existing AudioContext.
export function play(ctx: AudioContext, text: string, opts: { pair?: Pair; short?: boolean; maxBytes?: number; volume?: number } = {}): Playback {
  const maxBytes = opts.maxBytes ?? (opts.short ? SHORT_BYTES : undefined);
  const syms = schedule(text, { pair: opts.pair, maxBytes });
  if (syms.length === 0) return { stop() {}, done: Promise.resolve(), seconds: 0 };
  if (ctx.state === "suspended") void ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  gain.gain.value = opts.volume ?? 0.04;
  osc.connect(gain).connect(ctx.destination);
  const t0 = ctx.currentTime + 0.02;
  for (const s of syms) osc.frequency.setValueAtTime(s.hz, t0 + s.startS);
  const seconds = syms.length / BAUD;
  let finished = false;
  let resolve!: () => void;
  const done = new Promise<void>((r) => (resolve = r));
  const finish = () => {
    if (finished) return;
    finished = true;
    resolve();
  };
  osc.onended = finish;
  osc.start(t0);
  osc.stop(t0 + seconds);
  return {
    seconds,
    done,
    stop() {
      if (finished) return;
      try { gain.gain.setValueAtTime(0, ctx.currentTime); osc.stop(); } catch { /* already stopped */ }
      osc.disconnect();
      finish();
    },
  };
}

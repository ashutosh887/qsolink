// Per-mode byte budgets. 256 bytes at 300 baud is QSOLink's own setting, not a protocol limit.
export type Mode = "hf300" | "hf1200" | "vara";

export const BUDGETS: Record<Mode, number> = {
  hf300: 256,
  hf1200: 1024,
  vara: 4096,
};

export const DEFAULT_MODE: Mode = "hf300";
export const CUT_MARK = "…TX CUT";

// Baud per mode. hf300 is the 300-baud link the demo simulates; the others are the rates their budgets assume.
export const BAUD: Record<Mode, number> = {
  hf300: 300,
  hf1200: 1200,
  vara: 4800,
};

// Async serial framing: one start bit, 8 data bits, one stop bit = 10 bits on the wire per byte.
export const BITS_PER_BYTE = 10;

// Seconds of airtime for a payload of `bytes` bytes at `baud` (default: the mode's rate).
export function airtimeSeconds(bytes: number, mode: Mode = DEFAULT_MODE, baud: number = BAUD[mode]): number {
  return (bytes * BITS_PER_BYTE) / baud;
}

export function airtimeMs(bytes: number, baud: number): number {
  return Math.round((bytes * BITS_PER_BYTE * 1000) / baud);
}

export function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

// The station's mode from QSOLINK_MODE. Unset or unknown gives the default; an unknown value is logged once, since the
// hook scripts read the same variable and would otherwise enforce a different budget than the gateway.
let warned = false;
export function modeFromEnv(env: Record<string, string | undefined> = process.env): Mode {
  const m = env.QSOLINK_MODE?.trim();
  if (!m) return DEFAULT_MODE;
  if (Object.hasOwn(BUDGETS, m)) return m as Mode;
  if (!warned) { warned = true; console.error(`QSOLINK_MODE=${m} is not one of ${Object.keys(BUDGETS).join(", ")}; using ${DEFAULT_MODE}`); }
  return DEFAULT_MODE;
}

export function budgetFor(mode: Mode = DEFAULT_MODE): number {
  return BUDGETS[mode];
}

export function withinBudget(reply: string, mode: Mode = DEFAULT_MODE): boolean {
  return byteLength(reply) <= budgetFor(mode);
}

// The longest prefix of `s` within `max` bytes that does not split a UTF-8 character.
export function clipBytes(s: string, max: number): string {
  let out = "";
  let used = 0;
  for (const ch of s) {
    used += byteLength(ch);
    if (used > max) break;
    out += ch;
  }
  return out;
}

// Cut a reply to fit, marking the cut. The result is always within `max` bytes and never splits a UTF-8 character.
// When `max` has no room for the cut mark, the reply is cut without it.
export function fitToBudget(reply: string, mode: Mode = DEFAULT_MODE, max: number = budgetFor(mode)): string {
  if (byteLength(reply) <= max) return reply;
  const room = max - byteLength(CUT_MARK);
  if (room < 0) return clipBytes(reply, Math.max(max, 0));
  return clipBytes(reply, room) + CUT_MARK;
}

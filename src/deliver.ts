// EMAIL delivery over a dependency-free SMTP client (MailHog in the demo) and the per-callsign MSG mailbox.
import { connect } from "node:net";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { stationCallsign } from "./part97.ts";
import { radiogramTag, renderRadiogram, type Radiogram } from "./templates.ts";

type Env = Record<string, string | undefined>;

export interface MailboxEntry {
  id: string;
  to: string;
  text: string;
  via: string;
  at: string;
}

// An agent file passes "${VAR}" through unexpanded when VAR is unset; treat that as unset.
function setting(env: Env, name: string): string | undefined {
  const v = env[name];
  return v && !v.startsWith("${") ? v : undefined;
}

const oneLine = (s: string) => s.replace(/[\r\n\u0085\u2028\u2029]+/g, " ");

// A plain mailbox address: no angle brackets, spaces, quotes or control characters, so it cannot end an SMTP command or start a header.
const ADDRESS = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
export const isAddress = (s: string): boolean => s.length <= 254 && ADDRESS.test(s);

// Speak SMTP to host:port. Rejects on a non-2xx/3xx reply, a socket error or a timeout.
export function smtpSend(
  opts: { host: string; port: number; from: string; to: string; subject: string; body: string; timeoutMs?: number },
): Promise<void> {
  const { host, port, from, to, subject, body } = opts;
  if (!isAddress(to) || !isAddress(from)) return Promise.reject(new Error("smtp: bad address"));
  const data = [
    `From: <${oneLine(from)}>`,
    `To: <${oneLine(to)}>`,
    `Subject: ${oneLine(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    "",
    oneLine(body),
  ].join("\r\n").replace(/^\./gm, ".."); // dot-stuffing (RFC 5321 4.5.2)
  const steps: [string | null, number][] = [
    [null, 220],
    ["HELO qsolink", 250],
    [`MAIL FROM:<${oneLine(from)}>`, 250],
    [`RCPT TO:<${oneLine(to)}>`, 250],
    ["DATA", 354],
    [`${data}\r\n.`, 250],
    ["QUIT", 221],
  ];
  return new Promise((resolve, reject) => {
    const sock = connect({ host, port });
    let buf = "";
    let i = 0;
    const done = (err?: Error) => {
      clearTimeout(timer);
      sock.destroy();
      err ? reject(err) : resolve();
    };
    const timer = setTimeout(() => done(new Error("smtp timeout")), opts.timeoutMs ?? 5000);
    sock.setEncoding("utf8");
    sock.on("error", done);
    sock.on("close", () => i < steps.length && done(new Error("smtp closed early")));
    sock.on("data", (chunk: string) => {
      buf += chunk;
      let nl: number;
      while ((nl = buf.indexOf("\r\n")) >= 0) {
        const reply = buf.slice(0, nl);
        buf = buf.slice(nl + 2);
        if (/^\d{3}-/.test(reply)) continue; // continuation of a multi-line reply
        if (Number(reply.slice(0, 3)) !== steps[i][1]) return done(new Error(`smtp: ${reply}`));
        i += 1;
        if (i === steps.length) return done();
        sock.write(steps[i][0] + "\r\n");
      }
    });
  });
}

// The next mailbox number. Counting lines reuses ids once a line is removed or the file is deleted,
// so the highest number ever issued is kept in a sidecar file and the next one is above both it and any id in the mailbox.
function nextNumber(file: string): number {
  let high = 0;
  try { high = Number(readFileSync(file + ".seq", "utf8")) || 0; } catch { /* no counter yet */ }
  for (const m of readAll(file)) high = Math.max(high, Number(/^M(\d+)$/.exec(m.id)?.[1]) || 0);
  return high + 1;
}

// Queue a message in the mailbox file. Returns the entry with its id (M1, M2, ...), never reused.
export function storeMessage(file: string, to: string, text: string, via: string, num = nextNumber(file)): MailboxEntry {
  mkdirSync(dirname(file), { recursive: true });
  const id = `M${num}`;
  writeFileSync(file + ".seq", String(num));
  const entry: MailboxEntry = { id, to, text, via, at: new Date().toISOString() };
  appendFileSync(file, JSON.stringify(entry) + "\n");
  return entry;
}

function readAll(file: string): MailboxEntry[] {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return [];
  }
  return text.split("\n").filter(Boolean).flatMap((l) => {
    try { return [JSON.parse(l) as MailboxEntry]; } catch { return []; }
  });
}

// Messages waiting for one callsign, oldest first.
export function readMailbox(file: string, callsign: string): MailboxEntry[] {
  return readAll(file).filter((m) => m.to === callsign);
}

// Send the email when QSOLINK_SMTP_HOST is set; otherwise acknowledge only. Throws if the server refuses.
// A precedence goes into the subject and an ICS213 format lays the body out as the General Message line.
export async function deliverEmail(to: string, subject: string, body: string, env: Env = process.env, rg: Radiogram = {}): Promise<string> {
  if (!isAddress(to)) throw new Error("bad address");
  const host = setting(env, "QSOLINK_SMTP_HOST");
  const tag = radiogramTag(rg);
  if (!host) return `QUEUED EMAIL TO ${to}${tag}`;
  const port = Number(setting(env, "QSOLINK_SMTP_PORT")) || 1025;
  const from = stationCallsign(env);
  await smtpSend({
    host, port, from: `${from.toLowerCase().replace("/", "-")}@qsolink.local`, to,
    subject: rg.precedence ? `[${rg.precedence}] ${subject}` : subject,
    body: renderRadiogram({ ...rg, to, from, subject, text: body, at: new Date() }),
  });
  return `SENT EMAIL TO ${to}${tag}`;
}

// Store the message when QSOLINK_MAILBOX is set; otherwise acknowledge only. The radiogram number is the mailbox number.
export function deliverMessage(callsign: string, text: string, env: Env = process.env, rg: Radiogram = {}): string {
  const file = setting(env, "QSOLINK_MAILBOX");
  if (!file) return `QUEUED MSG TO ${callsign}${radiogramTag(rg)}`;
  const from = stationCallsign(env);
  const nr = nextNumber(file);
  const m = storeMessage(file, callsign, renderRadiogram({ ...rg, to: callsign, from, text, nr, at: new Date() }), from, nr);
  return `STORED MSG ${m.id} FOR ${callsign}${radiogramTag({ ...rg, nr })}`;
}

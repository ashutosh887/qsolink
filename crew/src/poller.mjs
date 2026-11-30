// Poll logic: send each inbox/*.txt line to the QSOLink gateway, write the reply to outbox/ and log a traffic row.
// Retries are left to the next run by keeping the inbox file in place.
// A reply goes to outbox/<stem>-<inbox mtime in ms>.txt, so a reused inbox name (W1AW.txt again) never meets an older reply.
// A run with a deadline never starts a request that could outlast it, so the cron script's kill never lands mid-request.
import { appendFile, mkdir, readFile, readdir, rename, rm, stat, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { makeRow, toJsonl } from "./traffic.mjs";

const MAX_LINE = 300; // the gateway rejects longer lines
const EXAMPLE = "WX:97035";

function exists(p) {
  return access(p).then(() => true, () => false);
}

// One POST to <url>/api/key. Result kinds:
//   reply    the gateway answered; data has reply, ghost, nextLine
//   rejected the gateway refused this line for good (4xx other than 429)
//   retry    gateway unreachable, rate limited or failing; leave the file for the next run
export async function callGateway({ url, line, fetchImpl = fetch, timeoutMs = 150_000 }) {
  const endpoint = url.replace(/\/+$/, "") + "/api/key";
  let res;
  try {
    res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ line }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    return { kind: "retry", message: `gateway unreachable: ${e?.cause?.code ?? e?.name ?? "error"}` };
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON body: falls through to the status checks below
  }
  if (res.status === 429 || res.status >= 500) return { kind: "retry", message: `gateway status ${res.status}` };
  if (!res.ok) return { kind: "rejected", message: String(data?.error ?? `status ${res.status}`) };
  if (!data || typeof data.reply !== "string") return { kind: "retry", message: "gateway sent no reply field" };
  return { kind: "reply", data };
}

// The line is the first non-empty line of the file. Extra lines are ignored: one operator line per file.
export function lineFrom(text) {
  return text.split(/\r?\n/).map((l) => l.trim()).find((l) => l) ?? "";
}

// outbox name for an inbox file: same file, same name after a crash; a rewritten file gets a new name
export function outboxName(file, mtimeMs) {
  return `${file.replace(/\.[^.]*$/, "")}-${Math.round(mtimeMs)}.txt`;
}

// Gateway-down notice state in data/gateway-down: "down" on the first failed poll, "recovered" on the first good poll after, null otherwise.
export async function gatewayNotice(data, failed) {
  const marker = join(data, "gateway-down");
  const wasDown = await exists(marker);
  if (failed && !wasDown) {
    await mkdir(data, { recursive: true });
    await writeFile(marker, "");
    return "down";
  }
  if (!failed && wasDown) {
    await rm(marker, { force: true });
    return "recovered";
  }
  return null;
}

async function moveToDone(inbox, file, now) {
  const done = join(inbox, "done");
  await mkdir(done, { recursive: true });
  let target = join(done, file);
  if (await exists(target)) target = join(done, `${now}-${file}`);
  await rename(join(inbox, file), target);
}

export async function pollOnce(opts = {}) {
  const {
    inbox,
    outbox,
    data,
    url = "http://localhost:8787",
    callsign = "N0CALL",
    fetchImpl = fetch,
    now = () => Date.now(),
    max = 10,
    minAgeMs = 1000,
    timeoutMs = 150_000,
    deadline = Infinity, // absolute time on the now() clock after which no request may still be running
  } = opts;
  if (!inbox || !outbox || !data) throw new Error("inbox, outbox and data directories are required");
  await Promise.all([inbox, outbox, data, join(inbox, "done")].map((d) => mkdir(d, { recursive: true })));

  const names = (await readdir(inbox, { withFileTypes: true }))
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".txt"))
    .map((e) => e.name)
    .sort();

  const result = { pending: names.length, processed: 0, rows: [], error: null, deferred: false, notice: null };
  for (const file of names) {
    if (result.processed >= max) break;
    if (now() + timeoutMs > deadline) {
      result.deferred = true; // the next request might not finish in time; its line stays in the inbox
      break;
    }
    const { mtimeMs } = await stat(join(inbox, file));
    if (now() - mtimeMs < minAgeMs) continue; // still being written

    const outName = outboxName(file, mtimeMs);
    const outPath = join(outbox, outName);
    // A crash after the outbox write must not cost a second gateway call or a duplicate row.
    if (await exists(outPath)) {
      await moveToDone(inbox, file, now());
      continue;
    }

    const line = lineFrom(await readFile(join(inbox, file), "utf8"));
    let reply;
    let nextLine = null;
    let rejected = false;
    if (line.length > MAX_LINE) {
      reply = `ERR:LINE OVER ${MAX_LINE} CHARS KEY:${EXAMPLE} ${callsign}`;
      rejected = true;
    } else {
      const r = await callGateway({ url, line, fetchImpl, timeoutMs });
      if (r.kind === "retry") {
        result.error = r.message;
        break;
      }
      if (r.kind === "rejected") {
        reply = `ERR:REJECTED KEY:${EXAMPLE} ${callsign}`;
        rejected = true;
      } else {
        reply = r.data.reply;
        nextLine = typeof r.data.nextLine === "string" ? r.data.nextLine : null;
      }
    }

    const row = makeRow({ time: now(), file: outName, line, reply, nextLine, rejected });
    await writeFile(outPath, reply + "\n");
    await appendFile(join(data, "traffic.jsonl"), toJsonl(row));
    await moveToDone(inbox, file, now());
    result.rows.push(row);
    result.processed++;
  }

  result.pending = Math.max(0, names.length - result.processed);
  result.notice = await gatewayNotice(data, result.error !== null);
  const status = { time: new Date(now()).toISOString(), ok: result.error === null, gateway: url, processed: result.processed, pending: result.pending, error: result.error };
  const tmp = join(data, "status.json.tmp");
  await writeFile(tmp, JSON.stringify(status) + "\n");
  await rename(tmp, join(data, "status.json"));
  return result;
}

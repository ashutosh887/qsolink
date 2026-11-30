// Entry point for the cron command: one pass over data/inbox/*.txt. Exit 1 when the gateway could not be reached.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pollOnce } from "./poller.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Crew starts cron commands in an unrelated directory, so the app's own .env is read by path.
try {
  process.loadEnvFile(join(root, ".env"));
} catch {
  // no .env: defaults and the environment apply
}
const env = process.env;
const started = Date.now();
// scripts/poll.py kills the poll at 170 s; the budget leaves room for startup and the final writes.
const budgetMs = Number(env.QSOLINK_POLL_BUDGET_MS) || 160_000;

const result = await pollOnce({
  inbox: env.INBOX_DIR || join(root, "data", "inbox"),
  outbox: env.OUTBOX_DIR || join(root, "data", "outbox"),
  data: env.DATA_DIR || join(root, "data"),
  url: env.QSOLINK_URL || "http://localhost:8787",
  callsign: env.QSOLINK_CALLSIGN || "N0CALL",
  max: Number(env.QSOLINK_MAX_PER_RUN) || 10,
  timeoutMs: Number(env.QSOLINK_TIMEOUT_MS) || 150_000,
  deadline: started + budgetMs,
});

console.log(JSON.stringify({ processed: result.processed, pending: result.pending, deferred: result.deferred, ghosts: result.rows.filter((r) => r.status !== "ok").length, error: result.error, notice: result.notice }));
process.exit(result.error ? 1 : 0);

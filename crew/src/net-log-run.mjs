// Entry point for the net-log cron script: writes one net-log entry for the window since the last one and prints a JSON result.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { budgetForMode, writeNetLog } from "./netlog.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
try {
  process.loadEnvFile(join(root, ".env"));
} catch {
  // no .env: defaults and the environment apply
}
const env = process.env;
const result = await writeNetLog({
  data: env.DATA_DIR || join(root, "data"),
  outbox: env.OUTBOX_DIR || join(root, "data", "outbox"),
  budget: Number(env.QSOLINK_BUDGET_BYTES) || budgetForMode(env.QSOLINK_MODE),
});
console.log(JSON.stringify(result));

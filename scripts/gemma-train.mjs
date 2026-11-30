// Uploads data/gemma-squeeze.jsonl to the model host, starts an AutoScientist LoRA run on Gemma 4 31B, and polls it. State is kept in data/gemma-run.json.
// Usage: node --env-file=.env scripts/gemma-train.mjs upload | recommend | run | status | download
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "data", "gemma-squeeze.jsonl");
const STATE = join(ROOT, "data", "gemma-run.json");
const BASE = "https://api.prod.adaptionlabs.ai/api/v1";
const MODEL = "google/gemma-4-31B-it";
const KEY = process.env.ADAPTION_API_KEY;
if (!KEY) { console.error("ADAPTION_API_KEY is not set"); process.exit(1); }

const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : {};
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2) + "\n");

async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  console.log(`${method} ${path} -> ${res.status}`);
  if (!res.ok) { console.log(JSON.stringify(json).slice(0, 600)); process.exit(1); }
  return json;
}

const cmd = process.argv[2];

if (cmd === "upload") {
  const bytes = readFileSync(FILE);
  const created = await api("POST", "/datasets", {
    source: { name: "qsolink-gemma-squeeze.jsonl", file_format: "jsonl", processing_mode: "raw", column_mapping: { prompt: "prompt", completion: "completion" } },
  });
  state.datasetId = created.dataset_id;
  const put = await fetch(created.upload_instructions.url, { method: created.upload_instructions.method, body: bytes, signal: AbortSignal.timeout(300_000) });
  console.log(`PUT presigned url -> ${put.status}`);
  if (!put.ok) process.exit(1);
  const done = await api("POST", `/datasets/${state.datasetId}/upload/complete`, {
    file_size_bytes: statSync(FILE).size,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
  state.datasetStatus = done.status;
  save();
  console.log(state);
} else if (cmd === "recommend") {
  console.log(JSON.stringify(await api("POST", "/autoscientist/recommend-hyperparams", { dataset_id: state.datasetId, model: MODEL }), null, 2));
} else if (cmd === "run") {
  const run = await api("POST", "/autoscientist", {
    dataset_id: state.datasetId,
    model: MODEL,
    training_method: "instruction",
    max_iterations: 2,
    idempotency_key: `qsolink-gemma-squeeze-${state.datasetId}`,
  });
  state.runId = run.id;
  state.run = { status: run.status, model: run.model, max_iterations: run.max_iterations, hyperparams: run.best_hyperparams ?? run.hyperparams ?? null };
  save();
  console.log(JSON.stringify(run, null, 2).slice(0, 2500));
} else if (cmd === "status") {
  if (state.runId) {
    const run = await api("GET", `/autoscientist/${state.runId}`);
    const { id, status, model, iterations_completed, max_iterations, best_win_rate, download_available, error, best_hyperparams } = run;
    state.run = { id, status, model, iterations_completed, max_iterations, best_win_rate, download_available, error, lora_r: best_hyperparams?.lora_r };
    save();
    console.log(JSON.stringify(state.run));
  } else {
    console.log(JSON.stringify(await api("GET", `/datasets/${state.datasetId}/status`)));
  }
} else if (cmd === "download") {
  const res = await fetch(`${BASE}/autoscientist/${state.runId}/download`, { headers: { authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(300_000) });
  console.log(`GET download -> ${res.status}`);
  if (!res.ok) process.exit(1);
  writeFileSync(join(ROOT, "data", "gemma-adapter.tgz"), Buffer.from(await res.arrayBuffer()));
} else {
  console.error("usage: gemma-train.mjs upload | recommend | run | status | download");
  process.exit(1);
}

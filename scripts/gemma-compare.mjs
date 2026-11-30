// Live comparison of squeeze models on held-out long texts from the dataset generator. Each result is the squeeze step's own pass or fail.
// Usage: node --env-file=.env --experimental-strip-types scripts/gemma-compare.mjs [n] [model ...]
import { buildRows } from "./gemma-dataset.mjs";
import { createAdaption, MODELS, squeezeModelFrom } from "../src/adaption.ts";
import { byteLength } from "../src/budget.ts";

if (!process.env.ADAPTION_API_KEY) { console.error("ADAPTION_API_KEY is not set"); process.exit(1); }
const n = Number(process.argv[2] ?? 12);
const models = process.argv.slice(3).length ? process.argv.slice(3) : [MODELS.squeeze, "gemma"];
// A seed the training rows did not use, and only the 256-byte rows.
const held = buildRows(600, 7).rows
  .map((r) => ({ source: r.prompt.match(/<text>([\s\S]*)<\/text>/)[1], room: Number(r.prompt.match(/at most (\d+) bytes/)[1]) }))
  .filter((r) => r.room < 256 && r.room > 240).slice(0, n);

for (const name of models) {
  const model = squeezeModelFrom({ QSOLINK_SQUEEZE_MODEL: name });
  const ai = createAdaption({ apiKey: process.env.ADAPTION_API_KEY, squeezeModel: model });
  let pass = 0, ms = 0;
  for (const { source, room } of held) {
    const t = Date.now();
    const out = await ai.squeeze(source, room);
    ms += Date.now() - t;
    if (out !== null) pass++;
    console.log(`${model} ${out !== null ? "pass" : "fail"} ${out === null ? "" : byteLength(out) + "B"}`);
  }
  console.log(`SUMMARY ${model}: ${pass} of ${held.length} passed, mean ${Math.round(ms / held.length)} ms`);
}

// Development hook: replay the offline proof set and print the resolved share. Writes nothing; exit 1 if the share drops below the committed result.
import { readFileSync } from "node:fs";
import { runProof } from "../../../proof/run.mjs";

const committed = JSON.parse(readFileSync("proof/results.json", "utf8")).modes.qsolink.stats.resolvedShare.mean;
const now = (await runProof()).modes.qsolink.stats.resolvedShare.mean;
const pct = (x) => `${(x * 100).toFixed(1)}%`;
console.log(`proof-share: resolved ${pct(now)} of requests within 3 round trips (committed result ${pct(committed)})`);
if (now + 1e-9 < committed) {
  console.error("proof-share: the resolved share dropped. Check the last change to the parser, ghost lines or dictionary.");
  process.exit(1);
}

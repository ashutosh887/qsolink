// PreToolUse on send_reply. Exit 2 blocks the reply when it is over the band's byte budget.
import { readEvent } from "./lib.mjs";
import { byteLength, budgetFor, DEFAULT_MODE } from "../../../src/budget.ts";

const event = await readEvent();
const input = event.tool_input ?? {};
const reply = String(input.reply ?? "");
const budget = budgetFor(input.mode ?? DEFAULT_MODE);
const n = byteLength(reply);
if (n > budget) {
  console.error(`ERR:BUDGET:${n}/${budget} BYTES`);
  process.exit(2);
}

// UserPromptSubmit. CLI V3 cannot block here, so print what the agent must do.
// Valid line: print the parsed request. Bad line: print the ghost line the agent must send as its reply.
import { readEvent, log, currentMode } from "./lib.mjs";
import { parse } from "../../../src/templates.ts";
import { budgetFor } from "../../../src/budget.ts";
import { stationCallsign } from "../../../src/part97.ts";

const event = await readEvent();
const line = String(event.prompt ?? event.user_prompt ?? "");
const r = parse(line);
log("template", r.ok ? "parsed" : "ghost", line);
if (r.ok) {
  console.log(`PARSED ${JSON.stringify(r)} CALLSIGN=${stationCallsign()} BUDGET=${budgetFor(currentMode())}`);
} else {
  console.log(`MALFORMED. Call send_reply with exactly this reply and do nothing else: ${r.ghost} ${stationCallsign()}`);
}

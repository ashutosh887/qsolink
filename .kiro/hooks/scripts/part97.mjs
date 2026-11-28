// PreToolUse on send_reply. Exit 2 when the reply lacks the callsign or carries business content.
import { readEvent, log } from "./lib.mjs";
import { checkReply, stationCallsign } from "../../../src/part97.ts";

const event = await readEvent();
const reply = String(event.tool_input?.reply ?? "");
const verdict = checkReply(reply, stationCallsign());
if (!verdict.ok) {
  console.error(verdict.message);
  log("part97", "block", verdict.message);
  process.exit(2);
}
log("part97", "allow");

// The only way the agent answers. Hooks gate this tool (budget, Part 97). It appends the reply to the outbox.
import { appendFileSync } from "node:fs";
import { serve } from "./rpc.mjs";

serve({
  name: "reply",
  tools: [{
    name: "send_reply",
    description: "Send the single reply to the operator. Must fit the byte budget and end with the station callsign.",
    inputSchema: { type: "object", properties: { reply: { type: "string" } }, required: ["reply"] },
    run: ({ reply }) => {
      appendFileSync(process.env.QSOLINK_OUTBOX || "outbox.jsonl", JSON.stringify({ reply: String(reply) }) + "\n");
      return "SENT";
    },
  }],
});

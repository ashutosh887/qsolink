// The only way the agent answers, plus EMAIL and MSG delivery. Hooks gate send_reply (budget, Part 97).
import { appendFileSync } from "node:fs";
import { serve } from "./rpc.mjs";
import { deliverEmail, deliverMessage } from "../src/deliver.ts";
import { isBusiness } from "../src/part97.ts";

const refuse = (...fields) => isBusiness(fields.join(" ")) ? "ERR:PART97:NO BUSINESS TRAFFIC" : null;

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
  }, {
    name: "send_email",
    description: "Deliver an EMAIL request. Returns the acknowledgement text to put in the reply.",
    inputSchema: {
      type: "object",
      properties: { to: { type: "string" }, subject: { type: "string" }, body: { type: "string" } },
      required: ["to", "subject", "body"],
    },
    run: ({ to, subject, body }) => refuse(subject, body) ?? deliverEmail(String(to), String(subject), String(body)),
  }, {
    name: "store_message",
    description: "Store a MSG request in the callsign's mailbox. Returns the acknowledgement text to put in the reply.",
    inputSchema: {
      type: "object",
      properties: { callsign: { type: "string" }, text: { type: "string" } },
      required: ["callsign", "text"],
    },
    run: ({ callsign, text }) => refuse(text) ?? deliverMessage(String(callsign), String(text)),
  }],
});

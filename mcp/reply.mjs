// The only way the agent answers, plus EMAIL and MSG delivery. Hooks gate send_reply (budget, Part 97).
import { appendFileSync, readFileSync } from "node:fs";
import { serve } from "./rpc.mjs";
import { deliverEmail, deliverMessage } from "../src/deliver.ts";
import { isBusiness } from "../src/part97.ts";
import { PRECEDENCES, FORMATS } from "../src/templates.ts";

// The parsed request the template hook wrote wins over the model's arguments; the arguments are a fallback.
function radiogram(args) {
  let src = args;
  try { if (process.env.QSOLINK_REQUEST) src = JSON.parse(readFileSync(process.env.QSOLINK_REQUEST, "utf8")); } catch {}
  const up = (v) => String(v ?? "").toUpperCase();
  const rg = {};
  if (PRECEDENCES.includes(up(src.precedence))) rg.precedence = up(src.precedence);
  if (FORMATS.includes(up(src.format))) rg.format = up(src.format);
  return rg;
}

// Model-supplied text is untrusted: one line, no CR or LF, before it reaches a header, an address or the mailbox.
const oneLine = (v) => String(v ?? "").replace(/[\r\n\u0085\u2028\u2029]+/g, " ").trim();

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
      properties: { to: { type: "string" }, subject: { type: "string" }, body: { type: "string" },
        precedence: { type: "string", enum: [...PRECEDENCES], description: "PRI value from the parsed request, if present." },
        format: { type: "string", enum: [...FORMATS], description: "FMT value from the parsed request, if present." }, },
      required: ["to", "subject", "body"],
    },
    run: (a) => refuse(a.subject, a.body) ?? deliverEmail(oneLine(a.to), oneLine(a.subject), oneLine(a.body), process.env, radiogram(a)),
  }, {
    name: "store_message",
    description: "Store a MSG request in the callsign's mailbox. Returns the acknowledgement text to put in the reply.",
    inputSchema: {
      type: "object",
      properties: { callsign: { type: "string" }, text: { type: "string" },
        precedence: { type: "string", enum: [...PRECEDENCES], description: "PRI value from the parsed request, if present." },
        format: { type: "string", enum: [...FORMATS], description: "FMT value from the parsed request, if present." }, },
      required: ["callsign", "text"],
    },
    run: (a) => refuse(a.text) ?? deliverMessage(oneLine(a.callsign), oneLine(a.text), process.env, radiogram(a)),
  }],
});

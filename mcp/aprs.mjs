// MCP server exposing aprs.fi position lookup as the get_position tool.
import { serve } from "./rpc.mjs";
import { positionFor } from "../src/weather.ts";

serve({
  name: "aprs",
  tools: [{
    name: "get_position",
    description: "Last known position of a callsign from aprs.fi (credit aprs.fi). Needs APRS_FI_KEY in the environment.",
    inputSchema: { type: "object", properties: { callsign: { type: "string" } }, required: ["callsign"] },
    run: ({ callsign }) => positionFor(String(callsign), process.env.APRS_FI_KEY),
  }],
});

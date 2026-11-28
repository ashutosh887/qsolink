// MCP server exposing NOAA forecast and alerts as the get_weather tool.
import { serve } from "./rpc.mjs";
import { weatherFor } from "../src/weather.ts";

serve({
  name: "noaa",
  tools: [{
    name: "get_weather",
    description: "Forecast and active alerts for a US ZIP code from api.weather.gov. Returns plain text.",
    inputSchema: { type: "object", properties: { zip: { type: "string", pattern: "^\\d{5}$" } }, required: ["zip"] },
    run: ({ zip }) => weatherFor(String(zip)),
  }],
});

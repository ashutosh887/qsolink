// Usage: node --experimental-strip-types src/cli.ts "WX:97035" [--direct]
// Sends the line over the simulated 300-baud link, answers it, sends the reply back, prints timing.
import { handle } from "./gateway.ts";
import { directAgentWith, kiroAgent } from "./agents.ts";
import { adaptionFromEnv } from "./adaption.ts";
import { ThrottledLink, createRadio } from "./transport.ts";
import { byteLength } from "./budget.ts";

const args = process.argv.slice(2);
const line = args.find((a) => !a.startsWith("--"));
if (!line) {
  console.error('usage: cli.ts "<line>" [--direct]');
  process.exit(1);
}
let radio: ReturnType<typeof createRadio>;
try {
  radio = createRadio();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
const link = new ThrottledLink({ seed: 1 });
const up = await link.send(line);
if (up.status !== "delivered") {
  console.log(`ERR:LINK ${up.status.toUpperCase()} KEY:${line}`);
  process.exit(0);
}
const adaption = adaptionFromEnv();
const reply = await handle(up.payload, { agent: args.includes("--direct") ? directAgentWith(adaption) : kiroAgent(), adaption });
const down = await link.send(reply);
console.log(down.status === "delivered" ? reply : `ERR:${down.status === "cut" ? "TX CUT" : "LINK DROPPED"} KEY:${line}`);
if (radio) {
  try {
    await radio.send(reply);
    console.error("radio: sent 1 KISS frame");
  } catch (e) {
    console.error(`radio: not sent: ${(e as Error).message}`);
  } finally {
    radio.close();
  }
}
console.error(`up ${up.ms} ms, down ${down.status === "dropped" ? "dropped" : down.ms + " ms"}, ${byteLength(reply)} bytes`);

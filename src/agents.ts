// Agents that turn a parsed request into reply text: a no-model baseline and the headless Kiro runtime.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Agent } from "./gateway.ts";
import { weatherFor, positionFor } from "./weather.ts";
import { deliverEmail, deliverMessage } from "./deliver.ts";
import type { Adaption } from "./adaption.ts";
import { hfaskAgent, staticSearch, liveSearch, firstAnswer } from "./hfask.ts";

// Direct agent: answers from the data sources with no model. HFAsk tries the built-in emergency topics, then Wikipedia.
// With an Adaption client, an HFAsk answer that would be cut is rewritten and checked first.
export function directAgentWith(adaption: Adaption | null): Agent {
  const hfask = hfaskAgent(firstAnswer(staticSearch, liveSearch), { adaption });
  return async (req) => {
    switch (req.template) {
      case "WX": return weatherFor(req.zip);
      case "POS": return positionFor(req.callsign, process.env.APRS_FI_KEY);
      case "EMAIL": return deliverEmail(req.to, req.subject, req.body, process.env, req);
      case "MSG": return deliverMessage(req.callsign, req.text, process.env, req);
      case "HFAsk": return hfask(req, "");
    }
  };
}

export const directAgent: Agent = directAgentWith(null);

// Runtime: one headless Kiro turn per message. The agent answers by calling send_reply, which writes the outbox.
export function kiroAgent(opts: { timeoutMs?: number; cwd?: string } = {}): Agent {
  return (_req, line) =>
    new Promise((resolve) => {
      const dir = mkdtempSync(join(tmpdir(), "qsolink-"));
      const outbox = join(dir, "outbox.jsonl");
      const p = spawn("kiro-cli", ["chat", "--v3", "--no-interactive", "--agent", "qsolink", "--trust-tools=@noaa,@aprs,@reply", line], {
        cwd: opts.cwd ?? process.cwd(),
        env: { ...process.env, QSOLINK_OUTBOX: outbox, QSOLINK_REQUEST: join(dir, "request.json") },
        stdio: ["ignore", "ignore", "ignore"],
        detached: true, // its own process group, so a timeout can stop the MCP servers it started too
      });
      let reply: string | null = null;
      const killGroup = () => {
        try { if (p.pid) process.kill(-p.pid, "SIGKILL"); } catch { p.kill("SIGKILL"); }
      };
      const timer = setTimeout(killGroup, opts.timeoutMs ?? 120_000);
      const finish = () => {
        clearTimeout(timer);
        rmSync(dir, { recursive: true, force: true });
        resolve(reply);
      };
      p.on("close", () => {
        if (existsSync(outbox)) {
          const last = readFileSync(outbox, "utf8").trim().split("\n").pop();
          try { const r = JSON.parse(last ?? "").reply; reply = typeof r === "string" ? r : null; } catch { reply = null; }
        }
        finish();
      });
      p.on("error", finish);
    });
}

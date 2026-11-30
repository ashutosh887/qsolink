// Agents that turn a parsed request into reply text: a no-model baseline and the headless Kiro runtime.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, rmSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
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

const REPO = resolve(fileURLToPath(import.meta.url), "../..");

// kiro-cli V3 loads every always-on or frontmatter-less steering file of its working folder into a custom agent,
// whatever the agent's resources say. The runtime agent therefore runs in a clean folder holding only what it needs;
// MCP servers and hook scripts stay in the repo and are referenced by absolute path.
export function buildRuntimeWorkspace(dir: string, repo: string = REPO): string {
  const ws = join(dir, "workspace");
  for (const d of [".kiro/agents", ".kiro/steering", "dict"]) mkdirSync(join(ws, d), { recursive: true });
  const agent = JSON.parse(readFileSync(join(repo, ".kiro/agents/qsolink.json"), "utf8"));
  for (const s of Object.values<{ args: string[] }>(agent.mcpServers)) s.args = s.args.map((a) => join(repo, a));
  for (const h of agent.hooks) h.action.command = h.action.command.replace(/\.kiro\/hooks\/scripts\/\S+/, (m: string) => join(repo, m));
  writeFileSync(join(ws, ".kiro/agents/qsolink.json"), JSON.stringify(agent, null, 2));
  for (const f of ["part97.md", "product.md"]) copyFileSync(join(repo, ".kiro/steering", f), join(ws, ".kiro/steering", f));
  copyFileSync(join(repo, "dict/README.md"), join(ws, "dict/README.md"));
  return ws;
}

// Runtime: one headless Kiro turn per message. The agent answers by calling send_reply, which writes the outbox.
export function kiroAgent(opts: { timeoutMs?: number; cwd?: string } = {}): Agent {
  return (_req, line) =>
    new Promise((resolve) => {
      const dir = mkdtempSync(join(tmpdir(), "qsolink-"));
      const outbox = join(dir, "outbox.jsonl");
      const p = spawn("kiro-cli", ["chat", "--v3", "--no-interactive", "--agent", "qsolink", "--trust-tools=@noaa,@aprs,@reply", "--trust-workspace", line], {
        cwd: opts.cwd ?? buildRuntimeWorkspace(dir),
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

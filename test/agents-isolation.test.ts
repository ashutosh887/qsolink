// The runtime agent runs in a clean workspace: only its agent file, two steering files and the dictionary README.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { buildRuntimeWorkspace } from "../src/agents.ts";

function files(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p, base) : [relative(base, p)];
  }).sort();
}

test("runtime workspace holds exactly the files the agent needs", () => {
  const ws = buildRuntimeWorkspace(mkdtempSync(join(tmpdir(), "qso-iso-")));
  assert.deepEqual(files(ws), [".kiro/agents/qsolink.json", ".kiro/steering/part97.md", ".kiro/steering/product.md", "dict/README.md"]);
});

test("runtime agent file points at absolute repo scripts and servers", () => {
  const ws = buildRuntimeWorkspace(mkdtempSync(join(tmpdir(), "qso-iso-")));
  const agent = JSON.parse(readFileSync(join(ws, ".kiro/agents/qsolink.json"), "utf8"));
  for (const s of Object.values<{ args: string[] }>(agent.mcpServers)) assert.ok(s.args.every(isAbsolute));
  assert.equal(agent.hooks.length, 3);
  for (const h of agent.hooks) assert.ok(isAbsolute(h.action.command.split(" ")[1]), h.action.command);
  assert.deepEqual(agent.resources, ["file://.kiro/steering/part97.md", "file://.kiro/steering/product.md", "file://dict/README.md"]);
});

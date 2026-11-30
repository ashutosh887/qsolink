// Edge cases for repo plumbing: MCP rpc robustness, CI permissions, scripts, and env var documentation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function rpc(script: string, input: string): Promise<{ lines: any[]; code: number | null; err: string }> {
  return new Promise((resolve) => {
    const p = spawn("node", [script]);
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => resolve({ lines: out.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)), code, err }));
    p.stdin.end(input);
  });
}

test("rpc answers ping and survives null, array, number and string messages", async () => {
  const r = await rpc("mcp/noaa.mjs", ["null", "[]", "42", '"x"', "true", JSON.stringify({ jsonrpc: "2.0", id: 9, method: "ping" }), JSON.stringify({ jsonrpc: "2.0", id: 10, method: "tools/list" })].join("\n") + "\n");
  assert.equal(r.code, 0);
  assert.ok(!/UnhandledPromiseRejection|TypeError/.test(r.err), r.err);
  assert.deepEqual(r.lines[0], { jsonrpc: "2.0", id: 9, result: {} });
  assert.equal(r.lines[1].id, 10);
  assert.ok(Array.isArray(r.lines[1].result.tools));
});

test("a tool call with no params object is an error response, not a crash", async () => {
  const r = await rpc("mcp/reply.mjs", [JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call" }), JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: null })].join("\n") + "\n");
  assert.equal(r.code, 0);
  assert.equal(r.lines.length, 2);
  assert.ok(r.lines.every((l) => l.error));
});

test("CI grants read-only token permissions and keeps KIRO_API_KEY away from the installer", () => {
  const ci = readFileSync(".github/workflows/ci.yml", "utf8");
  assert.match(ci, /^permissions:\n  contents: read$/m);
  const lines = ci.split("\n");
  const jobEnv = lines.findIndex((l) => /^    env:$/.test(l));
  const block = lines.slice(jobEnv, jobEnv + 4).join("\n");
  assert.ok(!/KIRO_API_KEY/.test(block), "no job-level KIRO_API_KEY");
  const install = ci.split("- name: Install kiro-cli")[1].split("- name:")[0];
  assert.ok(!/KIRO_API_KEY/.test(install));
  assert.equal((ci.match(/KIRO_API_KEY: \$\{\{ secrets\.KIRO_API_KEY \}\}/g) ?? []).length, 3, "gate and the two kiro-cli steps");
});

test("scripts: record-demo is gone, outage replay is an npm script", () => {
  assert.ok(!existsSync("scripts/record-demo.mjs"));
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  assert.match(pkg.scripts["replay:outage"], /scripts\/outage-replay\.mjs/);
  for (const [name, cmd] of Object.entries<string>(pkg.scripts)) for (const m of cmd.matchAll(/scripts\/[\w.-]+\.mjs/g)) assert.ok(existsSync(m[0]), `${name} -> ${m[0]}`);
});

test("fetch-zcta skips the download when data/zcta.tsv exists", () => {
  const cwd = mkdtempSync(join(tmpdir(), "qso-zcta-"));
  mkdirSync(join(cwd, "data"));
  writeFileSync(join(cwd, "data", "zcta.tsv"), "keep\n");
  const r = spawnSync("node", [join(process.cwd(), "scripts/fetch-zcta.mjs")], { cwd, encoding: "utf8", timeout: 10_000, env: { ...process.env, HTTPS_PROXY: "http://127.0.0.1:9", NODE_OPTIONS: "" } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /skipping/);
  assert.equal(readFileSync(join(cwd, "data", "zcta.tsv"), "utf8"), "keep\n");
});

test("every env var the code reads is in .env.example and docs/configuration.md", () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) { if (!["node_modules", "dist", "test"].includes(n)) walk(p); } else if (/\.(ts|mjs)$/.test(n)) files.push(p); } };
  for (const d of ["src", "mcp", "api", "scripts", "crew/src", ".kiro/hooks/scripts"]) walk(d);
  const names = new Set<string>();
  for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/(?:process\.env|\benv)(?:\.|\[")([A-Z][A-Z0-9_]+)/g)) names.add(m[1]);
  const example = readFileSync(".env.example", "utf8");
  const docs = readFileSync("docs/configuration.md", "utf8");
  const skip = new Set(["KEEP", "DEMO_URL"]);
  for (const n of names) {
    if (skip.has(n)) continue;
    assert.ok(new RegExp(`^${n}=`, "m").test(example) || example.includes(n), `${n} missing from .env.example`);
    assert.ok(docs.includes(n), `${n} missing from docs/configuration.md`);
  }
  assert.ok(names.size > 25);
});

test(".env.example and configuration.md do not name the model provider in prose", () => {
  for (const f of [".env.example", "docs/configuration.md"]) {
    const prose = readFileSync(f, "utf8").replace(/ADAPTION_[A-Z_]+|QSOLINK_ADAPTION[A-Z_]*|"adaption"/g, "");
    assert.ok(!/adaption/i.test(prose), f);
  }
});

// Checks the plugin manifest, the skills, every JSON under .kiro and powers, and the runtime agent's resources and hook paths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), "utf8");
const json = (p: string) => JSON.parse(read(p));

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, dir))) {
    const rel = join(dir, name);
    if (statSync(join(root, rel)).isDirectory()) out.push(...walk(rel));
    else out.push(rel);
  }
  return out;
}

// Reads the name and description lines of a SKILL.md frontmatter block.
function frontmatter(text: string): Record<string, string> {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(m, "SKILL.md starts with a frontmatter block");
  const fields: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([a-z]+):\s*(.+)$/);
    if (kv) fields[kv[1]] = kv[2];
  }
  return fields;
}

test("plugin.json names the plugin and carries a version and description", () => {
  const p = json("powers/plugin.json");
  assert.equal(p.name, "qsolink");
  assert.match(p.version, /^\d+\.\d+\.\d+$/);
  assert.ok(p.description.length > 20);
  assert.equal(p.license, "MIT");
});

test("mcp.json declares the noaa, aprs and reply servers and each script exists in the checkout", () => {
  const { mcpServers } = json("powers/mcp.json");
  assert.deepEqual(Object.keys(mcpServers).sort(), ["aprs", "noaa", "reply"]);
  for (const [name, s] of Object.entries(mcpServers) as [string, { command: string; args: string[] }][]) {
    assert.equal(s.command, "node");
    // An installed power is copied away from the repo, so a path relative to the power root cannot work.
    // Kiro CLI expands ${QSOLINK_HOME} in args from the environment (recorded in docs/kiro-power.md).
    assert.equal(s.args[0], `\${QSOLINK_HOME}/mcp/${name}.mjs`, `${name} resolves from QSOLINK_HOME`);
    assert.ok(existsSync(join(root, "mcp", `${name}.mjs`)), `mcp/${name}.mjs exists`);
  }
});

test("the power bundles no mcp scripts, so the servers need a checkout named by QSOLINK_HOME", () => {
  assert.ok(!existsSync(join(root, "powers/mcp")), "powers/mcp is absent");
  assert.ok(!walk("powers").some((f) => f.endsWith(".mjs") || f.endsWith(".ts")), "no code ships inside powers/");
  assert.match(read("docs/kiro-power.md"), /QSOLINK_HOME/);
  assert.match(read("docs/kiro-power.md"), /checkout/);
});

test(".kiroignore hides secrets, data and build output but keeps .env.example", () => {
  const lines = read(".kiroignore").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  for (const want of [".env", ".env.*", "!.env.example", "data/", "*.tgz", "node_modules/", "site/dist/", "site/dist-ssr/", "outbox.jsonl"]) {
    assert.ok(lines.includes(want), `.kiroignore has ${want}`);
  }
});

test("every SKILL.md has a name matching its folder and a description", () => {
  const skills = walk("powers").filter((f) => f.endsWith("/SKILL.md"));
  assert.ok(skills.length >= 2, "on-air-rules and dev-workflow are present");
  for (const f of skills) {
    const fm = frontmatter(read(f));
    assert.equal(fm.name, f.split("/").at(-2), `${f} name matches its folder`);
    assert.ok((fm.description ?? "").length > 20, `${f} has a description`);
  }
  const names = skills.map((f) => frontmatter(read(f)).name);
  assert.ok(names.includes("on-air-rules") && names.includes("dev-workflow"));
});

test("every JSON file under .kiro and powers parses", () => {
  const files = [...walk(".kiro"), ...walk("powers")].filter((f) => f.endsWith(".json"));
  assert.ok(files.length >= 7);
  for (const f of files) assert.doesNotThrow(() => JSON.parse(read(f)), `${f} parses`);
});

test(".kiro is not ignored by .gitignore", () => {
  for (const line of read(".gitignore").split("\n").map((l) => l.trim())) {
    assert.ok(!/^\/?\.kiro(\/|\*|$)/.test(line), `.gitignore line "${line}" would hide .kiro`);
  }
});

test("the runtime agent loads only part97, product and the dictionary README", () => {
  const agent = json(".kiro/agents/qsolink.json");
  assert.deepEqual([...agent.resources].sort(), [
    "file://.kiro/steering/part97.md",
    "file://.kiro/steering/product.md",
    "file://dict/README.md",
  ]);
  for (const r of agent.resources as string[]) {
    assert.ok(!/steering\/\*/.test(r), "no steering glob");
    assert.ok(existsSync(join(root, r.replace("file://", ""))), `${r} exists`);
  }
});

test("every hook script path in agents and hook files exists", () => {
  const files = walk(".kiro").filter((f) => /^\.kiro\/(agents|hooks)\/[^/]+\.json$/.test(f));
  let seen = 0;
  for (const f of files) {
    for (const m of read(f).matchAll(/\.kiro\/hooks\/scripts\/[\w.-]+\.mjs/g)) {
      seen++;
      assert.ok(existsSync(join(root, m[0])), `${relative(root, join(root, m[0]))} referenced by ${f} exists`);
    }
    for (const m of read(f).matchAll(/dev-test\.mjs (test\/[\w.-]+\.test\.ts)/g)) {
      assert.ok(existsSync(join(root, m[1])), `${m[1]} referenced by ${f} exists`);
    }
  }
  assert.ok(seen >= 6, "agents and hook files reference the scripts");
});

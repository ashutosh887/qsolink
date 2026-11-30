// Tests for the cron scripts: run poll.py and net-log.py with a stub kiro_crew and a stub node, and check timeouts against app.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const crew = new URL("..", import.meta.url).pathname;
const manifest = JSON.parse(readFileSync(join(crew, "app.json"), "utf8"));
const py = spawnSync("python3", ["--version"]);
const skip = py.status === 0 ? false : "python3 is not installed";

// Runs scripts/<name>.py:run with a stub node that prints `stdout` (or exits 1 with no output when null).
function runScript(name, stdout) {
  const dir = mkdtempSync(join(tmpdir(), "qsolink-cron-"));
  writeFileSync(join(dir, "node"), stdout === null ? "#!/bin/sh\necho boom >&2\nexit 1\n" : `#!/bin/sh\necho '${stdout}'\n`);
  chmodSync(join(dir, "node"), 0o755);
  const pkg = join(dir, "kiro_crew");
  spawnSync("mkdir", ["-p", pkg]);
  writeFileSync(join(pkg, "__init__.py"), "");
  writeFileSync(join(pkg, "cron_script.py"), "class Skip(Exception):\n    pass\n");
  const driver = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("s", ${JSON.stringify(join(crew, "scripts", name + ".py"))})
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
class Ctx:
    def __init__(self): self.notes = []
    def notify(self, t): self.notes.append(t)
c = Ctx()
try:
    out = ["returned", m.run(c)]
except Exception as e:
    out = [type(e).__name__, str(e)]
print(json.dumps({"outcome": out, "notes": c.notes}))
`;
  const r = spawnSync("python3", ["-c", driver], { env: { PATH: `${dir}:/usr/bin:/bin`, PYTHONPATH: dir, PYTHONDONTWRITEBYTECODE: "1" }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split("\n").pop());
}

test("subprocess timeouts are shorter than the manifest timeouts", () => {
  for (const [cron, file, name] of [["poll-mailbox", "poll.py", "POLL_TIMEOUT"], ["net-log", "net-log.py", "NET_LOG_TIMEOUT"]]) {
    const n = Number(new RegExp(`^${name} = (\\d+)`, "m").exec(readFileSync(join(crew, "scripts", file), "utf8"))?.[1]);
    const c = manifest.crons.find((x) => x.name === cron);
    assert.ok(n > 0 && n < c.timeout, `${file}: ${n} must be under ${c.timeout}`);
  }
});

test("poll.py notifies on the first failure and on recovery only, and skips instead of raising", { skip }, () => {
  const down = runScript("poll", '{"processed":0,"pending":2,"deferred":false,"ghosts":0,"error":"gateway unreachable: ECONNREFUSED","notice":"down"}');
  assert.equal(down.outcome[0], "Skip");
  assert.equal(down.notes.length, 1);
  assert.match(down.notes[0], /not answering/);

  const still = runScript("poll", '{"processed":0,"pending":2,"deferred":false,"ghosts":0,"error":"gateway unreachable: ECONNREFUSED","notice":null}');
  assert.equal(still.outcome[0], "Skip");
  assert.deepEqual(still.notes, []);

  const back = runScript("poll", '{"processed":2,"pending":0,"deferred":false,"ghosts":1,"error":null,"notice":"recovered"}');
  assert.equal(back.outcome[0], "returned");
  assert.equal(back.notes.length, 1);
  assert.match(back.notes[0], /answering again/);

  const quiet = runScript("poll", '{"processed":0,"pending":0,"deferred":false,"ghosts":0,"error":null,"notice":null}');
  assert.equal(quiet.outcome[0], "Skip");
  assert.deepEqual(quiet.notes, []);
});

test("poll.py notifies when node crashes before printing JSON", { skip }, () => {
  const r = runScript("poll", null);
  assert.equal(r.outcome[0], "RuntimeError");
  assert.equal(r.notes.length, 1);
  assert.match(r.notes[0], /crashed/);
});

// Development hook: run one test file after the agent saves a related source file. Exit 1 reports failures to the agent.
import { spawnSync } from "node:child_process";

const file = process.argv[2];
if (!/^test\/[a-z0-9-]+\.test\.ts$/.test(file ?? "")) {
  console.error("dev-test: expected a test/<name>.test.ts argument");
  process.exit(1);
}

const r = spawnSync(process.execPath, ["--test", "--experimental-strip-types", file], { encoding: "utf8", timeout: 50_000 });
const tail = (r.stdout + r.stderr).trim().split("\n").slice(-12).join("\n");
if (r.status === 0) {
  console.log(`dev-test: ${file} passed`);
  process.exit(0);
}
console.error(`dev-test: ${file} failed\n${tail}`);
process.exit(1);

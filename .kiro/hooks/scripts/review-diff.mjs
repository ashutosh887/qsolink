// Development hook for the part97-reviewer agent: put the uncommitted diff into its context, since the agent has no shell.
import { spawnSync } from "node:child_process";

const MAX = 24_000;
const r = spawnSync("git", ["diff", "HEAD", "--unified=2", "--", ".", ":(exclude)package-lock.json", ":(exclude)site/dist", ":(exclude)proof/results.json"], { encoding: "utf8" });
const diff = r.stdout ?? "";
console.log(diff ? `DIFF (${diff.length} bytes${diff.length > MAX ? ", cut at " + MAX : ""}):\n${diff.slice(0, MAX)}` : "DIFF: none. Review the files the user names.");

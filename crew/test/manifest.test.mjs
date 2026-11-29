// Checks that the keeper agent is told where the app folder is, since its cron workspace is empty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

test('keeper-check message names the full path to status.json', () => {
  const cron = read('../app.json').crons.find((c) => c.name === 'keeper-check');
  assert.match(cron.message, /~\/\.kiro\/crew\/apps\/qsolink-crew\/data\/status\.json/);
  assert.match(cron.message, /KIROCREW_HOME/);
});

test('net-log cron is a script, hourly, and keeper-check reads net-log.txt', () => {
  const { crons, skills } = read('../app.json');
  const cron = crons.find((c) => c.name === 'net-log');
  assert.equal(cron.script, 'scripts/net-log.py:run');
  assert.equal(cron.every, 3600);
  assert.ok(cron.timeout_secs > cron.timeout);
  assert.ok(skills.includes('skills/net-log'));
  assert.match(crons.find((c) => c.name === 'keeper-check').message, /net-log\.txt/);
  assert.match(read('../agents/gateway-keeper.json').prompt, /net-log\.txt/);
  assert.ok(existsSync(new URL('../scripts/net-log.py', import.meta.url)));
  assert.ok(existsSync(new URL('../skills/net-log/SKILL.md', import.meta.url)));
});

test('keeper prompt names the app folder and the empty working folder', () => {
  const { prompt } = read('../agents/gateway-keeper.json');
  assert.match(prompt, /~\/\.kiro\/crew\/apps\/qsolink-crew/);
  assert.match(prompt, /working folder is empty/);
});

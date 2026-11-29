// Checks that the keeper agent is told where the app folder is, since its cron workspace is empty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

test('keeper-check message names the full path to status.json', () => {
  const cron = read('../app.json').crons.find((c) => c.name === 'keeper-check');
  assert.match(cron.message, /~\/\.kiro\/crew\/apps\/qsolink-crew\/data\/status\.json/);
  assert.match(cron.message, /KIROCREW_HOME/);
});

test('keeper prompt names the app folder and the empty working folder', () => {
  const { prompt } = read('../agents/gateway-keeper.json');
  assert.match(prompt, /~\/\.kiro\/crew\/apps\/qsolink-crew/);
  assert.match(prompt, /working folder is empty/);
});

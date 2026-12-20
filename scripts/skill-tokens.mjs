#!/usr/bin/env node
/**
 * Measures the skill with the Anthropic token counting endpoint (free, but it sends SKILL.md to the
 * API): runs tests/unit/skill.test.ts with VERNIS_COUNT_TOKENS=1 and the key of .env, if any (R-022).
 * `npm test` never does it on its own.
 */
import { spawnSync } from 'node:child_process';

const result = spawnSync(process.execPath, ['--env-file-if-exists=.env', 'node_modules/vitest/vitest.mjs', 'run', 'tests/unit/skill.test.ts'], {
  stdio: 'inherit',
  env: { ...process.env, VERNIS_COUNT_TOKENS: '1' },
});
process.exit(result.status ?? 1);

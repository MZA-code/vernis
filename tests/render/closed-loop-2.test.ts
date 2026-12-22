import { describe } from 'vitest';
import { closedLoop, otherFixes } from './closed-loop.js';

describe.concurrent('closed loop (2/2)', { timeout: 180_000 }, () => {
  closedLoop(1);
  otherFixes();
});

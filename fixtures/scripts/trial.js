import assert from 'node:assert/strict';
import { existsSync, writeFileSync, rmSync } from 'node:fs';

const [scenario, index, ...steps] = process.argv.slice(2);
const blocked = process.env.FW_MODE === 'strict';
const session = { guest: true };
function setup(step) {
  switch (step) {
    case 'login':
      session.guest = false;
      writeFileSync('session', 'active');
      break;
    case 'logout':
      session.guest = true;
      rmSync('session', { force: true });
      break;
    case 'broken': throw Error('setup');
    default: assert.match(step, /^read[1-9]$/);
  }
}

function target() {
  switch (scenario) {
    case 'checkout': assert.ok(session.guest || !blocked, 'checkout.guest'); break;
    case 'environment': assert.ok(!blocked, 'mode.default'); break;
    case 'order': assert.ok(!existsSync('session'), 'session.clean'); break;
    case 'steady': break;
    case 'mixed': assert.ok(Number(index) % 3 !== 2, 'cycle.ready'); break;
    case 'hang': if (blocked) for (;;) {} break;
    case 'crash': process.exit(3); break;
    case 'different': assert.fail('checkout.currency'); break;
    case 'constant': assert.fail('always.red'); break;
    default: throw Error('unknown target');
  }
}

try {
  steps.forEach(setup);
} catch {
  process.stdout.write('setup');
  process.exitCode = 2;
}
if (!process.exitCode) {
  try {
    target();
    process.stdout.write('pass');
  } catch (error) {
    if (!(error instanceof assert.AssertionError)) throw error;
    process.stdout.write(error.message);
    process.exitCode = 1;
  }
}

import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';

const labels = ['constructor','toString','__proto__','; rm -rf /','step "a; echo pwn"','日本語 🧊'];
export const tests = {
  ...Object.fromEntries(labels.map(name => [name, async ctx => {
    await Promise.resolve();
    (ctx.labels ??= []).push(name);
  }])),
  orderedLabels(ctx) { assert.deepEqual(ctx.labels, labels, 'order changed'); },
  innocent() {},
  stochastic({ trialIndex }) { if (trialIndex % 3 === 2) throw Error('cycle'); },
  hang() { for (;;) {} },
  constant() { throw Error('always red'); },
  crash() { process.exit(7); },
  broken() { throw Error('bad setup'); },
  isolated({ cwd }) {
    assert.equal(process.env.FW_PARENT_SECRET, undefined, 'parent leak');
    assert.equal(process.env.TZ, 'UTC', 'zone leak');
    assert.equal(process.env.TMPDIR, cwd, 'wrong cwd');
    assert.ok(!existsSync('marker'), 'file leak');
    writeFileSync('marker', '1');
  }
};

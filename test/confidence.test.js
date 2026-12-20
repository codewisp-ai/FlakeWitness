import test from 'node:test';
import assert from 'node:assert/strict';
import { failureRateUpperBound95 as upper, measure } from '../src/classify.js';

test('exact zero-failure upper limits tighten with independent runs', () => {
  for (const [n, expected] of [[1,0.95],[2,0.77639320225],[5,0.45071972835],[10,0.25886555089]]) {
    assert.ok(Math.abs(upper(n)-expected) < 1e-10);
  }
  for (let n = 2; n <= 100; n++) assert.ok(upper(n) < upper(n-1));
  for (const n of [0,-1,NaN,Infinity,2.5]) assert.throws(() => upper(n),RangeError);
});

test('only complete all-pass rows carry a confidence bound', () => {
  const check = (run, deadline=Infinity) => measure({repeats:3, timeoutMs:5000},deadline,run)([]);
  assert.equal(check(()=> 'pass').failureRateUpperBound95, upper(3));
  for (const row of [check(()=> 'fail'),check(()=> 'pass',0),check(()=> 'timeout'),
    check((_,ids,i)=> i ? 'fail' : 'pass'),check(()=> 'different:other')]) {
    assert.ok(!('failureRateUpperBound95' in row));
  }
});

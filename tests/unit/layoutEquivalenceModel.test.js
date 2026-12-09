import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distinctLayouts, layoutEquivalences, rotatedUnits, secondsForOperator }
  from '../../src/features/optimization/layoutEquivalenceModel.js';

const execution = (method, signature, extra = {}) => ({
  method, metrics: signature === null ? null : { merma_mm2: '1' },
  diagnostic: signature === null ? null : { statistics: { layout_signature: signature, layout_rotated_units: 2 } },
  ...extra,
});

test('engines with the same layout signature are reported as equivalent', () => {
  const executions = [execution('FF', 10), execution('BF', 20), execution('WF', 10), execution('HF', 30),
    execution('M5', 40), execution('M6-BS', 20)];
  assert.deepEqual(layoutEquivalences(executions), {
    FF: ['WF'], BF: ['M6-BS'], WF: ['FF'], HF: [], M5: [], 'M6-BS': ['BF'],
  });
  assert.equal(distinctLayouts(executions), 4);
});

test('executions without a result or without the counter are never matched', () => {
  const executions = [execution('FF', 10), execution('BF', null),
    { method: 'WF', metrics: { merma_mm2: '1' }, diagnostic: { statistics: {} } }];
  assert.deepEqual(layoutEquivalences(executions), { FF: [], BF: [], WF: [] });
  assert.equal(distinctLayouts(executions), 1);
  assert.equal(rotatedUnits(executions[0]), 2);
  assert.equal(rotatedUnits(executions[2]), null);
});

test('computation time is shown in seconds', () => {
  assert.equal(secondsForOperator(null), '—');
  assert.match(secondsForOperator(1500), /^1[,.]5 s$/);
});

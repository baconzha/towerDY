import assert from 'node:assert/strict';
import test from 'node:test';
import { simulate, simulateRun } from '../tools/run-sim/index';

test('同 seed 100 局结果完全一致（B1 验收）', () => {
  const first = simulate(20260101, 100, 'greedy');
  const second = simulate(20260101, 100, 'greedy');
  assert.equal(first.runs.length, 100);
  assert.deepEqual(first.runs, second.runs);
  assert.equal(first.summary.digest, second.summary.digest);
  assert.equal(first.summary.wins, second.summary.wins);
});

test('不同 seed 产生不同结果集', () => {
  const a = simulate(11, 30, 'greedy');
  const b = simulate(12, 30, 'greedy');
  assert.notEqual(a.summary.digest, b.summary.digest);
});

test('100 局内的每局都有可解释的结局与回合数', () => {
  const report = simulate(4242, 100, 'greedy');
  for (const run of report.runs) {
    assert.ok(['win', 'lose', 'timeout'].includes(run.result));
    assert.ok(run.turns >= 1, `turn 应 ≥1，实际 ${run.turns}`);
    assert.ok(run.autoAttacks >= 1, '普攻必须发生过');
  }
  assert.equal(report.summary.wins + report.summary.losses + report.summary.timeouts, 100);
});

test('同一对局单跑与批量跑结果一致', () => {
  const batch = simulate(99, 1, 'attackOnly');
  const single = simulateRun({ seed: batch.runs[0].seed, policy: 'attackOnly' });
  assert.equal(single.result, batch.runs[0].result);
  assert.equal(single.turns, batch.runs[0].turns);
  assert.equal(single.hpLeft, batch.runs[0].hpLeft);
});

test('idle 策略不出牌，只靠普攻推进回合', () => {
  const report = simulate(5150, 10, 'idle');
  for (const run of report.runs) {
    assert.equal(run.cardsPlayed, 0);
    assert.ok(run.turns >= 1);
  }
});

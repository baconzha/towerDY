import assert from 'node:assert/strict';
import test from 'node:test';
import { getTick, installProbe, setProbePaused, setProbeScene, tickProbe } from '../assets/scripts/core/probe';

interface ProbeLike {
  version: string;
  tick: number;
  scene: string;
  snapshot(): { tick: number; scene: string; paused: boolean; battle: unknown };
}

function probe(): ProbeLike {
  return (globalThis as unknown as Record<string, ProbeLike>).__TW;
}

test('__TW.tick 递增且只读', () => {
  installProbe(() => null);
  const before = getTick();
  tickProbe();
  tickProbe();
  assert.equal(probe().tick, before + 2);
  assert.equal(getTick(), before + 2);
  assert.ok(Object.isFrozen(probe()));
});

test('__TW 不可被外部改写', () => {
  installProbe(() => null);
  const tick = probe().tick;
  try {
    probe().tick = 99999;
  } catch {
    // 严格模式下会抛 TypeError，忽略即可
  }
  assert.equal(probe().tick, tick);
});

test('探针快照带场景与暂停状态，且不暴露改状态方法', () => {
  installProbe(() => null);
  setProbeScene('Battle');
  setProbePaused(true);
  const snapshot = probe().snapshot();
  assert.equal(snapshot.scene, 'Battle');
  assert.equal(snapshot.paused, true);
  assert.equal(snapshot.battle, null);
  // HUD 快照字段冻结（审核 D12 前冻结）
  const keys = Object.keys(probe());
  assert.deepEqual(keys.sort(), ['dataVersion', 'scene', 'snapshot', 'tick', 'version']);
  assert.deepEqual(Object.keys(snapshot).sort(), ['battle', 'dataVersion', 'paused', 'scene', 'tick', 'version']);
  setProbePaused(false);
  setProbeScene('Boot');
});

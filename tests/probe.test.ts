import assert from 'node:assert/strict';
import test from 'node:test';
import { getTick, installProbe, setProbePaused, setProbeScene, tickProbe, toBattleSnapshot, BATTLE_SNAPSHOT_FIELDS } from '../assets/scripts/core/probe';
import { createBattle } from '../assets/scripts/battle/state';
import { makeContent } from './support/fixtures';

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

test('installProbe 重复安装：不重建全局对象，dataVersion 更新且 tick 连续', () => {
  installProbe(() => null, 'v1');
  const first = probe();
  tickProbe();
  const tickBefore = probe().tick;
  installProbe(() => null, 'v2');
  assert.equal(probe(), first);
  assert.equal((probe() as unknown as { dataVersion: string }).dataVersion, 'v2');
  assert.equal(probe().tick, tickBefore);
});

test('__TW.tick 跨场景切换与暂停单调递增，快照 tick 同步', () => {
  installProbe(() => null);
  const before = probe().tick;
  setProbeScene('Battle');
  setProbePaused(true);
  for (let i = 0; i < 5; i++) tickProbe();
  assert.equal(probe().tick, before + 5);
  assert.equal(probe().snapshot().tick, before + 5);
  assert.equal(probe().snapshot().paused, true);
  setProbePaused(false);
  setProbeScene('Boot');
});

test('全局 __TW 属性不可写、不可重定义', () => {
  installProbe(() => null);
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, '__TW');
  assert.ok(descriptor);
  assert.equal(descriptor?.writable, false);
  assert.equal(descriptor?.configurable, false);
});

test('战斗快照字段与 HUD 冻结契约一致，意图取自已展示意图', () => {
  const content = makeContent();
  const state = createBattle({ seed: 611 }, content);
  const snapshot = toBattleSnapshot(state, content);
  assert.deepEqual(Object.keys(snapshot).sort(), [...BATTLE_SNAPSHOT_FIELDS].sort());
  assert.equal(snapshot.enemies[0].intent.type, state.enemies[0].intent.type);
  assert.equal(snapshot.enemies[0].intent.text, state.enemies[0].intent.text);
  assert.equal(snapshot.hand.length, state.deck.hand.length);
  assert.equal(snapshot.drawCount, state.deck.drawPile.length);
});

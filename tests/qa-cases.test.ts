// QA 缺口的 2 条单测：KW-05（逐步 floor）与 SAV-05（seed/replay 可读 + CLI 重放）

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { calcDamage } from '../assets/scripts/battle/status';
import { resolve } from '../assets/scripts/battle/resolve';
import { createBattle } from '../assets/scripts/battle/state';
import { CONTENT } from '../assets/scripts/data/index';

test('B1-KW-05 力量+易伤+虚弱逐步 floor：base 9 → 9（不是 10）', () => {
  const stepwise = calcDamage({ base: 9, attacker: { weak: 1 }, defender: { vulnerable: 1 } });
  // 逐步取整：floor(9×1.5)=13 → floor(13×0.75)=9；末位一次取整会得 10，按 R-2 判错
  assert.equal(stepwise, 9);
  assert.notEqual(stepwise, 10);
});

test('B1-SAV-05 seed/replay 可读且 CLI 按 seed 重放同一局', () => {
  const deck = ['strike', 'strike', 'defend', 'defend', 'tactics'];
  let state = createBattle({ seed: 2024, deck }, CONTENT);
  const actions: Array<Record<string, unknown>> = [];
  const first = state.deck.hand[0];
  actions.push({ turn: state.turn, kind: 'playCard', cardId: first, handIndex: 0 });
  state = resolve(state, { kind: 'playCard', cardId: first, handIndex: 0 }, CONTENT);
  actions.push({ turn: state.turn, kind: 'endTurn' });
  state = resolve(state, { kind: 'endTurn' }, CONTENT);

  const streams = { battle: 1, reward: 2, map: 3, shop: 4, event: 5 };
  const save = {
    version: 1,
    seed: 2024,
    replay: { seed: 2024, streams, cursors: streams, actions },
    run: { seed: 2024, characterId: 'swordsman', nodeIndex: 1, hp: state.player.hp, maxHp: 70, gold: 50, deck, relics: [], flags: {}, replay: { seed: 2024, streams, cursors: streams, actions } },
    settings: { music: true, sfx: true, vibration: false },
    unlocks: { cards: [], relics: [], characters: [] },
    updatedAt: 0,
  };
  const dir = mkdtempSync(join(tmpdir(), 'tw-sav05-'));
  const file = join(dir, 'save.json');
  writeFileSync(file, JSON.stringify(save));
  const cli = spawnSync(process.execPath, ['.node-build/tools/run-sim/index.js', '--replay', file], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  const replay = JSON.parse(cli.stdout) as { seed: number; turns: number; hp: number; enemyHp: Record<string, number>; actionsApplied: number };
  assert.equal(replay.seed, 2024);
  assert.equal(replay.actionsApplied, actions.length);
  assert.equal(replay.turns, state.turn);
  assert.equal(replay.hp, state.player.hp);
  for (const enemy of state.enemies) assert.equal(replay.enemyHp[enemy.id], enemy.hp);
});

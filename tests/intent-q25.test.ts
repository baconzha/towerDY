// Q25：weighted 意图「同 type 不得连续第 3 次」运行期约束

import assert from 'node:assert/strict';
import test from 'node:test';
import type { EnemyDef } from '../assets/scripts/data/enemies';
import { pickWeightedIntent } from '../assets/scripts/battle/intent';
import { createBattle, endTurn } from '../assets/scripts/battle/state';
import { makeContent } from './support/fixtures';

const MIXED: EnemyDef = {
  id: 'q25_mixed',
  name: 'Q25混合',
  tier: 'normal',
  hp: 200,
  pattern: 'weighted',
  intents: [
    { id: 'q25_a1', type: 'attack', value: 2, weight: 60, text: '斩' },
    { id: 'q25_a2', type: 'attack', value: 2, weight: 30, text: '斩' },
    { id: 'q25_b1', type: 'debuff', status: 'weak', statusValue: 1, weight: 10, text: '削弱' },
  ],
};

const ALL_ATTACK: EnemyDef = {
  id: 'q25_all_attack',
  name: 'Q25全攻击',
  tier: 'normal',
  hp: 200,
  pattern: 'weighted',
  intents: [
    { id: 'q25_c1', type: 'attack', value: 2, weight: 70, text: '斩' },
    { id: 'q25_c2', type: 'attack', value: 2, weight: 30, text: '斩' },
  ],
};

test('Q25：连续两次 attack 后抽到 attack，顺延到下一个不同类型', () => {
  const picked = pickWeightedIntent(MIXED, 0.1, ['attack', 'attack']);
  assert.equal(picked.intent.type, 'debuff');
  assert.equal(picked.debug, 'q25:skip-same-type:attack');
});

test('Q25：池内无不同候选时允许命中并写 debug', () => {
  const picked = pickWeightedIntent(ALL_ATTACK, 0.1, ['attack', 'attack']);
  assert.equal(picked.intent.type, 'attack');
  assert.equal(picked.debug, 'q25:no-alternative:attack');
});

test('Q25：未构成连续第 3 次时不影响原加权结果', () => {
  const picked = pickWeightedIntent(MIXED, 0.1, ['debuff', 'attack']);
  assert.equal(picked.intent.id, 'q25_a1');
  assert.equal(picked.debug, undefined);
});

test('Q25：同 seed 同动作两局逐字段一致（replay 可复现）', () => {
  const content = makeContent({ enemies: [MIXED], starterDeck: ['strike'] });
  function play(): string {
    let state = createBattle({ seed: 701, enemyIds: [MIXED.id] }, content);
    for (let i = 0; i < 6; i++) state = endTurn(state, content);
    return JSON.stringify({ enemies: state.enemies, log: state.log, player: state.player });
  }
  assert.equal(play(), play());
});

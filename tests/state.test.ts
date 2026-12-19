import assert from 'node:assert/strict';
import test from 'node:test';
import { createBattle, endPlayerTurn, endTurn, isBattleOver } from '../assets/scripts/battle/state';
import { makeContent, TANK_ID } from './support/fixtures';

const content = makeContent();

test('开局进入第 1 回合：抽 5 张、能量 3、普攻已结算', () => {
  const state = createBattle({ seed: 1 }, content);
  assert.equal(state.phase, 'PlayerTurn');
  assert.equal(state.turn, 1);
  assert.equal(state.player.hp, 70);
  assert.equal(state.player.energy, 3);
  assert.equal(state.deck.hand.length, 5);
  // 普攻 6 点打在默认首怪腐鼠（HP 32）身上
  const rotRat = state.enemies[0];
  assert.equal(rotRat.defId, 'rot_rat');
  assert.equal(rotRat.hp, 26);
  assert.equal(state.stats.autoAttacks, 1);
});

test('一张牌都不出也能结束回合并推进', () => {
  let state = createBattle({ seed: 2, enemyIds: [TANK_ID] }, content);
  const before = state.turn;
  state = endTurn(state, content);
  assert.equal(state.turn, before + 1);
  assert.equal(state.phase, 'PlayerTurn');
  assert.equal(state.player.energy, 3);
  assert.equal(state.deck.hand.length, 5);
});

test('连点 20 次结束回合不会出双回合', () => {
  let state = createBattle({ seed: 3, enemyIds: [TANK_ID] }, content);
  for (let i = 0; i < 20; i++) state = endTurn(state, content);
  assert.equal(state.turn, 21);
  assert.equal(state.phase, 'PlayerTurn');
  // 玩家每回合被普攻 1 点，共 20 次
  assert.equal(state.player.hp, 50);
});

test('敌人回合内重复调用被丢弃，不会多发一次攻击', () => {
  const state = createBattle({ seed: 4, enemyIds: [TANK_ID] }, content);
  const enemyTurn = endPlayerTurn(state, content);
  assert.equal(enemyTurn.phase, 'EnemyTurn');
  const again = endPlayerTurn(enemyTurn, content);
  assert.equal(again.turn, enemyTurn.turn);
  assert.equal(again.player.hp, 70);
});

test('敌人全灭即 Win 并停止推进', () => {
  const weakContent = makeContent({
    enemies: [
      {
        id: 'paper',
        name: '纸人',
        tier: 'normal',
        hp: 6,
        pattern: 'loop',
        intents: [{ id: 'paper_hit', type: 'attack', value: 1, text: '轻击' }],
      },
    ],
  });
  const state = createBattle({ seed: 5, enemyIds: ['paper'] }, weakContent);
  assert.equal(state.phase, 'Win');
  assert.equal(isBattleOver(state), true);
  // Win 后跳过 P4/P5：不给能量、不抽牌
  assert.equal(state.player.energy, 0);
  assert.equal(state.deck.hand.length, 0);
  const after = endTurn(state, weakContent);
  assert.equal(after.turn, 1);
});

test('玩家血量归零即 Lose', () => {
  const state = createBattle({ seed: 6, playerHp: 5 }, content);
  const after = endTurn(state, content);
  assert.equal(after.phase, 'Lose');
  assert.equal(after.player.hp, 0);
});

test('快照式状态可 clone，且 clone 与原状态互不影响', () => {
  const state = createBattle({ seed: 7, enemyIds: [TANK_ID] }, content);
  const snapshot = JSON.stringify(state);
  const next = endTurn(state, content);
  assert.equal(JSON.stringify(state), snapshot);
  assert.notEqual(JSON.stringify(next), snapshot);
});

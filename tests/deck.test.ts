import assert from 'node:assert/strict';
import test from 'node:test';
import { createBattle, endTurn } from '../assets/scripts/battle/state';
import { discardFromHand, spendEnergy } from '../assets/scripts/battle/deck';
import { makeContent, TANK_ID } from './support/fixtures';

const content = makeContent();

test('普攻每回合按表值结算，且不需要出牌', () => {
  let state = createBattle({ seed: 21, enemyIds: [TANK_ID] }, content);
  assert.equal(state.enemies[0].hp, 999 - 6);
  state = endTurn(state, content);
  assert.equal(state.enemies[0].hp, 999 - 12);
  state = endTurn(state, content);
  assert.equal(state.enemies[0].hp, 999 - 18);
  assert.equal(state.stats.autoAttacks, 3);
});

test('抽牌堆耗尽后把弃牌堆洗回，牌数守恒', () => {
  const smallDeck = ['strike', 'strike'];
  let state = createBattle({ seed: 22, enemyIds: [TANK_ID], deck: smallDeck }, content);
  assert.equal(state.deck.hand.length, 2);
  assert.equal(state.deck.drawPile.length, 0);
  // 出一张牌进入弃牌堆，回合末手牌也进弃牌堆
  assert.equal(discardFromHand(state, 0), 'strike');
  state = endTurn(state, content);
  assert.equal(state.deck.hand.length, 2);
  const total =
    state.deck.hand.length + state.deck.drawPile.length + state.deck.discardPile.length + state.deck.exhaustPile.length;
  assert.equal(total, smallDeck.length);
  assert.ok(state.log.some((entry) => entry.kind === 'shuffle'));
});

test('能量不足时不能出牌，且能量按费用扣除', () => {
  const state = createBattle({ seed: 23, enemyIds: [TANK_ID] }, content);
  assert.equal(spendEnergy(state, 2), true);
  assert.equal(state.player.energy, 1);
  assert.equal(spendEnergy(state, 5), false);
  assert.equal(state.player.energy, 1);
});

test('洗牌使用 battle 子流，不影响 reward 子流', () => {
  const a = createBattle({ seed: 24, enemyIds: [TANK_ID] }, content);
  const b = createBattle({ seed: 24, enemyIds: [TANK_ID] }, content);
  assert.deepEqual(a.deck.drawPile, b.deck.drawPile);
  assert.equal(a.rng.reward, b.rng.reward);
  assert.notEqual(a.rng.battle, b.rng.reward);
});

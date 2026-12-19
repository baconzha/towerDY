import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve, validatePlay, type BattlePlay } from '../assets/scripts/battle/resolve';
import { createBattle } from '../assets/scripts/battle/state';
import { makeContent, TANK_ID } from './support/fixtures';

const content = makeContent();
// 固定手牌：全部同一张牌，避免随机起手导致断言不稳定
const STRIKE_DECK = ['strike', 'strike', 'strike', 'strike', 'strike'];
const DEFEND_DECK = ['defend', 'defend', 'defend', 'defend', 'defend'];

function strikeIndex(state: ReturnType<typeof createBattle>): number {
  const index = state.deck.hand.indexOf('strike');
  assert.ok(index >= 0, '手牌里应该有斩击');
  return index;
}

test('出牌是纯函数：原状态逐字节不变', () => {
  const state = createBattle({ seed: 31, enemyIds: [TANK_ID], deck: STRIKE_DECK }, content);
  const snapshot = JSON.stringify(state);
  const handIndex = strikeIndex(state);
  const next = resolve(state, { kind: 'playCard', cardId: 'strike', handIndex }, content);
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(next.player.energy, state.player.energy - 1);
  assert.equal(next.enemies[0].hp, state.enemies[0].hp - 6);
  assert.equal(next.deck.hand.length, state.deck.hand.length - 1);
  assert.ok(next.deck.discardPile.includes('strike'));
});

test('同 seed 同出牌序列结果完全一致', () => {
  const play = (seed: number): string => {
    let state = createBattle({ seed, enemyIds: [TANK_ID], deck: STRIKE_DECK }, content);
    for (let i = 0; i < 4; i++) {
      const handIndex = state.deck.hand.indexOf('strike');
      if (handIndex >= 0) state = resolve(state, { kind: 'playCard', cardId: 'strike', handIndex }, content);
      state = resolve(state, { kind: 'endTurn' }, content);
    }
    return JSON.stringify(state);
  };
  assert.equal(play(777), play(777));
  assert.notEqual(play(777), play(778));
});

test('非法出牌（不在手牌）返回原状态且不改动', () => {
  const state = createBattle({ seed: 32, enemyIds: [TANK_ID], deck: STRIKE_DECK }, content);
  const play: BattlePlay = { kind: 'playCard', cardId: 'strike', handIndex: 99 };
  assert.equal(validatePlay(state, play, content).ok, false);
  assert.equal(validatePlay(state, play, content).reason, 'not-in-hand');
  assert.equal(resolve(state, play, content), state);
});

test('能量不足时拒绝出牌', () => {
  const state = createBattle({ seed: 33, enemyIds: [TANK_ID], deck: STRIKE_DECK }, content);
  const drained = { ...state, player: { ...state.player, energy: 0 } };
  const handIndex = strikeIndex(drained);
  const play: BattlePlay = { kind: 'playCard', cardId: 'strike', handIndex };
  assert.equal(validatePlay(drained, play, content).reason, 'no-energy');
  assert.equal(resolve(drained, play, content), drained);
});

test('格挡牌加护甲，回合末护甲随下回合开始清空', () => {
  let state = createBattle({ seed: 34, enemyIds: [TANK_ID], deck: DEFEND_DECK }, content);
  const handIndex = state.deck.hand.indexOf('defend');
  assert.ok(handIndex >= 0);
  state = resolve(state, { kind: 'playCard', cardId: 'defend', handIndex }, content);
  assert.equal(state.player.block, 5);
  state = resolve(state, { kind: 'endTurn' }, content);
  assert.equal(state.player.block, 0);
  // 木桩普攻 1 点，被护甲完全挡掉
  assert.equal(state.player.hp, 70);
});

test('exhaust 牌打出后进消耗堆', () => {
  const cards = [
    ...content.cardList,
    {
      id: 'burst',
      name: '爆发',
      desc: '造成 5 点伤害，消耗',
      type: 'attack' as const,
      cost: 1,
      rarity: 'common' as const,
      target: 'enemy' as const,
      effects: [{ kind: 'damage' as const, value: 5 }],
      keywords: [],
      exhaust: true,
      pool: 'starter' as const,
    },
  ];
  const exhaustContent = makeContent({ cards });
  let state = createBattle({ seed: 35, enemyIds: [TANK_ID], deck: ['burst'] }, exhaustContent);
  const handIndex = state.deck.hand.indexOf('burst');
  assert.ok(handIndex >= 0);
  state = resolve(state, { kind: 'playCard', cardId: 'burst', handIndex }, exhaustContent);
  assert.deepEqual(state.deck.exhaustPile, ['burst']);
  assert.equal(state.deck.discardPile.includes('burst'), false);
});

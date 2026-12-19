// GD-02 §10 边界用例（B1 可覆盖部分）与意图可复现

import assert from 'node:assert/strict';
import test from 'node:test';
import { createBattle, endTurn } from '../assets/scripts/battle/state';
import { drawCards } from '../assets/scripts/battle/deck';
import { resolve } from '../assets/scripts/battle/resolve';
import { makeContent, TANK_ID } from './support/fixtures';

const content = makeContent();

test('0 费牌在能量 0 时仍可打出', () => {
  const state = createBattle({ seed: 101, enemyIds: [TANK_ID], deck: ['quick_slash'] }, content);
  const drained = { ...state, player: { ...state.player, energy: 0 } };
  const handIndex = drained.deck.hand.indexOf('quick_slash');
  const next = resolve(drained, { kind: 'playCard', cardId: 'quick_slash', handIndex }, content);
  assert.equal(next.player.energy, 0);
  assert.equal(next.enemies[0].hp, drained.enemies[0].hp - 4);
});

test('费用 2、能量 1：不扣费、不结算', () => {
  const state = createBattle({ seed: 102, enemyIds: [TANK_ID], deck: ['heavy_slash'] }, content);
  const drained = { ...state, player: { ...state.player, energy: 1 } };
  const handIndex = drained.deck.hand.indexOf('heavy_slash');
  const next = resolve(drained, { kind: 'playCard', cardId: 'heavy_slash', handIndex }, content);
  assert.equal(next, drained);
  assert.equal(next.player.energy, 1);
});

test('多段 2×3 对 5 护甲逐段结算', () => {
  const state = createBattle({ seed: 103, enemyIds: ['skeleton'], deck: ['sweep'] }, content);
  const target = state.enemies[0];
  target.block = 5;
  const hpBefore = target.hp;
  const handIndex = state.deck.hand.indexOf('sweep');
  const next = resolve(state, { kind: 'playCard', cardId: 'sweep', handIndex }, content);
  // 第 1、2 段全被甲吃（甲剩 1），第 3 段 2 伤中 1 点被甲吸收 → 共掉 1 HP
  assert.equal(next.enemies[0].block, 0);
  assert.equal(next.enemies[0].hp, hpBefore - 1);
});

test('中毒在回合开始结算，致死则普攻不执行', () => {
  const state = createBattle({ seed: 104, enemyIds: [TANK_ID] }, content);
  const enemyHp = state.enemies[0].hp;
  const poisoned = {
    ...state,
    player: { ...state.player, hp: 3, statuses: { poison: 5 } },
  };
  const after = endTurn(poisoned, content);
  assert.equal(after.phase, 'Lose');
  assert.equal(after.player.hp, 0);
  // 玩家已死，第 2 回合的普攻没有执行
  assert.equal(after.enemies[0].hp, enemyHp);
});

test('抽牌超出上限（10）直接进弃牌堆，牌数守恒', () => {
  const state = createBattle({ seed: 105, enemyIds: [TANK_ID] }, content);
  state.deck.hand = state.deck.hand.slice(0, 5).concat(state.deck.hand.slice(0, 4));
  state.deck.drawPile = ['strike', 'defend', 'brace'];
  const total = state.deck.hand.length + state.deck.drawPile.length + state.deck.discardPile.length;
  const drawn = drawCards(state, 3, 10);
  assert.equal(state.deck.hand.length, 10);
  assert.equal(drawn, 1);
  assert.equal(state.deck.hand.length + state.deck.drawPile.length + state.deck.discardPile.length, total);
});

test('牌数守恒：连续 8 个回合后四堆合计不变', () => {
  let state = createBattle({ seed: 106, enemyIds: [TANK_ID] }, content);
  const totalCards = content.starterDeck.length;
  for (let i = 0; i < 8; i++) {
    state = endTurn(state, content);
    const total =
      state.deck.hand.length + state.deck.drawPile.length + state.deck.discardPile.length + state.deck.exhaustPile.length;
    assert.equal(total, totalCards, `第 ${i + 1} 次结束回合后牌数不守恒`);
  }
});

test('击杀最后敌人后剩余 effects 不再结算', () => {
  const execContent = makeContent({
    cards: [
      {
        id: 'exec',
        name: '处决',
        desc: '造成100点伤害',
        type: 'attack',
        cost: 1,
        rarity: 'rare',
        target: 'enemy',
        effects: [
          { kind: 'damage', value: 100 },
          { kind: 'debuff', key: 'vulnerable', value: 2 },
        ],
        keywords: [],
        pool: 'starter',
      },
    ],
    starterDeck: ['exec'],
    enemies: [
      {
        id: 'paper',
        name: '纸人',
        tier: 'normal',
        hp: 20,
        pattern: 'loop',
        intents: [{ id: 'paper_hit', type: 'attack', value: 1, text: '轻击' }],
      },
    ],
  });
  const state = createBattle({ seed: 107, enemyIds: ['paper'], deck: ['exec'] }, execContent);
  const handIndex = state.deck.hand.indexOf('exec');
  const next = resolve(state, { kind: 'playCard', cardId: 'exec', handIndex }, execContent);
  assert.equal(next.phase, 'Win');
  assert.equal(next.enemies[0].statuses.vulnerable, undefined);
});

test('易伤/虚弱在携带者回合结束 -1，归零移除', () => {
  const state = createBattle({ seed: 108, enemyIds: [TANK_ID] }, content);
  const debuffed = {
    ...state,
    player: { ...state.player, statuses: { vulnerable: 2, weak: 1 } },
  };
  const after = endTurn(debuffed, content);
  assert.equal(after.player.statuses.vulnerable, 1);
  assert.equal('weak' in after.player.statuses, false);
});

test('weighted 意图同 seed 可复现且意图会轮换', () => {
  const collect = (seed: number): string[] => {
    let state = createBattle({ seed, enemyIds: ['stone_gargoyle'] }, content);
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      seen.push(`${state.turn}:${state.enemies[0].intent.id}`);
      if (state.phase !== 'PlayerTurn') break;
      state = endTurn(state, content);
    }
    return seen;
  };
  const a = collect(300);
  assert.deepEqual(a, collect(300));
  assert.ok(new Set(a.map((item) => item.split(':')[1])).size >= 2, '6 回合内应出现多种意图');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { createBattle, endPlayerTurn, endTurn, isBattleOver } from '../assets/scripts/battle/state';
import type { EnemyDef } from '../assets/scripts/data/enemies';
import { CARDS } from '../assets/scripts/data/cards';
import { resolve } from '../assets/scripts/battle/resolve';
import { makeContent, TANK, TANK_ID } from './support/fixtures';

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

// CD-06 special/summon：招魂者按 summonCap（场上总数含本体）召唤 summon_rat
const SUMMONER: EnemyDef = {
  id: 'test_summoner',
  name: '召唤测试体',
  tier: 'normal',
  hp: 999,
  pattern: 'loop',
  mechanic: 'summon',
  summonCap: 4,
  intents: [{ id: 'test_call', type: 'special', value: 12, text: '唤骨' }],
};

test('CD-06 special/summon：当回合召唤的腐鼠不行动，之后每回合按上限补满', () => {
  const summonContent = makeContent({ enemies: [SUMMONER], starterDeck: ['strike'] });
  let state = createBattle({ seed: 501, enemyIds: [SUMMONER.id] }, summonContent);
  assert.equal(state.enemies.length, 1);
  assert.equal(state.player.hp, 70);

  state = endTurn(state, summonContent);
  assert.equal(state.enemies.length, 2);
  // 召唤当回合腐鼠不出手，玩家未掉血
  assert.equal(state.player.hp, 70);
  assert.ok(state.log.some((entry) => entry.note === 'summon:summon_rat' && entry.value === 1));

  state = endTurn(state, summonContent);
  assert.equal(state.enemies.length, 3);
  // 上一回合召唤的 1 只腐鼠开始咬 6
  assert.equal(state.player.hp, 64);

  state = endTurn(state, summonContent);
  assert.equal(state.enemies.length, 4);
  assert.equal(state.player.hp, 52);

  // 达上限（本体 + 3 只 = 4）后不再新增；第 3 只腐鼠按 loop 走到 rat_gnaw（虚弱 1），当回合只掉 2×6
  const before = state.enemies.length;
  state = endTurn(state, summonContent);
  assert.equal(state.enemies.length, before);
  assert.equal(state.player.hp, 40);
  assert.equal(state.player.statuses.weak, 1);
});

test('CD-06 summon_rat 数据接入 content.enemies，但不进抽取用的 enemyList', () => {
  const summonContent = makeContent();
  const rat = summonContent.enemies['summon_rat'];
  assert.ok(rat);
  assert.equal(rat.hp, 12);
  assert.equal(rat.intents.length, 3);
  assert.equal(summonContent.enemyList.some((enemy) => enemy.id === 'summon_rat'), false);
});

test('Q26 召唤者配置校验：预置野怪超过 1 个直接报错', () => {
  const extra: EnemyDef = { ...TANK, id: 'tank2' };
  const bad = makeContent({ enemies: [SUMMONER, { ...TANK, id: 'tank1' }, extra], starterDeck: ['strike'] });
  assert.throws(() => createBattle({ seed: 502, enemyIds: [SUMMONER.id, 'tank1', 'tank2'] }, bad), /预置野怪最多 1 个/);
  // 本体 + 1 只预置野怪合法
  const ok = makeContent({ enemies: [SUMMONER, { ...TANK, id: 'tank1' }], starterDeck: ['strike'] });
  assert.equal(createBattle({ seed: 503, enemyIds: [SUMMONER.id, 'tank1'] }, ok).enemies.length, 2);
});

test('relic_hourglass：attacksPlayedThisTurn 只统计本回合 attack 牌，回合开始重置', () => {
  const clock = makeContent({ starterDeck: ['strike', 'defend', 'strike', 'tactics', 'brace'] });
  let state = createBattle({ seed: 801, enemyIds: [TANK_ID] }, clock);
  const strikeIndex = state.deck.hand.indexOf('strike');
  state = resolve(state, { kind: 'playCard', cardId: 'strike', handIndex: strikeIndex }, clock);
  assert.equal(state.attacksPlayedThisTurn, 1);
  const defendIndex = state.deck.hand.indexOf('defend');
  state = resolve(state, { kind: 'playCard', cardId: 'defend', handIndex: defendIndex }, clock);
  assert.equal(state.attacksPlayedThisTurn, 1);
  state = endTurn(state, clock);
  assert.equal(state.attacksPlayedThisTurn, 0);
});

test('rage_breath：先加力量再抽 2，effects 顺序锁定防重排', () => {
  const card = CARDS.find((item) => item.id === 'rage_breath');
  assert.ok(card);
  assert.deepEqual(card.effects.map((effect) => effect.kind), ['buff', 'draw']);
  const breath = makeContent({
    starterDeck: ['rage_breath', 'strike', 'defend', 'tactics', 'brace', 'strike', 'defend'],
  });
  let state = createBattle({ seed: 802, enemyIds: [TANK_ID] }, breath);
  const handIndex = state.deck.hand.indexOf('rage_breath');
  const handBefore = state.deck.hand.length;
  state = resolve(state, { kind: 'playCard', cardId: 'rage_breath', handIndex }, breath);
  assert.equal(state.player.statuses.strength, 2);
  assert.equal(state.deck.hand.length, handBefore - 1 + 2);
});

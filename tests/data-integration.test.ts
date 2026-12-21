// GC-01a / GC-03 / GC-01 池卡接入后的数据一致性

import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS, POOL_CARDS } from '../assets/scripts/data/cards';
import { PLAYER } from '../assets/scripts/data/battle';
import { ENEMIES, enemyPhase } from '../assets/scripts/data/enemies';
import { createBattle } from '../assets/scripts/battle/state';
import { resolve } from '../assets/scripts/battle/resolve';
import { lintCards, lintContent } from '../tools/lint-data/index';
import { makeContent, TANK_ID } from './support/fixtures';

const content = makeContent();

test('PlayerDef 按 GC-01a 定稿（含 startGold 50）', () => {
  assert.equal(PLAYER.hp, 70);
  assert.equal(PLAYER.energyPerTurn, 3);
  assert.equal(PLAYER.maxHandSize, 10);
  assert.equal(PLAYER.startGold, 50);
  assert.equal(PLAYER.blockDecay, 'turnStart');
  assert.equal(PLAYER.firstTurnKeepBlock, true);
});

test('卡表合并为 30 张且 id 唯一、lint 全绿', () => {
  assert.equal(POOL_CARDS.length, 20);
  assert.equal(CARDS.length, 30);
  const ids = CARDS.map((card) => card.id);
  assert.equal(new Set(ids).size, ids.length);
  const issues = lintContent({ cards: CARDS, player: PLAYER, enemies: ENEMIES, starterDeck: CARDS.map((c) => c.id) });
  assert.deepEqual(issues, []);
});

test('敌人表 12 个：8 普通 + 3 精英 + 1 Boss（240 HP 三阶段）', () => {
  assert.equal(ENEMIES.length, 12);
  assert.equal(ENEMIES.filter((enemy) => enemy.tier === 'normal').length, 8);
  assert.equal(ENEMIES.filter((enemy) => enemy.tier === 'elite').length, 3);
  const boss = ENEMIES.find((enemy) => enemy.tier === 'boss');
  assert.ok(boss);
  assert.equal(boss.hp, 240);
  assert.deepEqual(Array.from(new Set(boss.intents.map((intent) => intent.phase))).sort(), [1, 2, 3]);
  const summoner = ENEMIES.find((enemy) => enemy.id === 'elite_summoner');
  assert.equal(summoner?.mechanic, 'summon');
  assert.equal(summoner?.summonCap, 3);
  // E-21：Boss 阶段阈值来自数据，不写死在代码
  assert.deepEqual(boss.phaseThresholds, [160, 80]);
  assert.equal(enemyPhase(240, boss), 1);
  assert.equal(enemyPhase(160, boss), 2);
  assert.equal(enemyPhase(80, boss), 3);
});

test('精英/Boss 数据可读，但结算显式抛错（CD-08/CD-09 边界）', () => {
  assert.throws(() => createBattle({ seed: 1, enemyIds: ['elite_warden'] }, content), /CD-08\/CD-09/);
  assert.throws(() => createBattle({ seed: 1, enemyIds: ['boss_stoneheart'] }, content), /CD-08\/CD-09/);
});

test('池卡 upgrade 生效：碎甲升级为 5 伤 + 易伤 1', () => {
  const state = createBattle({ seed: 501, enemyIds: [TANK_ID], deck: ['sunder_wave'] }, content);
  const handIndex = state.deck.hand.indexOf('sunder_wave');
  assert.ok(handIndex >= 0);
  const hpBefore = state.enemies[0].hp;
  const next = resolve(state, { kind: 'playCard', cardId: 'sunder_wave', handIndex, upgraded: true }, content);
  assert.equal(next.enemies[0].hp, hpBefore - 5);
  assert.equal(next.enemies[0].statuses.vulnerable, 1);
});

test('池卡 id 与权威表一一对应（20 张，attack10/skill9/power1）', () => {
  const gdIds = [
    'sunder_wave', 'armor_crush', 'shield_bash', 'press', 'venom_edge',
    'toxic_thrust', 'quick_stab', 'double_cut', 'bone_break', 'execution',
    'war_cry', 'whetstone', 'rage_breath', 'intimidate', 'toxic_cloud',
    'expose', 'bulwark_stance', 'second_wind', 'feint', 'war_plan',
  ];
  assert.deepEqual(POOL_CARDS.map((card) => card.id), gdIds);
  const byType = POOL_CARDS.reduce<Record<string, number>>((acc, card) => {
    acc[card.type] = (acc[card.type] ?? 0) + 1;
    return acc;
  }, {});
  // 终裁：rage_breath 为权威（不加 thorn_breath），war_cry 为 power（裁定 A）
  // → attack 10 / skill 9 / power 1；M-75 的 10/8/2 随 thorn_breath 撤销不再适用
  assert.deepEqual(byType, { attack: 10, skill: 9, power: 1 });
});

test('M-85 未裁定前保持 rage_breath（力量 2 + 抽 2），不擅自改名', () => {
  const ids = POOL_CARDS.map((card) => card.id);
  assert.equal(ids.indexOf('rage_breath') >= 0, true);
  assert.equal(ids.indexOf('thorn_breath'), -1);
  const card = POOL_CARDS.find((item) => item.id === 'rage_breath');
  assert.equal(card?.type, 'skill');
  assert.deepEqual(card?.effects, [
    { kind: 'buff', key: 'strength', value: 2 },
    { kind: 'draw', value: 2 },
  ]);
});

test('thorns 留在 MVP：buff 白名单接受 thorns 且 lint 通过', () => {
  const card = { ...CARDS[0], id: 'thorns_card', desc: '获得荆棘。', effects: [{ kind: 'buff' as const, key: 'thorns', value: 1 }] };
  assert.deepEqual(lintCards([card]), []);
});

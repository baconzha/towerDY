// CD-13 营火升级的纯逻辑：M-81（初始卡与池卡都可升）、M-82（无合法目标置灰 + 文案）

import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS, POOL_CARDS } from '../assets/scripts/data/cards';
import { STARTER_CARDS, STARTER_DECK } from '../assets/scripts/data/cards.starter';
import { canUpgradeCard, campfireUpgradeAvailability, UPGRADE_TEXT, upgradeTargets } from '../assets/scripts/battle/upgrade';
import { STARTER_NO_UPGRADE } from '../assets/scripts/data/cards.starter';
import { lintStarterUpgrades } from '../tools/lint-data/index';

const cards = Object.fromEntries(CARDS.map((card) => [card.id, card]));

test('池卡全部可升级，升级后不可再升', () => {
  for (const card of POOL_CARDS) {
    assert.equal(canUpgradeCard(card).ok, true, card.id);
    assert.equal(canUpgradeCard(card, { upgraded: true }).reason, 'already-upgraded');
  }
});

test('初始牌组 9 张可升、tactics 例外置灰（M-81）', () => {
  const deck = STARTER_DECK.map((id) => ({ id }));
  const availability = campfireUpgradeAvailability(deck, cards);
  assert.equal(availability.enabled, true);
  assert.equal(availability.targets.length, 9);
  assert.equal(availability.targets.indexOf(deck.findIndex((entry) => entry.id === 'tactics')), -1);
  assert.equal(canUpgradeCard(cards.tactics).reason, 'no-upgrade');
  assert.equal(STARTER_CARDS.filter((card) => card.upgrade).length, 9);
  assert.deepEqual([...STARTER_NO_UPGRADE], ['tactics']);
  // 目标列表必须是牌组下标，且只包含 card.upgrade 存在的卡
  for (const index of availability.targets) {
    assert.equal(cards[deck[index].id].upgrade !== undefined, true);
  }
});

test('无合法升级目标：置灰 + 文案，不抛错（M-82）', () => {
  const deck = [{ id: 'strike', upgraded: true }, { id: 'not_a_card' }];
  const availability = campfireUpgradeAvailability(deck, cards);
  assert.equal(availability.enabled, false);
  assert.equal(availability.text, '所有卡牌均已升级');
  assert.deepEqual(availability.targets, []);
  assert.equal(canUpgradeCard(undefined).reason, 'unknown-card');
  assert.equal(canUpgradeCard(cards.tactics).reason, 'no-upgrade');
});

test('部分可升时只列合法下标', () => {
  const deck = [{ id: 'sunder_wave' }, { id: 'tactics' }, { id: 'strike', upgraded: true }];
  assert.deepEqual(upgradeTargets(deck, cards), [0]);
  const availability = campfireUpgradeAvailability(deck, cards);
  assert.equal(availability.enabled, true);
  assert.equal(availability.text, UPGRADE_TEXT.ok);
});

test('lint 校验每张初始卡要么有 upgrade、要么在 no-upgrade 清单（M-81）', () => {
  assert.deepEqual(lintStarterUpgrades(STARTER_CARDS, ['tactics']), []);
  const missing = lintStarterUpgrades(STARTER_CARDS, []);
  assert.equal(missing.length, 1);
  assert.equal(missing[0].where, 'starter:tactics');
  const listed = lintStarterUpgrades(STARTER_CARDS, ['tactics', 'strike']);
  assert.equal(listed.some((issue) => issue.message.includes('同时出现在')), true);
  assert.equal(lintStarterUpgrades(STARTER_CARDS, ['tactics', 'ghost_card']).length, 1);
});

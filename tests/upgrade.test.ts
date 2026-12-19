// CD-13 营火升级的纯逻辑：M-81（初始卡与池卡都可升）、M-82（无合法目标置灰 + 文案）

import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS, POOL_CARDS } from '../assets/scripts/data/cards';
import { STARTER_CARDS, STARTER_DECK } from '../assets/scripts/data/cards.starter';
import { canUpgradeCard, campfireUpgradeAvailability, UPGRADE_TEXT, upgradeTargets } from '../assets/scripts/battle/upgrade';

const cards = Object.fromEntries(CARDS.map((card) => [card.id, card]));

test('池卡全部可升级，升级后不可再升', () => {
  for (const card of POOL_CARDS) {
    assert.equal(canUpgradeCard(card).ok, true, card.id);
    assert.equal(canUpgradeCard(card, { upgraded: true }).reason, 'already-upgraded');
  }
});

test('初始牌组当前无 upgrade 字段时给出「无法升级」而不是报错（等 GC D18 补值）', () => {
  const deck = STARTER_DECK.map((id) => ({ id }));
  const availability = campfireUpgradeAvailability(deck, cards);
  const hasUpgrade = STARTER_CARDS.some((card) => card.upgrade);
  if (!hasUpgrade) {
    assert.equal(availability.enabled, false);
    assert.equal(availability.text, UPGRADE_TEXT.noTarget);
    assert.deepEqual(availability.targets, []);
  }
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
  assert.equal(canUpgradeCard(cards.strike).reason, 'no-upgrade');
});

test('部分可升时只列合法下标', () => {
  const deck = [{ id: 'thorn_breath' }, { id: 'strike' }, { id: 'sunder_wave', upgraded: true }];
  assert.deepEqual(upgradeTargets(deck, cards), [0]);
  const availability = campfireUpgradeAvailability(deck, cards);
  assert.equal(availability.enabled, true);
  assert.equal(availability.text, UPGRADE_TEXT.ok);
});

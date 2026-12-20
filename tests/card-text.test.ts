// C 方案（文案 codegen）与 E18（AU 导出列 / 角标兜底）的契约测试

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { CARD_TEXT, CARD_TEXT_SOURCE_HASH } from '../assets/scripts/data/cards.text';
import { CARDS } from '../assets/scripts/data/cards';
import { shouldShowUpgradeBadge } from '../assets/scripts/ui/cardBadge';
import { CARD_TABLE_COLUMNS } from '../tools/export-card-table/index';
import { lintCardTable, lintCardText } from '../tools/lint-data/index';

test('cards.text.ts 覆盖 59 键：card.<id> 30 条 + card.<id>.upgrade 29 条', () => {
  const keys = Object.keys(CARD_TEXT);
  assert.equal(keys.length, 59);
  const base = keys.filter((key) => /^card\.[^.]+$/.test(key));
  const upgrades = keys.filter((key) => key.endsWith('.upgrade'));
  assert.equal(base.length, 30);
  assert.equal(upgrades.length, 29);
  assert.equal(CARD_TEXT_SOURCE_HASH.length, 16);
  // tactics 设计不可升，不应有 upgrade 键
  assert.equal(CARD_TEXT['card.tactics.upgrade'], undefined);
  assert.ok(CARD_TEXT['card.tactics'].length > 0);
});

test('生成物与源一致（node tools/gen-card-text/index.js --check）', () => {
  const result = spawnSync(process.execPath, ['tools/gen-card-text/index.js', '--check'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('合并后 30 张卡都有 desc，升级卡都有 upgrade.desc', () => {
  assert.equal(CARDS.length, 30);
  for (const card of CARDS) {
    assert.ok((card.desc ?? '').length > 0, `${card.id} 缺 desc`);
    if (card.upgrade && typeof card.upgrade === 'object') {
      assert.ok((card.upgrade.desc ?? '').length > 0, `${card.id} 缺 upgrade.desc`);
    }
  }
});

test('文案 lint：缺 desc / 未知 id / 不可升却带 upgradeDesc 都报错', () => {
  assert.deepEqual(lintCardText(CARDS, CARD_TEXT), []);
  const text = { ...CARD_TEXT };
  delete text['card.strike'];
  assert.ok(lintCardText(CARDS, text).some((issue) => issue.message.includes('文案缺失')));
  const unknown = { ...CARD_TEXT, 'card.ghost_card': '不存在。' };
  assert.ok(lintCardText(CARDS, unknown).some((issue) => issue.message.includes('没有的 id')));
  const badTactics = { ...CARD_TEXT, 'card.tactics.upgrade': '抽3张牌。' };
  assert.ok(lintCardText(CARDS, badTactics).some((issue) => issue.message.includes('不应有 upgrade.desc')));
});

test('AU 导出列齐全（E18：keywords + upgrade），自检无错误', () => {
  assert.ok(CARD_TABLE_COLUMNS.indexOf('keywords') >= 0);
  assert.ok(CARD_TABLE_COLUMNS.indexOf('upgrade') >= 0);
  assert.equal(CARD_TABLE_COLUMNS.length, 8);
  assert.deepEqual(lintCardTable(), []);
});

test('升级角标兜底读 CARDS：可升为 true，tactics 为 false，未知卡 false', () => {
  assert.equal(shouldShowUpgradeBadge('strike'), true);
  assert.equal(shouldShowUpgradeBadge('sunder_wave'), true);
  assert.equal(shouldShowUpgradeBadge('tactics'), false);
  assert.equal(shouldShowUpgradeBadge('not_a_card'), false);
});

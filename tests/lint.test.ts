import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTENT } from '../assets/scripts/data/index';
import { CARDS, STARTER_DECK } from '../assets/scripts/data/cards';
import { PLAYER } from '../assets/scripts/data/battle';
import { ENEMIES } from '../assets/scripts/data/enemies';
import { lintCards, lintContent, lintPlayer, lintRelicHooks, lintRelicTable } from '../tools/lint-data/index';

test('当前交付的卡表/玩家表/敌人表通过 lint', () => {
  const issues = lintContent({ cards: CARDS, player: PLAYER, enemies: ENEMIES, starterDeck: STARTER_DECK });
  assert.deepEqual(issues, []);
});

test('拦得住 Effect 里塞函数', () => {
  const broken = [
    {
      ...CARDS[0],
      id: 'hack',
      effects: [{ kind: 'damage', value: 6, fn: () => 1 }],
    },
  ];
  const issues = lintCards(broken);
  assert.ok(issues.some((issue) => issue.message.includes('函数')));
});

test('拦得住未登记的 Effect.kind 与非法费用', () => {
  const broken = [{ ...CARDS[0], id: 'bad', cost: 7, effects: [{ kind: 'heal', value: 3 }] }];
  const messages = lintCards(broken).map((issue) => issue.message);
  assert.ok(messages.some((msg) => msg.includes('cost')));
  assert.ok(messages.some((msg) => msg.includes('Effect.kind')));
});

test('拦得住字段冻结外的新字段与重复 id', () => {
  const broken = [
    { ...CARDS[0], id: 'dup', atk: 3 },
    { ...CARDS[0], id: 'dup' },
  ];
  const messages = lintCards(broken).map((issue) => issue.message);
  assert.ok(messages.some((msg) => msg.includes('未登记字段')));
  assert.ok(messages.some((msg) => msg.includes('重复 id')));
});

test('拦得住玩家表越界与初始牌组引用不存在的卡', () => {
  assert.ok(lintPlayer({ ...PLAYER, energyPerTurn: 99 }).length > 0);
  const issues = lintContent({
    cards: CARDS,
    player: PLAYER,
    enemies: ENEMIES,
    starterDeck: ['not-exist'],
  });
  assert.ok(issues.some((issue) => issue.message.includes('不存在的卡牌')));
});

test('遗物 hook 白名单校验（为 CD-11 / GC-02 预留）', () => {
  assert.deepEqual(lintRelicHooks(['onCardPlay', 'onHurt']), []);
  assert.equal(lintRelicHooks(['onCardPlay', 'onDraw']).length, 1);
});

test('desc 数字必须出现在 effects 中（error）', () => {
  const broken = [{ ...CARDS[0], id: 'drift', desc: '造成9点伤害。' }];
  const messages = lintCards(broken).map((issue) => issue.message);
  assert.ok(messages.some((msg) => msg.includes('desc 中的数字 9')));
  // 当前 10 张初始卡不应触发该规则
  assert.deepEqual(lintCards(CARDS), []);
});

test('keywords 必须出现在 effects 的 buff/debuff 中', () => {
  const broken = [{ ...CARDS[0], id: 'kw', keywords: ['poison'] }];
  assert.ok(lintCards(broken).some((issue) => issue.message.includes('keyword "poison"')));
});

test('upgrade 只允许 4 个字段且费用合法', () => {
  const broken = [
    {
      ...CARDS[0],
      id: 'up_bad',
      upgrade: { cost: 9, effects: [{ kind: 'damage', value: 1 }], duration: 2 },
    },
  ];
  const messages = lintCards(broken).map((issue) => issue.message);
  assert.ok(messages.some((msg) => msg.includes('upgrade.cost')));
  assert.ok(messages.some((msg) => msg.includes('未登记字段 "duration"')));
});

test('遗物同 hook 内 order 必须唯一', () => {
  assert.deepEqual(lintRelicTable([{ id: 'relic_a', hooks: [{ hook: 'onHurt', order: 1 }] }]), []);
  const dup = [
    { id: 'relic_a', hooks: [{ hook: 'onHurt', order: 1 }, { hook: 'onHurt', order: 1 }] },
  ];
  assert.ok(lintRelicTable(dup).some((issue) => issue.message.includes('order 重复')));
  assert.ok(lintRelicTable([{ id: 'relic_b', hooks: [{ hook: 'onDraw', order: 1 }] }]).length === 1);
});

test('正式内容包可被装配且初始牌组完整', () => {
  assert.equal(CONTENT.starterDeck.length, 10);
  assert.ok(CONTENT.cards.strike);
});

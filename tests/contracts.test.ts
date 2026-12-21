// 审核裁定 M-03/M-05/M-06/M-07/M-11/M-12/M-26 + charge 四条语义的契约测试

import assert from 'node:assert/strict';
import test from 'node:test';
import { HookBus } from '../assets/scripts/battle/hooks';
import { setBattleHooks, clearBattleHooks } from '../assets/scripts/battle/session';
import { createBattle, endTurn } from '../assets/scripts/battle/state';
import { resolve, validatePlay } from '../assets/scripts/battle/resolve';
import { isSaveV1, RNG_STREAM_KEYS, type SaveV1 } from '../assets/scripts/core/save.schema';
import { addStatus, getStatus } from '../assets/scripts/battle/status';
import { makeContent, TANK_ID } from './support/fixtures';

const content = makeContent();

test('onHurt 在扣血前触发，且只对 hpLoss>0 生效', () => {
  let calls = 0;
  const hooks = new HookBus();
  hooks.register('relic_half', 10, 'onHurt', () => {
    calls += 1;
    return { damageMultiplier: 0.5 };
  });
  setBattleHooks(hooks);
  try {
    // 玩家 0 护甲挨腐鼠 6 伤 → onHurt 减半 → 只掉 3
    let state = createBattle({ seed: 401 }, content);
    state = endTurn(state, content);
    assert.equal(calls, 1);
    assert.equal(state.player.hp, 70 - 3);

    // 护甲完全吸收时不触发
    calls = 0;
    let guarded = createBattle({ seed: 402, enemyIds: [TANK_ID] }, content);
    guarded.player.block = 10;
    guarded = endTurn(guarded, content);
    assert.equal(calls, 0);
  } finally {
    clearBattleHooks();
  }
});

test('同一 hook 内按 relicOrder 串行，handler 只返回 patch', () => {
  const order: string[] = [];
  const hooks = new HookBus();
  hooks.register('relic_late', 30, 'onCardPlay', () => {
    order.push('late');
    return undefined;
  });
  hooks.register('relic_early', 10, 'onCardPlay', () => {
    order.push('early');
    return undefined;
  });
  const state = createBattle({ seed: 403, enemyIds: [TANK_ID], deck: ['strike', 'strike'] }, content);
  setBattleHooks(hooks);
  try {
    const handIndex = state.deck.hand.indexOf('strike');
    const after = resolve(state, { kind: 'playCard', cardId: 'strike', handIndex }, content);
    assert.deepEqual(order, ['early', 'late']);
    // patch-only：遗物没有改动真实状态
    assert.equal(after.player.energy, state.player.energy - 1);
    // 营火壶 campHealBonus:10 走同一 patch 通道，多遗物加法叠加
    hooks.register('relic_camp_kettle', 20, 'onNodeEnter', () => ({ campHealBonus: 10 }));
    hooks.register('relic_camp_extra', 40, 'onNodeEnter', () => ({ campHealBonus: 5 }));
    assert.equal(hooks.emit({ hook: 'onNodeEnter', turn: 0 }).campHealBonus, 15);
  } finally {
    clearBattleHooks();
  }
});

test('onShopPrice 带 isFirstPurchase，价格 patch 可叠加', () => {
  const seen: boolean[] = [];
  const hooks = new HookBus();
  hooks.register('relic_seal', 1, 'onShopPrice', (ctx) => {
    seen.push(ctx.isFirstPurchase === true);
    return { priceMultiplier: 0.8 };
  });
  hooks.register('relic_book', 2, 'onShopPrice', () => ({ priceDelta: -5 }));
  const first = hooks.emit({ hook: 'onShopPrice', turn: 0, price: 100, isFirstPurchase: true });
  const again = hooks.emit({ hook: 'onShopPrice', turn: 0, price: 100, isFirstPurchase: false });
  assert.deepEqual(seen, [true, false]);
  assert.equal(first.priceMultiplier, 0.8);
  assert.equal(first.priceDelta, -5);
  assert.equal(again.priceMultiplier, 0.8);
});

test('onBattleWin 写 run.flags，跨战斗保留', () => {
  const hooks = new HookBus();
  hooks.register('relic_trophy', 1, 'onBattleWin', () => ({ flags: { wins: hooks.getFlag('wins') + 1 } }));
  setBattleHooks(hooks);
  try {
    const paper = makeContent({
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
    createBattle({ seed: 404, enemyIds: ['paper'] }, paper);
    createBattle({ seed: 405, enemyIds: ['paper'] }, paper);
    assert.equal(hooks.getFlag('wins'), 2);
    // 跨战斗标记不进永久存档（unlocks），需由 CD-14 写入 run.flags
    assert.deepEqual({ ...hooks.flags }, { wins: 2 });
  } finally {
    clearBattleHooks();
  }
});

test('charge：蓄力回合不伤害、next 执行后游标跳过、快照预告强化招', () => {
  let state = createBattle({ seed: 406, enemyIds: ['rift_beast'] }, content);
  // 第 1 回合展示横扫；结束回合后腐鼠……此处为裂地兽，第 2 回合展示蓄力
  assert.equal(state.enemies[0].intent.id, 'beast_swipe');
  state = endTurn(state, content);
  assert.equal(state.enemies[0].intent.id, 'beast_charge');
  const hpBeforeCharge = state.player.hp;
  state = endTurn(state, content);
  // 蓄力回合只加预告，不造成伤害
  assert.equal(state.player.hp, hpBeforeCharge);
  assert.equal(state.enemies[0].intent.id, 'beast_quake');
  assert.equal(state.enemies[0].intent.value, 16);
  // 强化招真正打出 16
  const hpBeforeQuake = state.player.hp;
  state = endTurn(state, content);
  assert.equal(state.player.hp, hpBeforeQuake - 16);
  // 游标跳过 quake，回到循环首位
  assert.equal(state.enemies[0].intent.id, 'beast_swipe');
});

test('upgrade 内嵌字段：升级费用/效果生效，无 upgrade 的卡不可升级', () => {
  const cards = [
    ...content.cardList,
    {
      id: 'up_test',
      name: '试炼',
      desc: '造成5点伤害。',
      type: 'attack' as const,
      cost: 2,
      rarity: 'common' as const,
      target: 'enemy' as const,
      effects: [{ kind: 'damage' as const, value: 5 }],
      keywords: [],
      pool: 'starter' as const,
      upgrade: { cost: 1, effects: [{ kind: 'damage' as const, value: 9 }], desc: '造成9点伤害。' },
    },
  ];
  const upgradedContent = makeContent({ cards });
  const state = createBattle({ seed: 407, enemyIds: [TANK_ID], deck: ['up_test'] }, upgradedContent);
  const handIndex = state.deck.hand.indexOf('up_test');
  const next = resolve(state, { kind: 'playCard', cardId: 'up_test', handIndex, upgraded: true }, upgradedContent);
  assert.equal(next.player.energy, state.player.energy - 1);
  assert.equal(next.enemies[0].hp, state.enemies[0].hp - 9);
  // 没有 upgrade 字段的卡：拒绝
  // tactics 在 STARTER_NO_UPGRADE 清单里，无 upgrade 字段
  const plain = createBattle({ seed: 408, enemyIds: [TANK_ID], deck: ['tactics'] }, upgradedContent);
  const plainIndex = plain.deck.hand.indexOf('tactics');
  const check = validatePlay(plain, { kind: 'playCard', cardId: 'tactics', handIndex: plainIndex, upgraded: true }, upgradedContent);
  assert.equal(check.reason, 'not-upgradable');
});

function powerContent() {
  return makeContent({
    cards: [
      ...content.cardList,
      {
        id: 'power_test',
        name: '战意',
        desc: '获得3点力量。',
        type: 'power' as const,
        cost: 1,
        rarity: 'uncommon' as const,
        target: 'self' as const,
        effects: [{ kind: 'buff' as const, key: 'strength', value: 3 }],
        keywords: ['strength' as const],
        pool: 'starter' as const,
      },
    ],
  });
}

test('power 连续 3 回合力量恒为 3，不做周期性叠加（M-102）', () => {
  const contentWithPower = powerContent();
  let state = createBattle({ seed: 409, enemyIds: [TANK_ID], deck: ['power_test'] }, contentWithPower);
  const handIndex = state.deck.hand.indexOf('power_test');
  state = resolve(state, { kind: 'playCard', cardId: 'power_test', handIndex }, contentWithPower);
  assert.equal(getStatus(state.player.statuses, 'strength'), 3);
  for (let turn = 0; turn < 3; turn++) {
    state = endTurn(state, contentWithPower);
    assert.equal(getStatus(state.player.statuses, 'strength'), 3);
  }
});

test('power 打出后离场进消耗区，洗牌与抽牌都不会再抽到（M-102）', () => {
  const contentWithPower = powerContent();
  let state = createBattle({ seed: 410, enemyIds: [TANK_ID], deck: ['power_test'] }, contentWithPower);
  const handIndex = state.deck.hand.indexOf('power_test');
  state = resolve(state, { kind: 'playCard', cardId: 'power_test', handIndex }, contentWithPower);
  assert.ok(state.deck.exhaustPile.indexOf('power_test') >= 0);
  assert.equal(state.deck.discardPile.indexOf('power_test'), -1);
  for (let turn = 0; turn < 5; turn++) {
    state = endTurn(state, contentWithPower);
    assert.equal(state.deck.hand.indexOf('power_test'), -1);
    assert.equal(state.deck.drawPile.indexOf('power_test'), -1);
    assert.equal(state.deck.discardPile.indexOf('power_test'), -1);
  }
});

test('易伤/虚弱层数上限 5（M-25）', () => {
  let statuses = addStatus({}, 'vulnerable', 3);
  statuses = addStatus(statuses, 'vulnerable', 4);
  assert.equal(getStatus(statuses, 'vulnerable'), 5);
  statuses = addStatus({}, 'weak', 9);
  assert.equal(getStatus(statuses, 'weak'), 5);
  // strength 不设上限
  assert.equal(getStatus(addStatus({}, 'strength', 9), 'strength'), 9);
});

test('存档 replay 必须是 { seed, streams, cursors, actions }（M-26）', () => {
  const streams = { battle: 1, reward: 2, map: 3, shop: 4, event: 5 };
  const valid: SaveV1 = {
    version: 1,
    seed: 123,
    replay: { seed: 123, streams, cursors: { ...streams }, actions: [{ turn: 1, kind: 'endTurn' }] },
    run: null,
    settings: { music: true, sfx: true, vibration: false },
    unlocks: { cards: [], relics: [], characters: [] },
    updatedAt: 0,
  };
  assert.equal(isSaveV1(valid), true);
  assert.deepEqual(RNG_STREAM_KEYS, ['battle', 'reward', 'map', 'shop', 'event']);
  const broken = { ...valid, replay: [{ turn: 1, kind: 'endTurn' }] };
  assert.equal(isSaveV1(broken), false);
});

test('war_cry 打出后第 2/3 回合力量仍为 3（M-102 验收）', () => {
  let state = createBattle({ seed: 411, enemyIds: [TANK_ID], deck: ['war_cry'] }, content);
  const handIndex = state.deck.hand.indexOf('war_cry');
  state = resolve(state, { kind: 'playCard', cardId: 'war_cry', handIndex }, content);
  assert.equal(getStatus(state.player.statuses, 'strength'), 3);
  for (let turn = 2; turn <= 3; turn++) {
    state = endTurn(state, content);
    assert.equal(state.turn, turn);
    assert.equal(getStatus(state.player.statuses, 'strength'), 3);
  }
});

test('power 进出后牌堆守恒：hand + draw + discard + exhaust 总数不变', () => {
  const total = (s: ReturnType<typeof createBattle>): number =>
    s.deck.hand.length + s.deck.drawPile.length + s.deck.discardPile.length + s.deck.exhaustPile.length;
  let state = createBattle({ seed: 412, enemyIds: [TANK_ID], deck: ['war_cry', 'strike', 'defend'] }, content);
  const before = total(state);
  const handIndex = state.deck.hand.indexOf('war_cry');
  state = resolve(state, { kind: 'playCard', cardId: 'war_cry', handIndex }, content);
  assert.equal(total(state), before);
  assert.equal(state.deck.exhaustPile.filter((id) => id === 'war_cry').length, 1);
  for (let turn = 0; turn < 3; turn++) {
    state = endTurn(state, content);
    assert.equal(total(state), before);
  }
});

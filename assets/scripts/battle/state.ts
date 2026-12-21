// 战斗状态机（CD-02）：PlayerTurn / EnemyTurn / Win / Lose
// 时序严格按 GD-02 §2 + 审核 M-03：玩家回合 P1 清甲(首回合按 firstTurnKeepBlock 跳过) → P2 中毒 → P3 普攻 → P4 能量 → P5 抽牌
// 遗物 hook 走 run 级会话（session.ts），因此 resolve/createBattle 保持三参/两参签名

import { initialCursor, pickIndex } from '../core/rng';
import type { ContentPack } from '../data/index';
import { SUMMON_RAT_ID, type IntentDef } from '../data/enemies';
import { createDeck, discardHand, drawCards, shuffleDrawPileInPlace } from './deck';
import { applyPureDamageInPlace, checkBattleEnd, dealDamageInPlace } from './damage';
import { refreshIntentInPlace } from './intent';
import { pushLog } from './log';
import { withRng } from './rand';
import { getBattleHooks } from './session';
import { addStatus, calcDamage, tickPoison, tickTemporaryStatuses } from './status';
import { aliveEnemies, isAlive, type BattleState, type EnemyState, type PlayerState } from './types';

export interface CreateBattleInput {
  seed: number;
  deck?: readonly string[];
  enemyIds?: readonly string[];
  playerHp?: number;
}

function createEnemyState(defId: string, index: number, content: ContentPack): EnemyState {
  const def = content.enemies[defId];
  if (!def) throw new Error(`敌人表缺少 id: ${defId}`);
  // 数据已按 GC-03 接入，但精英三机制与 Boss 三阶段结算属 CD-08/CD-09（G1-A 之后）
  // 不做半成品：直接抛错，避免把"护盾 +6 / 召唤 / 狂暴"当成不存在的机制静默跑
  if (def.tier !== 'normal') {
    throw new Error(`精英/Boss 结算未接入（CD-08/CD-09）: ${def.id}`);
  }
  const first: IntentDef = def.intents[0];
  return {
    id: `${defId}#${index}`,
    name: def.name,
    hp: def.hp,
    maxHp: def.hp,
    block: 0,
    statuses: {},
    defId: def.id,
    intent: { ...first },
    intentIndex: 0,
    chargedFinisher: false,
    recentTypes: [],
  } satisfies EnemyState;
}

function createEnemyStates(enemyIds: readonly string[], content: ContentPack): EnemyState[] {
  // Q26：summonCap = 同屏存活总数（本体 + 召唤物 + 预置野怪）；招魂者遭遇预置野怪 ≤1 属配置校验
  const summonerCount = enemyIds.filter((id) => content.enemies[id]?.mechanic === 'summon').length;
  if (summonerCount > 0 && enemyIds.length - summonerCount > 1) {
    throw new Error(`召唤者遭遇配置非法：预置野怪最多 1 个（当前 ${enemyIds.length - summonerCount}）`);
  }
  return enemyIds.map((defId, index) => createEnemyState(defId, index, content));
}

// CD-06 special/summon：按 summonCap（场上敌人总数上限，含本体）补召唤物
function summonInPlace(state: BattleState, summoner: EnemyState, intent: IntentDef, content: ContentPack): void {
  const def = content.enemies[summoner.defId];
  const minion = content.enemies[SUMMON_RAT_ID];
  if (!minion) throw new Error(`召唤物数据缺失: ${SUMMON_RAT_ID}`);
  // Q26 / CN-010：cap 数的是同屏存活总数（本体 + 召唤物 + 预置野怪），不是召唤物数量
  const cap = def.summonCap ?? 4;
  const room = Math.max(0, cap - aliveEnemies(state).length);
  const count = Math.min(Math.max(1, Math.floor(intent.hit ?? 1)), room);
  for (let i = 0; i < count; i++) {
    // 召唤物建场后不进同回合行动序列（敌人回合按回合开始时的快照遍历）
    const spawned = createEnemyState(SUMMON_RAT_ID, state.enemies.length, content);
    state.enemies.push(spawned);
    refreshIntentInPlace(state, spawned, content);
  }
  pushLog(state, {
    turn: state.turn,
    kind: 'enemyAct',
    actor: summoner.id,
    value: count,
    note: `summon:${SUMMON_RAT_ID}`,
  });
}

export function cloneBattleState(state: BattleState): BattleState {
  return {
    seed: state.seed,
    attacksPlayedThisTurn: state.attacksPlayedThisTurn,
    phase: state.phase,
    turn: state.turn,
    player: {
      ...state.player,
      statuses: { ...state.player.statuses },
    },
    enemies: state.enemies.map((enemy) => ({
      ...enemy,
      statuses: { ...enemy.statuses },
      intent: { ...enemy.intent },
      recentTypes: [...enemy.recentTypes],
    })),
    deck: {
      drawPile: state.deck.drawPile.slice(),
      hand: state.deck.hand.slice(),
      discardPile: state.deck.discardPile.slice(),
      exhaustPile: state.deck.exhaustPile.slice(),
    },
    rng: { ...state.rng },
    log: state.log.map((entry) => ({ ...entry })),
    stats: { ...state.stats },
  };
}

export function createBattle(input: CreateBattleInput, content: ContentPack): BattleState {
  const hooks = getBattleHooks();
  const playerDef = content.player;
  const player: PlayerState = {
    id: 'player',
    name: '剑士',
    hp: input.playerHp ?? playerDef.hp,
    maxHp: playerDef.hp,
    block: 0,
    statuses: {},
    energy: 0,
    maxEnergy: playerDef.energyPerTurn,
  };
  const seed = input.seed >>> 0;
  const state: BattleState = {
    seed,
    attacksPlayedThisTurn: 0,
    // 建场时视为"尚未进入玩家回合"，由 beginPlayerTurnInPlace 推进到第 1 回合
    phase: 'EnemyTurn',
    turn: 0,
    player,
    enemies: [],
    deck: createDeck(input.deck ?? content.starterDeck),
    rng: {
      battle: initialCursor(seed, 'battle').state,
      reward: initialCursor(seed, 'reward').state,
      map: initialCursor(seed, 'map').state,
      shop: initialCursor(seed, 'shop').state,
      event: initialCursor(seed, 'event').state,
    },
    log: [],
    stats: { damageDealt: 0, damageTaken: 0, cardsPlayed: 0, autoAttacks: 0, turnsPlayed: 0 },
  };
  state.enemies = createEnemyStates(input.enemyIds ?? defaultEnemyIds(content), content);
  pushLog(state, { turn: 0, kind: 'battleStart', note: `seed=${seed}` });
  hooks?.emit({ hook: 'onBattleStart', turn: 0 });
  // BattleStart 顺序：onBattleStart → 洗牌 → 揭示意图 → PlayerTurn（GD-02 §9）
  shuffleDrawPileInPlace(state);
  for (const enemy of state.enemies) refreshIntentInPlace(state, enemy, content);
  beginPlayerTurnInPlace(state, content);
  return state;
}

function defaultEnemyIds(content: ContentPack): string[] {
  const first = content.enemyList[0];
  return first ? [first.id] : [];
}

// 普攻目标规则由 PlayerDef.targetRule 决定（CD-03）
function selectAutoAttackTarget(state: BattleState, rule: ContentPack['player']['targetRule']): EnemyState | undefined {
  const alive = aliveEnemies(state);
  if (alive.length === 0) return undefined;
  if (rule === 'front') return alive[0];
  if (rule === 'lowestHp') {
    return alive.reduce((best, enemy) => (enemy.hp < best.hp ? enemy : best), alive[0]);
  }
  return alive[withRng(state, 'battle', (cursor) => pickIndex(cursor, alive.length))];
}

// 自动普攻：不占手牌、不耗能量、不受卡牌 cost 约束，但受力量/易伤/虚弱影响（§3.3 / GD-02 §3）
export function autoAttackInPlace(state: BattleState, content: ContentPack): void {
  const hooks = getBattleHooks();
  const def = content.player;
  const hits = Math.max(0, Math.floor(def.autoAttackHits));
  for (let hit = 0; hit < hits; hit++) {
    const target = selectAutoAttackTarget(state, def.targetRule);
    if (!target) break;
    const damage = calcDamage({ base: def.baseAttack, attacker: state.player.statuses, defender: target.statuses });
    dealDamageInPlace(state, target, damage, 'autoAttack', { hooks, attacker: state.player });
    state.stats.autoAttacks += 1;
  }
  checkBattleEnd(state, hooks);
}

// 玩家回合开始：P1 清甲 → P2 中毒 → P3 普攻 → P4 能量 → P5 抽牌（P6 = power 持续 buff）
export function beginPlayerTurnInPlace(state: BattleState, content: ContentPack): void {
  if (state.phase !== 'EnemyTurn') return;
  state.turn += 1;
  state.stats.turnsPlayed = state.turn;
  state.phase = 'PlayerTurn';
  // 每回合开始重置本回合 attack 计数（relic_hourglass 用）
  state.attacksPlayedThisTurn = 0;
  pushLog(state, { turn: state.turn, kind: 'turnStart', actor: 'player' });

  // P1：首回合是否保留护甲由表字段决定，不在代码里写死（M-03）
  const keepFirstBlock = content.player.firstTurnKeepBlock && state.turn === 1;
  if (content.player.blockDecay === 'turnStart' && !keepFirstBlock) state.player.block = 0;

  // P2：中毒无视护甲，可致死；致死则不进入普攻
  const poison = tickPoison(state.player.statuses);
  state.player.statuses = poison.statuses;
  if (poison.damage > 0) {
    applyPureDamageInPlace(state, state.player, poison.damage);
    pushLog(state, {
      turn: state.turn,
      kind: 'damage',
      target: state.player.id,
      value: poison.damage,
      note: 'poison',
    });
    if (state.player.hp <= 0) {
      state.phase = 'Lose';
      pushLog(state, { turn: state.turn, kind: 'battleEnd', note: 'lose' });
      return;
    }
  }

  // P3：自动普攻；敌人全灭则直接 Win，跳过 P4–P6
  autoAttackInPlace(state, content);
  if (isBattleOver(state)) return;

  // P4：能量重置，不结转
  state.player.energy = content.player.energyPerTurn;
  // P5：抽牌至 drawPerTurn，超出上限进弃牌堆
  drawCards(state, content.player.drawPerTurn, content.player.maxHandSize);
}

// 玩家回合结束：E1 手牌进弃牌堆 → E2 onTurnEnd → E3 易伤/虚弱 -1 → E4 转敌人回合
export function endPlayerTurnInPlace(state: BattleState, content: ContentPack): void {
  if (state.phase !== 'PlayerTurn') return;
  const hooks = getBattleHooks();
  discardHand(state);
  pushLog(state, { turn: state.turn, kind: 'turnEnd', actor: 'player' });
  hooks?.emit({ hook: 'onTurnEnd', turn: state.turn });
  state.player.statuses = tickTemporaryStatuses(state.player.statuses);
  if (content.player.blockDecay === 'turnEnd') state.player.block = 0;
  state.phase = 'EnemyTurn';
}

function executeEnemyIntentInPlace(state: BattleState, enemy: EnemyState, content: ContentPack): void {
  const hooks = getBattleHooks();
  const intent = enemy.intent;
  if (intent.type === 'special') {
    // CD-06：special 只有 summon 一种（招魂者唤骨；Boss 唤骨归 CD-09）
    const def = content.enemies[enemy.defId];
    if (def.mechanic === 'summon') {
      summonInPlace(state, enemy, intent, content);
      return;
    }
    throw new Error(`special 机制未接入（CD-08/CD-09）: ${def.id} / ${intent.id}`);
  }
  pushLog(state, {
    turn: state.turn,
    kind: 'enemyAct',
    actor: enemy.id,
    value: intent.value,
    note: intent.type,
  });
  // charge：蓄力回合不造成伤害，只把 next 指向的强化意图挂到展示位上（预告快照）
  if (intent.type === 'charge') {
    const def = content.enemies[enemy.defId];
    const next = def.intents.find((item) => item.id === intent.next);
    if (!next) throw new Error(`charge.next 指向不存在的意图: ${intent.next}`);
    enemy.intent = { ...next };
    enemy.chargedFinisher = true;
    return;
  }
  const hits = intent.type === 'multi' ? Math.max(1, Math.floor(intent.hit ?? 1)) : 1;
  if (intent.type === 'attack' || intent.type === 'multi' || intent.type === 'attack_debuff') {
    for (let hit = 0; hit < hits; hit++) {
      const damage = calcDamage({
        base: intent.value ?? 0,
        attacker: enemy.statuses,
        defender: state.player.statuses,
      });
      dealDamageInPlace(state, state.player, damage, 'enemy', { hooks, attacker: enemy });
      if (!isAlive(state.player)) return;
    }
  }
  if (intent.type === 'defend') {
    enemy.block += intent.value ?? 0;
    return;
  }
  if (intent.type === 'buff' || intent.type === 'debuff' || intent.type === 'attack_debuff') {
    if (!intent.status) return;
    const target = intent.type === 'buff' ? enemy : state.player;
    target.statuses = addStatus(target.statuses, intent.status, intent.statusValue ?? 1);
    pushLog(state, {
      turn: state.turn,
      kind: 'status',
      target: target.id,
      value: intent.statusValue ?? 1,
      note: intent.status,
    });
  }
}

// 敌人回合：逐敌人 F1 清甲 → F2 中毒 → F3 执行已展示意图 → F4 层数-1 + 揭示下一意图
export function runEnemyTurnInPlace(state: BattleState, content: ContentPack): void {
  if (state.phase !== 'EnemyTurn') return;
  const hooks = getBattleHooks();
  // 回合开始快照：本回合新召唤的敌人下一回合才行动
  const actors = state.enemies.slice();
  for (const enemy of actors) {
    if (!isAlive(enemy)) continue;
    const intentType = enemy.intent.type;
    enemy.block = 0;
    const poison = tickPoison(enemy.statuses);
    enemy.statuses = poison.statuses;
    if (poison.damage > 0) {
      applyPureDamageInPlace(state, enemy, poison.damage);
      pushLog(state, { turn: state.turn, kind: 'damage', target: enemy.id, value: poison.damage, note: 'poison' });
      if (!isAlive(enemy)) continue;
    }
    executeEnemyIntentInPlace(state, enemy, content);
    if (!isAlive(state.player)) {
      state.phase = 'Lose';
      pushLog(state, { turn: state.turn, kind: 'battleEnd', note: 'lose' });
      return;
    }
    enemy.statuses = tickTemporaryStatuses(enemy.statuses);
    if (intentType === 'charge') {
      // 蓄力回合不刷新意图：展示位保留强化招预告
      continue;
    }
    if (enemy.chargedFinisher) {
      // 强化招刚打完：游标跳过它，避免循环位重复（审核 charge 语义 2）
      enemy.chargedFinisher = false;
      const def = content.enemies[enemy.defId];
      enemy.intentIndex = (enemy.intentIndex + 1) % def.intents.length;
    }
    refreshIntentInPlace(state, enemy, content);
  }
  if (aliveEnemies(state).length === 0) {
    checkBattleEnd(state, hooks);
    return;
  }
  beginPlayerTurnInPlace(state, content);
}

// 纯函数入口：复制后推进一整回合
export function endTurn(state: BattleState, content: ContentPack): BattleState {
  const next = cloneBattleState(state);
  endPlayerTurnInPlace(next, content);
  runEnemyTurnInPlace(next, content);
  return next;
}

// 纯函数入口：只推进到敌人回合，供动画分步播放（UI 不持有状态）
export function endPlayerTurn(state: BattleState, content: ContentPack): BattleState {
  const next = cloneBattleState(state);
  endPlayerTurnInPlace(next, content);
  return next;
}

export function runEnemyTurn(state: BattleState, content: ContentPack): BattleState {
  const next = cloneBattleState(state);
  runEnemyTurnInPlace(next, content);
  return next;
}

export function isBattleOver(state: BattleState): boolean {
  return state.phase === 'Win' || state.phase === 'Lose';
}

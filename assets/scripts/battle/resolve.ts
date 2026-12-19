// 出牌与结算（CD-04）：resolve(state, play, content) 必须是纯函数
// —— 同输入必同输出，不修改入参；非法出牌返回原状态（不做任何变更）

import type { ContentPack } from '../data/index';
import type { CardDef, Effect } from '../data/cards';
import { drawCards, removeFromHand, spendEnergy } from './deck';
import { checkBattleEnd, dealDamageInPlace } from './damage';
import type { HookBus } from './hooks';
import { pushLog } from './log';
import { cloneBattleState, endPlayerTurnInPlace, runEnemyTurnInPlace } from './state';
import { addStatus, calcDamage, DEBUFF_KEYS, STATUS_KEYS, type StatusKey } from './status';
import { aliveEnemies, type BattleState, type CombatantState, type EnemyState } from './types';

export type BattlePlay =
  | { kind: 'playCard'; cardId: string; handIndex?: number; targetId?: string; upgraded?: boolean }
  | { kind: 'endTurn' };

export interface PlayCheck {
  ok: boolean;
  reason?: string;
}

// 升级值内嵌在 CardDef.upgrade（M-12），无该字段的卡不可升级
export interface EffectiveCard {
  cost: number;
  effects: Effect[];
  exhaust: boolean;
}

export function effectiveCard(card: CardDef, upgraded?: boolean): EffectiveCard {
  if (!upgraded || !card.upgrade) {
    return { cost: card.cost, effects: card.effects, exhaust: card.exhaust ?? false };
  }
  return {
    cost: card.upgrade.cost ?? card.cost,
    effects: card.upgrade.effects ?? card.effects,
    exhaust: card.upgrade.exhaust ?? card.exhaust ?? false,
  };
}

function findHandIndex(state: BattleState, play: { cardId: string; handIndex?: number }): number {
  if (play.handIndex !== undefined) {
    return state.deck.hand[play.handIndex] === play.cardId ? play.handIndex : -1;
  }
  return state.deck.hand.indexOf(play.cardId);
}

function targetEnemy(state: BattleState, targetId?: string): EnemyState | undefined {
  const alive = aliveEnemies(state);
  if (targetId === undefined) return alive[0];
  return alive.find((enemy) => enemy.id === targetId);
}

function effectKeyValid(effect: Effect): boolean {
  if (effect.kind === 'buff') return STATUS_KEYS.indexOf(effect.key as StatusKey) >= 0;
  if (effect.kind === 'debuff') return DEBUFF_KEYS.indexOf(effect.key as StatusKey) >= 0;
  return true;
}

export function validatePlay(state: BattleState, play: BattlePlay, content: ContentPack): PlayCheck {
  if (state.phase !== 'PlayerTurn') return { ok: false, reason: `phase:${state.phase}` };
  if (play.kind === 'endTurn') return { ok: true };
  const card = content.cards[play.cardId];
  if (!card) return { ok: false, reason: 'unknown-card' };
  if (play.upgraded && !card.upgrade) return { ok: false, reason: 'not-upgradable' };
  if (findHandIndex(state, play) < 0) return { ok: false, reason: 'not-in-hand' };
  const effective = effectiveCard(card, play.upgraded);
  if (state.player.energy < effective.cost) return { ok: false, reason: 'no-energy' };
  if (card.target === 'enemy' && !targetEnemy(state, play.targetId)) return { ok: false, reason: 'no-target' };
  for (const effect of effective.effects) {
    if (!effectKeyValid(effect)) return { ok: false, reason: 'bad-effect' };
  }
  return { ok: true };
}

function applyStatusEffect(unit: CombatantState, key: string, value: number): void {
  unit.statuses = addStatus(unit.statuses, key as StatusKey, value);
}

function applyEffectInPlace(
  state: BattleState,
  card: CardDef,
  effect: Effect,
  targetId: string | undefined,
  content: ContentPack,
  hooks?: HookBus,
): void {
  switch (effect.kind) {
    case 'damage': {
      const hits = Math.max(1, Math.floor(effect.hit ?? 1));
      for (let i = 0; i < hits; i++) {
        const target = targetEnemy(state, targetId);
        if (!target) return;
        const damage = calcDamage({
          base: effect.value,
          attacker: state.player.statuses,
          defender: target.statuses,
        });
        dealDamageInPlace(state, target, damage, 'card', { hooks, cardId: card.id, attacker: state.player });
      }
      return;
    }
    case 'block': {
      state.player.block += effect.value;
      pushLog(state, { turn: state.turn, kind: 'block', actor: state.player.id, value: effect.value, cardId: card.id });
      return;
    }
    case 'draw': {
      drawCards(state, effect.value, content.player.maxHandSize);
      return;
    }
    case 'buff': {
      applyStatusEffect(state.player, effect.key, effect.value);
      pushLog(state, {
        turn: state.turn,
        kind: 'status',
        actor: state.player.id,
        value: effect.value,
        note: effect.key,
        cardId: card.id,
      });
      return;
    }
    case 'debuff': {
      const target = targetEnemy(state, targetId);
      if (!target) return;
      applyStatusEffect(target, effect.key, effect.value);
      pushLog(state, {
        turn: state.turn,
        kind: 'status',
        target: target.id,
        value: effect.value,
        note: effect.key,
        cardId: card.id,
      });
      return;
    }
  }
}

function playCardInPlace(
  state: BattleState,
  play: { cardId: string; handIndex?: number; targetId?: string; upgraded?: boolean },
  content: ContentPack,
  hooks?: HookBus,
): void {
  const card = content.cards[play.cardId];
  const handIndex = findHandIndex(state, play);
  if (!card || handIndex < 0) return;
  const effective = effectiveCard(card, play.upgraded);
  if (!spendEnergy(state, effective.cost)) return;
  // 先离开手牌，effects 结算完再进弃牌/消耗堆（GD-02 §2.2）
  removeFromHand(state, handIndex);
  state.stats.cardsPlayed += 1;
  pushLog(state, {
    turn: state.turn,
    kind: 'cardPlay',
    actor: state.player.id,
    cardId: card.id,
    value: effective.cost,
  });
  for (const effect of effective.effects) {
    applyEffectInPlace(state, card, effect, play.targetId, content, hooks);
    // 每条 effect 结算后立即判胜负，全灭后剩余 effects 不再结算（GD-02 §4.3）
    checkBattleEnd(state, hooks);
    if (state.phase === 'Win' || state.phase === 'Lose') break;
  }
  // power 的持久 buff 用单条 buff 表达（M-11）：记入 powers，每个玩家回合开始再结算 1 次
  if (card.type === 'power') {
    for (const effect of effective.effects) {
      if (effect.kind === 'buff') state.player.powers.push({ key: effect.key, value: effect.value });
    }
  }
  if (effective.exhaust) state.deck.exhaustPile.push(card.id);
  else state.deck.discardPile.push(card.id);
  hooks?.emit({ hook: 'onCardPlay', turn: state.turn, actorId: state.player.id, cardId: card.id });
}

export function resolve(state: BattleState, play: BattlePlay, content: ContentPack, hooks?: HookBus): BattleState {
  const check = validatePlay(state, play, content);
  if (!check.ok) return state;
  const next = cloneBattleState(state);
  if (play.kind === 'playCard') {
    playCardInPlace(next, play, content, hooks);
    return next;
  }
  endPlayerTurnInPlace(next, content, hooks);
  runEnemyTurnInPlace(next, content, hooks);
  return next;
}

// 单步推进（动画可跳过用）：只结束玩家回合，不跑敌人回合
export function resolveEndPlayerTurn(state: BattleState, content: ContentPack, hooks?: HookBus): BattleState {
  const next = cloneBattleState(state);
  endPlayerTurnInPlace(next, content, hooks);
  return next;
}

export function resolveEnemyTurn(state: BattleState, content: ContentPack, hooks?: HookBus): BattleState {
  const next = cloneBattleState(state);
  runEnemyTurnInPlace(next, content, hooks);
  return next;
}

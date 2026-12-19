// 出牌与结算（CD-04）：resolve(state, play, content) 必须是纯函数
// —— 同输入必同输出，不修改入参；非法出牌返回原状态（不做任何变更）

import type { ContentPack } from '../data/index';
import type { CardDef, Effect } from '../data/cards';
import { drawCards, removeFromHand, spendEnergy } from './deck';
import { checkBattleEnd, dealDamageInPlace } from './damage';
import { pushLog } from './log';
import { cloneBattleState, endPlayerTurnInPlace, isBattleOver, runEnemyTurnInPlace } from './state';
import { addStatus, calcDamage, STATUS_KEYS, type StatusKey } from './status';
import { aliveEnemies, type BattleState, type CombatantState, type EnemyState } from './types';

export type BattlePlay =
  | { kind: 'playCard'; cardId: string; handIndex?: number; targetId?: string }
  | { kind: 'endTurn' };

export interface PlayCheck {
  ok: boolean;
  reason?: string;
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

export function validatePlay(state: BattleState, play: BattlePlay, content: ContentPack): PlayCheck {
  if (state.phase !== 'PlayerTurn') return { ok: false, reason: `phase:${state.phase}` };
  if (play.kind === 'endTurn') return { ok: true };
  const card = content.cards[play.cardId];
  if (!card) return { ok: false, reason: 'unknown-card' };
  if (findHandIndex(state, play) < 0) return { ok: false, reason: 'not-in-hand' };
  if (state.player.energy < card.cost) return { ok: false, reason: 'no-energy' };
  if (card.target === 'enemy' && !targetEnemy(state, play.targetId)) return { ok: false, reason: 'no-target' };
  for (const effect of card.effects) {
    if (!effectKeyValid(effect)) return { ok: false, reason: 'bad-effect' };
  }
  return { ok: true };
}

function effectKeyValid(effect: Effect): boolean {
  if (effect.kind !== 'buff' && effect.kind !== 'debuff') return true;
  return STATUS_KEYS.indexOf(effect.key as StatusKey) >= 0;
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
        dealDamageInPlace(state, target, damage, 'card', card.id);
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

function playCardInPlace(state: BattleState, play: { cardId: string; handIndex?: number; targetId?: string }, content: ContentPack): void {
  const card = content.cards[play.cardId];
  const handIndex = findHandIndex(state, play);
  if (!card || handIndex < 0) return;
  if (!spendEnergy(state, card.cost)) return;
  // 先离开手牌，effects 结算完再进弃牌/消耗堆（GD-02 §2.2）
  removeFromHand(state, handIndex);
  state.stats.cardsPlayed += 1;
  pushLog(state, {
    turn: state.turn,
    kind: 'cardPlay',
    actor: state.player.id,
    cardId: card.id,
    value: card.cost,
  });
  for (const effect of card.effects) {
    applyEffectInPlace(state, card, effect, play.targetId, content);
    // 每条 effect 结算后立即判胜负，全灭后剩余 effects 不再结算（GD-02 §4.3）
    checkBattleEnd(state);
    if (isBattleOver(state)) break;
  }
  if (card.exhaust) state.deck.exhaustPile.push(card.id);
  else state.deck.discardPile.push(card.id);
}

export function resolve(state: BattleState, play: BattlePlay, content: ContentPack): BattleState {
  const check = validatePlay(state, play, content);
  if (!check.ok) return state;
  const next = cloneBattleState(state);
  if (play.kind === 'playCard') {
    playCardInPlace(next, play, content);
    return next;
  }
  endPlayerTurnInPlace(next, content);
  runEnemyTurnInPlace(next, content);
  return next;
}

// 单步推进（动画可跳过用）：只结束玩家回合，不跑敌人回合
export function resolveEndPlayerTurn(state: BattleState, content: ContentPack): BattleState {
  const next = cloneBattleState(state);
  endPlayerTurnInPlace(next, content);
  return next;
}

export function resolveEnemyTurn(state: BattleState, content: ContentPack): BattleState {
  const next = cloneBattleState(state);
  runEnemyTurnInPlace(next, content);
  return next;
}

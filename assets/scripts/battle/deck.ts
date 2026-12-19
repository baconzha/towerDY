// 牌堆 / 抽牌 / 能量 / 弃牌 / 洗牌（CD-03）
// 以 *InPlace 命名的方法只会修改传入的 BattleState，调用方负责先 clone

import { shuffled } from '../core/rng';
import { pushLog } from './log';
import { withRng } from './rand';
import type { BattleState, DeckState } from './types';

export function createDeck(cardIds: readonly string[]): DeckState {
  // 未洗牌；createBattle 建好状态后统一走 shuffleDrawPileInPlace（用 battle 子流）
  return { drawPile: cardIds.slice(), hand: [], discardPile: [], exhaustPile: [] };
}

export function shuffleDrawPileInPlace(state: BattleState): void {
  state.deck.drawPile = withRng(state, 'battle', (cursor) => shuffled(state.deck.drawPile, cursor));
  pushLog(state, { turn: state.turn, kind: 'shuffle', value: state.deck.drawPile.length });
}

// 弃牌堆洗回抽牌堆；弃牌堆为空返回 false
export function reshuffleInPlace(state: BattleState): boolean {
  if (state.deck.discardPile.length === 0) return false;
  state.deck.drawPile = state.deck.drawPile.concat(state.deck.discardPile);
  state.deck.discardPile = [];
  shuffleDrawPileInPlace(state);
  return true;
}

// 抽牌：抽牌堆空则先把弃牌堆洗回；两堆都空则提前停止
// 手牌到达上限后，多抽的牌直接进弃牌堆（GD-02 §7），保证牌数守恒
export function drawCards(state: BattleState, count: number, maxHand = Number.MAX_SAFE_INTEGER): number {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (state.deck.drawPile.length === 0 && !reshuffleInPlace(state)) break;
    const cardId = state.deck.drawPile.pop();
    if (cardId === undefined) break;
    if (state.deck.hand.length >= maxHand) {
      state.deck.discardPile.push(cardId);
      continue;
    }
    state.deck.hand.push(cardId);
    drawn++;
  }
  pushLog(state, { turn: state.turn, kind: 'draw', value: drawn, note: 'hand' });
  return drawn;
}

export function discardHand(state: BattleState): void {
  if (state.deck.hand.length === 0) return;
  state.deck.discardPile = state.deck.discardPile.concat(state.deck.hand);
  state.deck.hand = [];
}

// 只从手牌移除，不进入任何牌堆：出牌时先离开手牌，等 effects 结算完再进弃牌/消耗堆
// （否则抽牌效果可能把刚打出的牌又抽回来，GD-02 §2.2）
export function removeFromHand(state: BattleState, handIndex: number): string | null {
  const cardId = state.deck.hand[handIndex];
  if (cardId === undefined) return null;
  state.deck.hand.splice(handIndex, 1);
  return cardId;
}

export function discardFromHand(state: BattleState, handIndex: number): string | null {
  const cardId = removeFromHand(state, handIndex);
  if (cardId === null) return null;
  state.deck.discardPile.push(cardId);
  return cardId;
}

export function exhaustFromHand(state: BattleState, handIndex: number): string | null {
  const cardId = removeFromHand(state, handIndex);
  if (cardId === null) return null;
  state.deck.exhaustPile.push(cardId);
  return cardId;
}

export function spendEnergy(state: BattleState, cost: number): boolean {
  if (state.player.energy < cost) return false;
  state.player.energy -= cost;
  return true;
}

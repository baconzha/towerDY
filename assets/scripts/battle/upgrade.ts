// 营火升级判定（CD-13 的纯逻辑部分）：M-81 初始卡与池卡都可升，M-82 无合法目标要置灰 + 文案

import type { CardDef } from '../data/cards';

// 牌组里的一张卡：upgraded 表示已升过（每卡每局最多 1 次，M-16）
export interface DeckCardRef {
  id: string;
  upgraded?: boolean;
}

export type UpgradeDenyReason = 'unknown-card' | 'no-upgrade' | 'already-upgraded';

export interface UpgradeCheck {
  ok: boolean;
  reason?: UpgradeDenyReason;
  text: string; // UI 直接展示的文案，CD-13 不再自己拼
}

export const UPGRADE_TEXT = {
  ok: '可升级',
  unknownCard: '卡牌不存在',
  noUpgrade: '该卡无法升级',
  alreadyUpgraded: '已升级',
  noTarget: '所有卡牌均已升级',
} as const;

export function canUpgradeCard(card: CardDef | undefined, cardRef?: Pick<DeckCardRef, 'upgraded'>): UpgradeCheck {
  if (!card) return { ok: false, reason: 'unknown-card', text: UPGRADE_TEXT.unknownCard };
  if (cardRef?.upgraded) return { ok: false, reason: 'already-upgraded', text: UPGRADE_TEXT.alreadyUpgraded };
  if (!card.upgrade) return { ok: false, reason: 'no-upgrade', text: UPGRADE_TEXT.noUpgrade };
  return { ok: true, text: UPGRADE_TEXT.ok };
}

export function upgradeTargets(deck: readonly DeckCardRef[], cards: Record<string, CardDef>): number[] {
  const targets: number[] = [];
  deck.forEach((cardRef, index) => {
    if (canUpgradeCard(cards[cardRef.id], cardRef).ok) targets.push(index);
  });
  return targets;
}

export interface UpgradeAvailability {
  enabled: boolean; // false 时 CD-13 把升级选项置灰，不报错、不空过（M-82）
  text: string;
  targets: number[];
}

export function campfireUpgradeAvailability(deck: readonly DeckCardRef[], cards: Record<string, CardDef>): UpgradeAvailability {
  const targets = upgradeTargets(deck, cards);
  if (targets.length === 0) return { enabled: false, text: UPGRADE_TEXT.noTarget, targets };
  return { enabled: true, text: UPGRADE_TEXT.ok, targets };
}

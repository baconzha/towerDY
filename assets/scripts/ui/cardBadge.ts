// E18：升级角标兜底判定 —— 直接读合并表 CARDS，不在 prefab 里挂角标节点
// AU 的 prefab 只负责卡面布局，角标显隐统一走这一行判定，避免美术资源漏挂

import { CARDS } from '../data/cards';
import { BADGE_ANCHOR, BADGE_LAYER, BADGE_SPRITES } from './cardBadgeAnchor';

export interface BadgeMount {
  layer: string;
  anchor: typeof BADGE_ANCHOR;
  sprite: string;
}

export function shouldShowUpgradeBadge(cardId: string): boolean {
  const card = CARDS.find((item) => item.id === cardId);
  return card !== undefined && card.upgrade !== null && card.upgrade !== undefined;
}

// E18 / AU badge_anchor：角标挂独立层，位置取生成物里的锚点；不可升返回 null
export function badgeMountFor(cardId: string, upgraded = false): BadgeMount | null {
  if (!shouldShowUpgradeBadge(cardId)) return null;
  return {
    layer: BADGE_LAYER,
    anchor: BADGE_ANCHOR,
    sprite: upgraded ? BADGE_SPRITES.upgraded : BADGE_SPRITES.upgradable,
  };
}

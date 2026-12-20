// E18：升级角标兜底判定 —— 直接读合并表 CARDS，不在 prefab 里挂角标节点
// AU 的 prefab 只负责卡面布局，角标显隐统一走这一行判定，避免美术资源漏挂

import { CARDS } from '../data/cards';

export function shouldShowUpgradeBadge(cardId: string): boolean {
  const card = CARDS.find((item) => item.id === cardId);
  return card !== undefined && card.upgrade !== null && card.upgrade !== undefined;
}

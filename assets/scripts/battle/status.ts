// 护甲与四关键词：力量 strength / 易伤 vulnerable / 虚弱 weak / 中毒 poison
// 全部为纯函数，不依赖战斗状态对象，便于单独测试（CD-05）

export type StatusKey = 'strength' | 'vulnerable' | 'weak' | 'poison' | 'thorns';

// buff / debuff 白名单分开（M-10 / GC G-E4）：MVP 的 buff 只留 strength
// thorns 结算仍在 damage.ts 待审核确认，但数据层不允许出现，避免不进 MVP 的机制混入卡表
export const BUFF_KEYS: readonly StatusKey[] = ['strength'];
export const DEBUFF_KEYS: readonly StatusKey[] = ['vulnerable', 'weak', 'poison'];
export const STATUS_KEYS: readonly StatusKey[] = ['strength', 'vulnerable', 'weak', 'poison', 'thorns'];

// 易伤/虚弱层数上限 5（M-25）
export const STATUS_CAPS: Partial<Record<StatusKey, number>> = { vulnerable: 5, weak: 5 };

export type StatusMap = Partial<Record<StatusKey, number>>;

export function getStatus(map: StatusMap, key: StatusKey): number {
  return map[key] ?? 0;
}

// 显示或结算后清掉 0 值，保证状态表不会累积无效键
export function setStatus(map: StatusMap, key: StatusKey, value: number): StatusMap {
  const next: StatusMap = { ...map };
  if (value > 0) next[key] = value;
  else delete next[key];
  return next;
}

export function addStatus(map: StatusMap, key: StatusKey, delta: number): StatusMap {
  const cap = STATUS_CAPS[key];
  const raw = getStatus(map, key) + delta;
  return setStatus(map, key, cap === undefined ? raw : Math.min(raw, cap));
}

export interface DamageInput {
  base: number;
  attacker: StatusMap;
  defender: StatusMap;
}

// 伤害口径（GD-02 §4.1，CD-05 冻结）：
// d1 = 基础 + 力量 → 易伤 floor(d1 × 1.5) → 虚弱 floor(d2 × 0.75)
// 两处各自取整，不合并成 1.125 一次取整
export function calcDamage(input: DamageInput): number {
  let value = input.base + getStatus(input.attacker, 'strength');
  if (value < 0) value = 0;
  if (getStatus(input.defender, 'vulnerable') > 0) value = Math.floor(value * 1.5);
  if (getStatus(input.attacker, 'weak') > 0) value = Math.floor(value * 0.75);
  return Math.max(0, value);
}

export interface BlockedDamage {
  block: number;
  hp: number;
  blocked: number;
  hpLost: number;
}

// 护甲先吸收，溢出部分扣血；护甲不为负
export function absorbDamage(block: number, hp: number, damage: number): BlockedDamage {
  const blocked = Math.min(Math.max(block, 0), Math.max(damage, 0));
  // 溢出伤害不能超过剩余血量，否则统计与回放会多算
  const hpLost = Math.min(Math.max(damage - blocked, 0), Math.max(hp, 0));
  return { block: Math.max(block - blocked, 0), hp: Math.max(hp - hpLost, 0), blocked, hpLost };
}

export interface PoisonTick {
  statuses: StatusMap;
  damage: number;
}

// 中毒：回合末按层数扣血且无视护甲，层数 -1
// 注：层数衰减规则待 GD-02 规则书确认，当前按"每回合 -1"实现
export function tickPoison(map: StatusMap): PoisonTick {
  const stack = getStatus(map, 'poison');
  if (stack <= 0) return { statuses: map, damage: 0 };
  return { statuses: setStatus(map, 'poison', stack - 1), damage: stack };
}

// 易伤/虚弱的剩余回合数，-1 后归零
export function tickTemporaryStatuses(map: StatusMap): StatusMap {
  let next = map;
  for (const key of ['vulnerable', 'weak'] as const) {
    const stack = getStatus(next, key);
    if (stack > 0) next = setStatus(next, key, stack - 1);
  }
  return next;
}

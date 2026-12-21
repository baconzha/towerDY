// GD-05 · 敌人与意图契约（D8 冻结）+ GC-03 数值定稿（D16）
// 12 个敌人：8 普通 + 3 精英 + 1 Boss（三阶段）
// 归属：结构/文案 GD，HP/伤害/护甲/层数/weight/summonCap GC
// 精英与 Boss 的 special 结算（召唤 / 护盾加成 / 狂暴）归 CD-08/CD-09，本批只接入数据

export type IntentType = 'attack' | 'multi' | 'defend' | 'buff' | 'debuff' | 'attack_debuff' | 'charge' | 'special';

// 与 battle/status.ts 的四关键词同集合；thorns 不在 MVP 数据里（GC G-E4）
export type IntentStatusKey = 'strength' | 'vulnerable' | 'weak' | 'poison';

export interface IntentDef {
  id: string; // <敌人短名>_<动作>
  type: IntentType;
  value?: number; // 伤害 / 护甲 / 层数 / 召唤物 HP
  hit?: number; // multi 段数；special 召唤数量
  status?: IntentStatusKey; // buff / debuff / attack_debuff 专用
  statusValue?: number;
  text: string; // HUD 文案，≤ 8 字（GD D20 冻结）
  weight?: number; // weighted 池用
  next?: string; // charge 专用：强化意图 id
  phase?: 1 | 2 | 3; // Boss 专用
}

export interface EnemyDef {
  id: string;
  name: string;
  tier: 'normal' | 'elite' | 'boss';
  hp: number;
  pattern: 'loop' | 'weighted';
  intents: IntentDef[];
  mechanic?: 'summon' | 'shield' | 'rage';
  summonCap?: number;
  // E-21：Boss 阶段阈值来自数据（hp <= 阈值依次进入下一阶段），不在代码里写死
  phaseThresholds?: readonly number[];
}

// E-21：按数据阈值算当前阶段；CD-09 接 Boss 时按 phase 过滤加权池
export function enemyPhase(hp: number, def: EnemyDef): 1 | 2 | 3 {
  const thresholds = def.phaseThresholds ?? [];
  let phase: 1 | 2 | 3 = 1;
  for (const threshold of thresholds) {
    if (hp <= threshold && phase < 3) phase = (phase + 1) as 2 | 3;
  }
  return phase;
}

export const INTENT_TYPES: readonly IntentType[] = [
  'attack',
  'multi',
  'defend',
  'buff',
  'debuff',
  'attack_debuff',
  'charge',
  'special',
];

// CN-009 附条 / CD-08 前置：召唤物不参与抽取，只由 special 意图动态生成
export const SUMMON_RAT_ID = 'summon_rat';
export const SUMMON_RAT: EnemyDef = {
  id: SUMMON_RAT_ID,
  name: '腐鼠（召唤）',
  tier: 'normal',
  hp: 12,
  pattern: 'loop',
  intents: [
    { id: 'rat_bite', type: 'attack', value: 6, text: '撕咬' },
    { id: 'rat_bite', type: 'attack', value: 6, text: '撕咬' },
    { id: 'rat_gnaw', type: 'debuff', status: 'weak', statusValue: 1, text: '啃噬' },
  ],
};
export const SUMMON_ENEMIES: readonly EnemyDef[] = [SUMMON_RAT];

export const ENEMY_TIERS: readonly EnemyDef['tier'][] = ['normal', 'elite', 'boss'];
export const ENEMY_MECHANICS: readonly NonNullable<EnemyDef['mechanic']>[] = ['summon', 'shield', 'rage'];
export const ENEMY_FIELDS: readonly string[] = [
  'id',
  'name',
  'tier',
  'hp',
  'pattern',
  'intents',
  'mechanic',
  'summonCap',
  'phaseThresholds',
];
export const INTENT_FIELDS: readonly string[] = [
  'id',
  'type',
  'value',
  'hit',
  'status',
  'statusValue',
  'text',
  'weight',
  'next',
  'phase',
];

export const ENEMIES: readonly EnemyDef[] = [
  // ---- 8 普通（GC-03 §2 定稿）----
  {
    id: 'rot_rat',
    name: '腐鼠',
    tier: 'normal',
    hp: 32,
    pattern: 'loop',
    intents: [
      { id: 'rat_bite', type: 'attack', value: 6, text: '撕咬' },
      { id: 'rat_bite', type: 'attack', value: 6, text: '撕咬' },
      { id: 'rat_gnaw', type: 'debuff', status: 'weak', statusValue: 1, text: '啃蚀' },
    ],
  },
  {
    id: 'skeleton',
    name: '骷髅兵',
    tier: 'normal',
    hp: 40,
    pattern: 'loop',
    intents: [
      { id: 'skel_slash', type: 'attack', value: 8, text: '挥砍' },
      { id: 'skel_guard', type: 'defend', value: 5, text: '举盾' },
    ],
  },
  {
    id: 'stone_gargoyle',
    name: '石像鬼',
    tier: 'normal',
    hp: 42,
    pattern: 'weighted',
    intents: [
      { id: 'gar_harden', type: 'defend', value: 6, weight: 30, text: '硬化' },
      { id: 'gar_smash', type: 'attack', value: 9, weight: 50, text: '砸击' },
      { id: 'gar_roar', type: 'buff', status: 'strength', statusValue: 1, weight: 20, text: '低吼' },
    ],
  },
  {
    id: 'bog_slug',
    name: '沼泽蛞蝓',
    tier: 'normal',
    hp: 36,
    pattern: 'loop',
    intents: [
      { id: 'slug_ooze', type: 'debuff', status: 'weak', statusValue: 1, text: '黏液' },
      { id: 'slug_slam', type: 'attack', value: 7, text: '重压' },
    ],
  },
  {
    id: 'ghoul',
    name: '食尸鬼',
    tier: 'normal',
    hp: 40,
    pattern: 'loop',
    intents: [
      { id: 'ghoul_feast', type: 'buff', status: 'strength', statusValue: 1, text: '啃食' },
      { id: 'ghoul_claw', type: 'attack', value: 6, text: '利爪' },
    ],
  },
  {
    id: 'venom_spider',
    name: '毒蛛',
    tier: 'normal',
    hp: 34,
    pattern: 'loop',
    intents: [
      { id: 'spider_sting', type: 'attack_debuff', value: 5, status: 'poison', statusValue: 2, text: '毒刺' },
      { id: 'spider_web', type: 'debuff', status: 'weak', statusValue: 1, text: '吐丝' },
    ],
  },
  {
    id: 'undead_archer',
    name: '亡灵弓手',
    tier: 'normal',
    hp: 30,
    pattern: 'loop',
    intents: [
      { id: 'archer_volley', type: 'multi', value: 3, hit: 3, text: '连射' },
      { id: 'archer_aim', type: 'debuff', status: 'vulnerable', statusValue: 1, text: '瞄准' },
    ],
  },
  {
    id: 'rift_beast',
    name: '裂地兽',
    tier: 'normal',
    hp: 46,
    pattern: 'loop',
    intents: [
      { id: 'beast_swipe', type: 'attack', value: 10, text: '横扫' },
      { id: 'beast_charge', type: 'charge', value: 16, next: 'beast_quake', text: '蓄力' },
      { id: 'beast_quake', type: 'attack', value: 16, text: '崩地' },
    ],
  },

  // ---- 3 精英（GC-03 §4，机制见 mechanic）----
  {
    id: 'elite_warden',
    name: '石卫',
    tier: 'elite',
    hp: 115,
    pattern: 'loop',
    intents: [
      { id: 'warden_crush', type: 'attack', value: 14, text: '碾压' },
      // shield 机制：获得 12 甲，并使紧接的下一次攻击 +6（CD-08 按 mechanic 特判）
      { id: 'warden_bulwark', type: 'defend', value: 12, text: '垒壁' },
      { id: 'warden_bash', type: 'attack_debuff', value: 12, status: 'vulnerable', statusValue: 2, text: '破阵' },
    ],
  },
  {
    id: 'elite_summoner',
    name: '招魂者',
    tier: 'elite',
    hp: 104,
    pattern: 'loop',
    mechanic: 'summon',
    // CN-010：场上敌人总数上限（含本体）默认 4 → 最多 3 只腐鼠
    summonCap: 4,
    intents: [
      { id: 'summoner_hex', type: 'debuff', status: 'vulnerable', statusValue: 2, text: '蚀咒' },
      { id: 'summoner_staff', type: 'attack', value: 12, text: '杖击' },
      // special：召唤腐鼠（HP 12），同屏上限 summonCap
      { id: 'summoner_call', type: 'special', value: 12, text: '唤骨' },
    ],
  },
  {
    id: 'elite_berserker',
    name: '狂徒',
    tier: 'elite',
    hp: 122,
    pattern: 'loop',
    mechanic: 'rage',
    intents: [
      { id: 'berserk_cleave', type: 'multi', value: 9, hit: 2, text: '双斩' },
      { id: 'berserk_roar', type: 'buff', status: 'strength', statusValue: 2, text: '咆哮' },
      { id: 'berserk_smash', type: 'attack', value: 18, text: '碎颅' },
    ],
  },

  // ---- Boss（GC-03 §5：240 HP，三阶段加权池）----
  {
    id: 'boss_stoneheart',
    name: '石心·塔守',
    tier: 'boss',
    hp: 240,
    pattern: 'weighted',
    phaseThresholds: [160, 80],
    intents: [
      { id: 'boss_sweep', type: 'attack', value: 10, weight: 45, phase: 1, text: '横扫' },
      { id: 'boss_judge', type: 'debuff', status: 'vulnerable', statusValue: 2, weight: 25, phase: 1, text: '裁决' },
      { id: 'boss_wall', type: 'defend', value: 10, weight: 30, phase: 1, text: '石墙' },
      { id: 'boss_barrage', type: 'multi', value: 6, hit: 3, weight: 45, phase: 2, text: '三连' },
      { id: 'boss_rally', type: 'buff', status: 'strength', statusValue: 2, weight: 20, phase: 2, text: '号令' },
      { id: 'boss_crush', type: 'attack_debuff', value: 9, status: 'weak', statusValue: 2, weight: 35, phase: 2, text: '粉碎' },
      { id: 'boss_doom_charge', type: 'charge', value: 26, next: 'boss_doom', weight: 45, phase: 3, text: '蓄力' },
      { id: 'boss_quake', type: 'attack', value: 12, weight: 35, phase: 3, text: '震地' },
      { id: 'boss_call', type: 'special', value: 15, hit: 2, weight: 20, phase: 3, text: '唤骨' },
      // 下面这条只由 boss_doom_charge.next 指向，不进加权池（weight 0）
      { id: 'boss_doom', type: 'attack', value: 26, weight: 0, phase: 3, text: '终焉' },
    ],
  },
];

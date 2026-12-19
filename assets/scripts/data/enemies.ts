// GD-05 · 敌人与意图契约（候选，D8 随卡表冻结；errata E1）
// 目标：B1 后续任务（CD-06 意图 AI / CD-08 精英 / CD-09 Boss）直接消费
// 本批只落 8 只普通敌人；精英与 Boss 由 CD-08/CD-09 按 GD-05 §4/§5 接入
// 数值为初值，GC-03 覆盖；文案与结构归 GD

export type IntentType = 'attack' | 'multi' | 'defend' | 'buff' | 'debuff' | 'attack_debuff' | 'charge' | 'special';

// 与 battle/status.ts 的 StatusKey 同集合；这里独立声明，避免 data 层反向依赖 battle 层
export type IntentStatusKey = 'strength' | 'vulnerable' | 'weak' | 'poison';

export interface IntentDef {
  id: string; // <敌人短名>_<动作>
  type: IntentType;
  value?: number; // 伤害 / 护甲 / 层数
  hit?: number; // multi 专用，缺省 1
  status?: IntentStatusKey; // buff / debuff / attack_debuff 专用
  statusValue?: number;
  text: string; // HUD 文案，≤ 8 字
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

export const ENEMY_TIERS: readonly EnemyDef['tier'][] = ['normal', 'elite', 'boss'];
export const ENEMY_FIELDS: readonly string[] = ['id', 'name', 'tier', 'hp', 'pattern', 'intents', 'mechanic', 'summonCap'];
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
    hp: 46,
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
    hp: 44,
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
    hp: 50,
    pattern: 'loop',
    intents: [
      { id: 'beast_swipe', type: 'attack', value: 10, text: '横扫' },
      { id: 'beast_charge', type: 'charge', value: 16, next: 'beast_quake', text: '蓄力' },
      { id: 'beast_quake', type: 'attack', value: 16, text: '崩地' },
    ],
  },
];

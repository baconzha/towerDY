// 测试夹具：允许用自定义表构造 ContentPack，便于把数值固定成断言可算的值

import { createContent, type ContentPack } from '../../assets/scripts/data/index';
import { STARTER_DECK } from '../../assets/scripts/data/cards';
import { CARDS } from '../../assets/scripts/data/cards';
import { PLAYER, type PlayerDef } from '../../assets/scripts/data/battle';
import { ENEMIES, SUMMON_ENEMIES, type EnemyDef } from '../../assets/scripts/data/enemies';
import type { CardDef } from '../../assets/scripts/data/cards';

export interface FixtureOptions {
  cards?: readonly CardDef[];
  player?: PlayerDef;
  enemies?: readonly EnemyDef[];
  extraEnemies?: readonly EnemyDef[];
  starterDeck?: readonly string[];
}

// 高血量低攻击木桩：用于"连点 20 次回合"这类需要长局的断言
export const TANK_ID = 'tank';
export const DUMMY_ID = 'rot_rat';

export const TANK: EnemyDef = {
  id: TANK_ID,
  name: '木桩',
  tier: 'normal',
  hp: 999,
  pattern: 'loop',
  intents: [{ id: 'tank_hit', type: 'attack', value: 1, text: '轻击' }],
};

export function makeContent(options: FixtureOptions = {}): ContentPack {
  return createContent({
    // 默认带上池卡：内容层已合并 30 张，测试要能按 id 直接引用
    cards: options.cards ?? CARDS,
    player: options.player ?? PLAYER,
    enemies: options.enemies ?? [...ENEMIES, TANK],
    extraEnemies: options.extraEnemies ?? SUMMON_ENEMIES,
    starterDeck: options.starterDeck ?? STARTER_DECK,
  });
}

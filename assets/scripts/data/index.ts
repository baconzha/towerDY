// 内容包装配：卡表 + 玩家基线 + 敌人表 → 一个只读 ContentPack
// 给测试/跑分留 createContent() 注入口，正式对局用 CONTENT

import { CARDS, STARTER_DECK, type CardDef } from './cards';
import { PLAYER, type PlayerDef } from './battle';
import { ENEMIES, type EnemyDef } from './enemies';

export interface ContentPack {
  cards: Readonly<Record<string, CardDef>>;
  cardList: readonly CardDef[];
  player: PlayerDef;
  enemies: Readonly<Record<string, EnemyDef>>;
  enemyList: readonly EnemyDef[];
  starterDeck: readonly string[];
}

export interface ContentInput {
  cards: readonly CardDef[];
  player: PlayerDef;
  enemies: readonly EnemyDef[];
  starterDeck: readonly string[];
}

export const DATA_VERSION = 'b1-stub-1';

export function createContent(input: ContentInput): ContentPack {
  const cards: Record<string, CardDef> = {};
  for (const def of input.cards) {
    if (cards[def.id]) throw new Error(`重复卡牌 id: ${def.id}`);
    cards[def.id] = def;
  }
  const enemies: Record<string, EnemyDef> = {};
  for (const def of input.enemies) {
    if (enemies[def.id]) throw new Error(`重复敌人 id: ${def.id}`);
    enemies[def.id] = def;
  }
  for (const id of input.starterDeck) {
    if (!cards[id]) throw new Error(`初始牌组引用了不存在的卡牌: ${id}`);
  }
  return {
    cards,
    cardList: input.cards.slice(),
    player: input.player,
    enemies,
    enemyList: input.enemies.slice(),
    starterDeck: input.starterDeck.slice(),
  };
}

export const CONTENT: ContentPack = createContent({
  cards: CARDS,
  player: PLAYER,
  enemies: ENEMIES,
  starterDeck: STARTER_DECK,
});

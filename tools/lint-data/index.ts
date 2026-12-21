// lint:data（CD-04）：卡表/玩家表/敌人与意图表的字段冻结与合法性校验
// 用法：npm run lint:data [-- --json]；有非法项时退出码 1
// RV-03 用它复核 GD/GC 交付的表；遗物 hook 白名单（CD-11 / GC-02）也走这里

import { spawnSync } from 'node:child_process';
import { HOOK_WHITELIST, type HookName } from '../../assets/scripts/battle/hooks';
import { BUFF_KEYS, DEBUFF_KEYS } from '../../assets/scripts/battle/status';
import { CARD_TEXT } from '../../assets/scripts/data/cards.text';
import type { CardDef } from '../../assets/scripts/data/cards';
import { CARD_TABLE_COLUMNS, cardRows, validateCardTableRows } from '../export-card-table/index';
import {
  CARD_FIELDS,
  CARD_POOLS,
  CARD_RARITIES,
  CARD_TARGETS,
  CARD_TYPES,
  CARDS,
  EFFECT_KINDS,
  KEYWORDS,
  STARTER_DECK,
  UPGRADE_FIELDS,
} from '../../assets/scripts/data/cards';
import { BLOCK_DECAYS, PLAYER, PLAYER_FIELDS, TARGET_RULES } from '../../assets/scripts/data/battle';
import {
  ENEMIES,
  ENEMY_FIELDS,
  ENEMY_MECHANICS,
  ENEMY_TIERS,
  INTENT_FIELDS,
  INTENT_TYPES,
  type EnemyDef,
  type IntentDef,
} from '../../assets/scripts/data/enemies';

export interface Issue {
  where: string;
  message: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function checkFields(obj: Record<string, unknown>, allowed: readonly string[], where: string, issues: Issue[]): void {
  for (const key of Object.keys(obj)) {
    if (allowed.indexOf(key) < 0) issues.push({ where, message: `字段冻结：出现未登记字段 "${key}"` });
    if (typeof obj[key] === 'function') issues.push({ where, message: `不允许函数：字段 "${key}" 是函数` });
  }
}

export function lintCards(input: unknown): Issue[] {
  const issues: Issue[] = [];
  if (!Array.isArray(input)) return [{ where: 'cards', message: 'card 列表必须是数组' }];
  const seen = new Set<string>();
  input.forEach((raw, index) => {
    const where = `cards[${index}]`;
    if (!isObject(raw)) {
      issues.push({ where, message: '卡牌必须是对象' });
      return;
    }
    checkFields(raw, CARD_FIELDS, where, issues);
    const id = raw.id;
    if (typeof id !== 'string' || id.length === 0) issues.push({ where, message: 'id 必须是非空字符串' });
    else if (seen.has(id)) issues.push({ where, message: `重复 id: ${id}` });
    else seen.add(id);
    if (typeof raw.name !== 'string' || raw.name.length === 0 || raw.name.length > 5) {
      issues.push({ where, message: 'name 必须是 1–5 字' });
    }
    if (typeof raw.desc !== 'string' || raw.desc.length > 28) {
      issues.push({ where, message: 'desc 必须 ≤28 字（720 宽 2 行）' });
    }
    if (typeof raw.type !== 'string' || CARD_TYPES.indexOf(raw.type as never) < 0) {
      issues.push({ where, message: `type 必须是 ${CARD_TYPES.join('/')}（防御牌用 skill，errata E2）` });
    }
    if (!isInt(raw.cost) || raw.cost < 0 || raw.cost > 3) issues.push({ where, message: 'cost 必须是 0–3 整数' });
    if (typeof raw.rarity !== 'string' || CARD_RARITIES.indexOf(raw.rarity as never) < 0) {
      issues.push({ where, message: `rarity 必须是 ${CARD_RARITIES.join('/')}` });
    }
    if (typeof raw.target !== 'string' || CARD_TARGETS.indexOf(raw.target as never) < 0) {
      issues.push({ where, message: `target 必须是 ${CARD_TARGETS.join('/')}` });
    }
    if (typeof raw.pool !== 'string' || CARD_POOLS.indexOf(raw.pool as never) < 0) {
      issues.push({ where, message: `pool 必须是 ${CARD_POOLS.join('/')}` });
    }
    if (raw.exhaust !== undefined && typeof raw.exhaust !== 'boolean') {
      issues.push({ where, message: 'exhaust 必须是 boolean' });
    }
    if (!Array.isArray(raw.keywords)) {
      issues.push({ where, message: 'keywords 必须是数组' });
    } else {
      for (const keyword of raw.keywords) {
        if (typeof keyword !== 'string' || KEYWORDS.indexOf(keyword as never) < 0) {
          issues.push({ where, message: `未登记关键词: ${String(keyword)}（只允许 ${KEYWORDS.join('/')}）` });
        }
      }
    }
    if (!Array.isArray(raw.effects) || raw.effects.length === 0) {
      issues.push({ where, message: 'effects 必须是非空数组' });
      return;
    }
    lintDescNumbers(raw, where, issues);
    lintKeywordsAgainstEffects(raw, where, issues);
    if (raw.upgrade === undefined) {
      issues.push({ where, message: 'upgrade 字段缺失：不可升必须显式写 null（E-13）' });
    } else if (raw.upgrade !== null) {
      lintUpgrade(raw.upgrade as unknown, where, issues);
    }
    raw.effects.forEach((effect, effectIndex) => {
      const effectWhere = `${where}.effects[${effectIndex}]`;
      if (!isObject(effect)) {
        issues.push({ where: effectWhere, message: 'Effect 必须是对象' });
        return;
      }
      if (typeof effect.kind !== 'string' || EFFECT_KINDS.indexOf(effect.kind as never) < 0) {
        issues.push({ where: effectWhere, message: `Effect.kind 必须是 ${EFFECT_KINDS.join('/')}` });
        return;
      }
      for (const key of Object.keys(effect)) {
        if (typeof effect[key] === 'function') {
          issues.push({ where: effectWhere, message: `Effect 内不允许函数：${key}` });
        }
      }
      if (effect.kind === 'buff' || effect.kind === 'debuff') {
        const allowed = effect.kind === 'buff' ? BUFF_KEYS : DEBUFF_KEYS;
        if (typeof effect.key !== 'string' || allowed.indexOf(effect.key as never) < 0) {
          issues.push({ where: effectWhere, message: `${effect.kind}.key 必须是 ${allowed.join('/')} 之一（M-10）` });
        }
        if (!isInt(effect.value)) issues.push({ where: effectWhere, message: `${effect.kind}.value 必须是整数` });
      }
      if (effect.kind === 'damage' || effect.kind === 'block' || effect.kind === 'draw') {
        if (!isInt(effect.value) || effect.value < 0) {
          issues.push({ where: effectWhere, message: 'Effect.value 必须是 ≥0 整数' });
        }
      }
      if (effect.kind === 'damage' && effect.hit !== undefined && (!isInt(effect.hit) || effect.hit < 1)) {
        issues.push({ where: effectWhere, message: 'Effect.hit 是总段数，必须是 ≥1 整数（errata E11）' });
      }
    });
  });
  return issues;
}

// desc 里的每个数字都必须能在 effects 中找到（审核裁定：设为 error）
function effectNumbers(effects: unknown): Set<number> {
  const numbers = new Set<number>();
  if (!Array.isArray(effects)) return numbers;
  for (const effect of effects) {
    if (!isObject(effect)) continue;
    for (const key of ['value', 'hit', 'statusValue']) {
      const value = effect[key];
      if (typeof value === 'number') numbers.add(value);
    }
  }
  return numbers;
}

function lintDescNumbers(raw: Record<string, unknown>, where: string, issues: Issue[]): void {
  if (typeof raw.desc !== 'string') return;
  const allowed = effectNumbers(raw.effects);
  for (const match of raw.desc.match(/\d+/g) ?? []) {
    const value = Number(match);
    if (!allowed.has(value)) {
      issues.push({ where, message: `desc 中的数字 ${value} 未出现在 effects 中（M-09 防漂移）` });
    }
  }
}

// keywords 仅展示，但每个词必须出现在 effects 的 buff/debuff key 中（M-09）
function lintKeywordsAgainstEffects(raw: Record<string, unknown>, where: string, issues: Issue[]): void {
  if (!Array.isArray(raw.keywords) || !Array.isArray(raw.effects)) return;
  const keys = new Set<string>();
  for (const effect of raw.effects) {
    if (isObject(effect) && (effect.kind === 'buff' || effect.kind === 'debuff') && typeof effect.key === 'string') {
      keys.add(effect.key);
    }
  }
  for (const keyword of raw.keywords) {
    if (typeof keyword === 'string' && !keys.has(keyword)) {
      issues.push({ where, message: `keyword "${keyword}" 未出现在 effects 的 buff/debuff 中` });
    }
  }
}

// upgrade 内嵌字段（M-12）：只允许 4 个字段，数值区间与 effects 形状同卡表
function lintUpgrade(upgrade: unknown, where: string, issues: Issue[]): void {
  if (!isObject(upgrade)) {
    issues.push({ where, message: 'upgrade 必须是对象' });
    return;
  }
  checkFields(upgrade, UPGRADE_FIELDS, `${where}.upgrade`, issues);
  if (upgrade.cost !== undefined && (!isInt(upgrade.cost) || upgrade.cost < 0 || upgrade.cost > 3)) {
    issues.push({ where: `${where}.upgrade`, message: 'upgrade.cost 必须是 0–3 整数' });
  }
  if (upgrade.exhaust !== undefined && typeof upgrade.exhaust !== 'boolean') {
    issues.push({ where: `${where}.upgrade`, message: 'upgrade.exhaust 必须是 boolean' });
  }
  if (upgrade.desc !== undefined && (typeof upgrade.desc !== 'string' || upgrade.desc.length > 28)) {
    issues.push({ where: `${where}.upgrade`, message: 'upgrade.desc 必须 ≤28 字' });
  }
  if (upgrade.effects !== undefined) {
    if (!Array.isArray(upgrade.effects) || upgrade.effects.length === 0) {
      issues.push({ where: `${where}.upgrade`, message: 'upgrade.effects 必须是非空数组' });
      return;
    }
    for (const effect of upgrade.effects) {
      if (isObject(effect) && typeof effect.kind === 'string' && EFFECT_KINDS.indexOf(effect.kind as never) < 0) {
        issues.push({ where: `${where}.upgrade`, message: `upgrade.effects 含未登记 kind: ${effect.kind}` });
      }
    }
    if (typeof upgrade.desc === 'string') {
      const allowed = new Set<number>();
      for (const number of effectNumbers(upgrade.effects)) allowed.add(number);
      for (const match of upgrade.desc.match(/\d+/g) ?? []) {
        if (!allowed.has(Number(match))) {
          issues.push({ where: `${where}.upgrade`, message: `upgrade.desc 中的数字 ${match} 未出现在 upgrade.effects 中` });
        }
      }
    }
  }
}

export function lintPlayer(input: unknown): Issue[] {
  const issues: Issue[] = [];
  if (!isObject(input)) return [{ where: 'player', message: 'player 必须是对象' }];
  checkFields(input, PLAYER_FIELDS, 'player', issues);
  const ranged: Array<[string, number, number]> = [
    ['hp', 1, 999],
    ['energyPerTurn', 0, 10],
    ['handSize', 1, 10],
    ['drawPerTurn', 0, 10],
    ['maxHandSize', 1, 20],
    ['baseAttack', 0, 99],
    ['autoAttackHits', 1, 10],
    ['startGold', 0, 999],
  ];
  for (const [key, min, max] of ranged) {
    const value = input[key];
    if (!isInt(value) || value < min || value > max) {
      issues.push({ where: 'player', message: `${key} 必须是 ${min}–${max} 的整数` });
    }
  }
  if (typeof input.targetRule !== 'string' || TARGET_RULES.indexOf(input.targetRule as never) < 0) {
    issues.push({ where: 'player', message: `targetRule 必须是 ${TARGET_RULES.join('/')}` });
  }
  if (typeof input.blockDecay !== 'string' || BLOCK_DECAYS.indexOf(input.blockDecay as never) < 0) {
    issues.push({ where: 'player', message: `blockDecay 必须是 ${BLOCK_DECAYS.join('/')}` });
  }
  if (typeof input.firstTurnKeepBlock !== 'boolean') {
    issues.push({ where: 'player', message: 'firstTurnKeepBlock 必须是 boolean（M-03）' });
  }
  return issues;
}

// Q25：表内同 type 最长连续不得超过 2；运行期 weighted 另有顺延逻辑，lint 只做静态校验
function lintTypeRuns(intents: readonly IntentDef[], label: string, issues: Issue[]): void {
  let run = 1;
  for (let i = 1; i < intents.length; i++) {
    if (intents[i].type === intents[i - 1].type) run += 1;
    else run = 1;
    if (run === 3) issues.push({ where: label, message: `Q25：同 type 连续超过 2 次（type=${intents[i].type}）` });
  }
}

function lintIntents(def: EnemyDef, where: string, issues: Issue[]): void {
  if (def.intents.length === 0) {
    issues.push({ where: `${where}.intents`, message: '意图组不能为空' });
    return;
  }
  const ids = new Set<string>();
  for (const intent of def.intents) ids.add(intent.id);
  // 被 charge.next 指向的意图不进加权池（weight 0 合法）
  const chargeTargets = new Set<string>();
  for (const intent of def.intents) {
    if (intent.type === 'charge' && typeof intent.next === 'string') chargeTargets.add(intent.next);
  }
  def.intents.forEach((intent: IntentDef, index) => {
    const intentWhere = `${where}.intents[${index}]`;
    checkFields(intent as unknown as Record<string, unknown>, INTENT_FIELDS, intentWhere, issues);
    if (typeof intent.id !== 'string' || intent.id.length === 0) {
      issues.push({ where: intentWhere, message: '意图 id 必须是非空字符串' });
    }
    if (INTENT_TYPES.indexOf(intent.type) < 0) {
      issues.push({ where: intentWhere, message: `意图 type 必须是 ${INTENT_TYPES.join('/')}` });
    }
    if (typeof intent.text !== 'string' || intent.text.length === 0 || intent.text.length > 8) {
      issues.push({ where: intentWhere, message: '意图 text 必须是 1–8 字（HUD 单行）' });
    }
    if (intent.type === 'multi') {
      if (!isInt(intent.value) || intent.value < 0) issues.push({ where: intentWhere, message: 'multi.value 必须是 ≥0 整数' });
      if (!isInt(intent.hit) || intent.hit < 1) issues.push({ where: intentWhere, message: 'multi.hit 必须是 ≥1 整数' });
    }
    if (intent.type === 'charge') {
      if (!isInt(intent.value)) issues.push({ where: intentWhere, message: 'charge.value 必须预告伤害' });
      if (typeof intent.next !== 'string' || !ids.has(intent.next)) {
        issues.push({ where: intentWhere, message: 'charge.next 必须指向同一敌人的意图 id（errata E1）' });
      }
    }
    if (intent.type === 'buff' || intent.type === 'debuff' || intent.type === 'attack_debuff') {
      if (typeof intent.status !== 'string' || KEYWORDS.indexOf(intent.status as never) < 0) {
        issues.push({ where: intentWhere, message: `${intent.type}.status 必须是 ${KEYWORDS.join('/')} 之一` });
      }
      if (!isInt(intent.statusValue)) issues.push({ where: intentWhere, message: `${intent.type}.statusValue 必须是整数` });
    }
    if (intent.phase !== undefined && [1, 2, 3].indexOf(intent.phase) < 0) {
      issues.push({ where: intentWhere, message: 'phase 只能是 1/2/3' });
    }
    if (def.pattern === 'weighted' && !isInt(intent.weight)) {
      issues.push({ where: intentWhere, message: 'weighted 敌人的意图必须有 weight' });
    }
    if (def.pattern === 'weighted' && isInt(intent.weight) && intent.weight === 0 && !chargeTargets.has(intent.id)) {
      issues.push({ where: intentWhere, message: 'weight 0 只允许被 charge.next 指向的意图（不进加权池）' });
    }
  });
  if (def.tier === 'boss' && def.pattern === 'weighted') {
    const phases = new Set(def.intents.map((intent) => intent.phase ?? 0));
    if (phases.size < 3) issues.push({ where, message: 'Boss 必须具备三阶段意图组（phase 1/2/3）' });
  }
  // Q25 静态校验：整表顺序 + 各 phase 子序列（weighted 实际只会在同 phase 内连抽）
  lintTypeRuns(def.intents, `${where}.intents`, issues);
  if (def.pattern === 'weighted') {
    for (const phase of [1, 2, 3]) {
      const subset = def.intents.filter((intent) => (intent.phase ?? 1) === phase);
      if (subset.length > 0) lintTypeRuns(subset, `${where}.intents.phase${phase}`, issues);
    }
  }
}

export function lintEnemies(input: unknown): Issue[] {
  const issues: Issue[] = [];
  if (!Array.isArray(input)) return [{ where: 'enemies', message: 'enemy 列表必须是数组' }];
  const seen = new Set<string>();
  input.forEach((raw, index) => {
    const where = `enemies[${index}]`;
    if (!isObject(raw)) {
      issues.push({ where, message: '敌人必须是对象' });
      return;
    }
    checkFields(raw, ENEMY_FIELDS, where, issues);
    if (typeof raw.id !== 'string' || raw.id.length === 0) issues.push({ where, message: 'id 必须是非空字符串' });
    else if (seen.has(raw.id)) issues.push({ where, message: `重复 id: ${raw.id}` });
    else seen.add(raw.id);
    if (typeof raw.name !== 'string' || raw.name.length === 0 || raw.name.length > 5) {
      issues.push({ where, message: 'name 必须是 1–5 字' });
    }
    if (!isInt(raw.hp) || raw.hp <= 0) issues.push({ where, message: 'hp 必须是正整数' });
    if (typeof raw.tier !== 'string' || ENEMY_TIERS.indexOf(raw.tier as never) < 0) {
      issues.push({ where, message: `tier 必须是 ${ENEMY_TIERS.join('/')}` });
    }
    if (raw.pattern !== 'loop' && raw.pattern !== 'weighted') {
      issues.push({ where, message: "pattern 必须是 'loop' 或 'weighted'" });
      return;
    }
    if (raw.mechanic !== undefined && ENEMY_MECHANICS.indexOf(raw.mechanic as never) < 0) {
      issues.push({ where, message: `mechanic 必须是 ${ENEMY_MECHANICS.join('/')}` });
    }
    if (raw.summonCap !== undefined && (!isInt(raw.summonCap) || raw.summonCap < 1 || raw.summonCap > 10)) {
      issues.push({ where, message: 'summonCap 必须是 1–10 整数' });
    }
    if (raw.mechanic === 'summon' && raw.summonCap === undefined) {
      issues.push({ where, message: 'summon 机制必须给 summonCap' });
    }
    // E-21：Boss 阶段阈值必须是数据字段，且严格递减
    const thresholds = raw.phaseThresholds;
    if (raw.tier === 'boss') {
      if (!Array.isArray(thresholds) || thresholds.length !== 2) {
        issues.push({ where, message: 'Boss 必须给 phaseThresholds 两个阈值（进入 P2/P3）' });
      } else if (
        !thresholds.every((value: unknown) => isInt(value) && (value as number) > 0 && (value as number) < (raw.hp as number)) ||
        !((thresholds[0] as number) > (thresholds[1] as number))
      ) {
        issues.push({ where, message: 'phaseThresholds 必须是两个 0<hp 且严格递减的整数' });
      }
    } else if (thresholds !== undefined) {
      issues.push({ where, message: 'phaseThresholds 只能用于 Boss' });
    }
    if (!Array.isArray(raw.intents)) {
      issues.push({ where, message: 'intents 必须是数组' });
      return;
    }
    lintIntents(raw as unknown as EnemyDef, where, issues);
  });
  return issues;
}

// 遗物表到位后（GC-02）逐件核对 hook 是否落在 8 个白名单内
export function lintRelicHooks(hooks: readonly unknown[]): Issue[] {
  const issues: Issue[] = [];
  for (const hook of hooks) {
    if (typeof hook !== 'string' || HOOK_WHITELIST.indexOf(hook as never) < 0) {
      issues.push({ where: 'relic.hooks', message: `hook 不在白名单内: ${String(hook)}` });
    }
  }
  return issues;
}

export interface RelicLike {
  id: string;
  hooks: Array<{ hook: string; order: number }>;
}

// 遗物表契约（M-07）：hook 必须在白名单内；同一 hook 内 order 唯一，按 order 串行执行
export function lintRelicTable(relics: readonly RelicLike[]): Issue[] {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const relic of relics) {
    if (!relic.id) issues.push({ where: 'relic.id', message: '遗物 id 不能为空' });
    const hookKeys = new Set<string>();
    for (const entry of relic.hooks ?? []) {
      if (HOOK_WHITELIST.indexOf(entry.hook as HookName) < 0) {
        issues.push({ where: relic.id, message: `hook 不在白名单内: ${entry.hook}` });
        continue;
      }
      const key = `${relic.id}:${entry.hook}:${entry.order}`;
      if (hookKeys.has(`${entry.hook}:${entry.order}`) || seen.has(key)) {
        issues.push({ where: relic.id, message: `同一 hook 内 order 重复: ${entry.hook}#${entry.order}（M-07）` });
      }
      hookKeys.add(`${entry.hook}:${entry.order}`);
      seen.add(key);
    }
  }
  return issues;
}

// C 方案：文案唯一来源 data/card-text.csv，cards.text.ts 由 codegen 生成
export function lintCardText(cards: readonly CardDef[], text: Readonly<Record<string, string>>): Issue[] {
  const issues: Issue[] = [];
  const ids = new Set(cards.map((card) => card.id));
  for (const card of cards) {
    if (!text[`card.${card.id}`]) {
      issues.push({ where: `card.${card.id}`, message: '文案缺失：data/card-text.csv 里没有 desc' });
      continue;
    }
    if (card.upgrade && typeof card.upgrade === 'object' && !text[`card.${card.id}.upgrade`]) {
      issues.push({ where: `card.${card.id}`, message: '升级文案缺失：卡可升级但没有 upgrade.desc' });
    }
    if (card.upgrade === null && text[`card.${card.id}.upgrade`]) {
      issues.push({ where: `card.${card.id}`, message: '不可升级卡（upgrade:null）不应有 upgrade.desc' });
    }
  }
  for (const key of Object.keys(text)) {
    const match = /^card\.([^.]+)(\.upgrade)?$/.exec(key);
    if (!match || !ids.has(match[1])) issues.push({ where: key, message: '文案表存在卡表里没有的 id' });
  }
  return issues;
}

// E18：AU 展示字段自检（keywords / upgrade 缺一列即 error）
export function lintCardTable(): Issue[] {
  const issues: Issue[] = [];
  for (const column of ['keywords', 'upgrade']) {
    if (CARD_TABLE_COLUMNS.indexOf(column as never) < 0) {
      issues.push({ where: 'AU-卡数据表', message: `导出缺列: ${column}` });
    }
  }
  for (const message of validateCardTableRows(cardRows())) {
    issues.push({ where: 'AU-卡数据表', message });
  }
  return issues;
}

export function lintContent(input: {
  cards: unknown;
  player: unknown;
  enemies: unknown;
  starterDeck: unknown;
}): Issue[] {
  const issues = [
    ...lintCards(input.cards),
    ...lintPlayer(input.player),
    ...lintEnemies(input.enemies),
    ...lintCardText(CARDS, CARD_TEXT),
    ...lintCardTable(),
  ];
  if (!Array.isArray(input.starterDeck)) {
    issues.push({ where: 'starterDeck', message: '初始牌组必须是数组' });
    return issues;
  }
  const ids = new Set<string>();
  if (Array.isArray(input.cards)) {
    for (const raw of input.cards) if (isObject(raw) && typeof raw.id === 'string') ids.add(raw.id);
  }
  for (const id of input.starterDeck) {
    if (typeof id !== 'string' || !ids.has(id)) {
      issues.push({ where: 'starterDeck', message: `引用了不存在的卡牌: ${String(id)}` });
    }
  }
  return issues;
}

function main(): void {
  const issues = lintContent({ cards: CARDS, player: PLAYER, enemies: ENEMIES, starterDeck: STARTER_DECK });
  // 生成物一致性：cards.text.ts 必须等于 data/card-text.csv 的 codegen 结果
  const check = spawnSync(process.execPath, ['tools/gen-card-text/index.js', '--check'], { encoding: 'utf8' });
  if (check.status !== 0) {
    issues.push({ where: 'cards.text.ts', message: '生成物与 data/card-text.csv 不一致（运行 npm run build:data）' });
  }
  const asJson = process.argv.slice(2).indexOf('--json') >= 0;
  if (asJson) {
    console.log(JSON.stringify({ ok: issues.length === 0, issues }, null, 2));
  } else if (issues.length === 0) {
    console.log(`lint:data OK（cards=${CARDS.length} enemies=${ENEMIES.length}）`);
  } else {
    for (const issue of issues) console.error(`${issue.where}: ${issue.message}`);
    console.error(`lint:data 失败：${issues.length} 项`);
  }
  if (issues.length > 0) process.exitCode = 1;
}

if (require.main === module) main();

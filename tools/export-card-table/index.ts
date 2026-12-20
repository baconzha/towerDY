// 卡数据只读表导出（AU E18）：从合并后的 CARDS 生成 Markdown + CSV
// 用法：npm run export:cards -- --out <目录>
// 列：id / 卡名 / 费用 / 类型 / 稀有度 / 描述 / keywords / upgrade（升级文案，— = 不可升）

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CARDS, type CardDef } from '../../assets/scripts/data/cards';
import { DATA_VERSION } from '../../assets/scripts/data/index';
import { CARD_TEXT_SOURCE_HASH } from '../../assets/scripts/data/cards.text';

// E18：AU 需要的全部展示字段；少一列 lint 报错
export const CARD_TABLE_COLUMNS = ['id', 'name', 'cost', 'desc', 'rarity', 'type', 'keywords', 'upgrade'] as const;
export type CardTableColumn = (typeof CARD_TABLE_COLUMNS)[number];

export interface CardRow {
  id: string;
  name: string;
  cost: number;
  type: string;
  rarity: string;
  desc: string;
  keywords: string;
  upgrade: string;
}

function upgradeText(card: CardDef): string {
  // E-13：null = 设计上不可升；undefined 由 lint 拦，导出侧按同义处理
  if (!card.upgrade) return '—';
  return card.upgrade.desc ?? '—';
}

export function cardRows(cards: readonly CardDef[] = CARDS): CardRow[] {
  return cards.map((card) => ({
    id: card.id,
    name: card.name,
    cost: card.cost,
    type: card.type,
    rarity: card.rarity,
    desc: card.desc ?? '',
    keywords: card.keywords.length > 0 ? card.keywords.join('/') : '—',
    upgrade: upgradeText(card),
  }));
}

// 展示字段自检：缺列、空 id/name、缺文案都算错误（keywords/upgrade 允许 '—'）
export function validateCardTableRows(rows: readonly CardRow[]): string[] {
  const errors: string[] = [];
  const required: CardTableColumn[] = ['id', 'name', 'cost', 'desc', 'rarity', 'type', 'keywords', 'upgrade'];
  for (const column of required) {
    if (CARD_TABLE_COLUMNS.indexOf(column) < 0) errors.push(`导出缺列: ${column}`);
  }
  if (rows.length === 0) errors.push('导出 0 行');
  for (const row of rows) {
    for (const column of required) {
      const value = row[column as keyof CardRow];
      if (value === undefined) errors.push(`行 ${row.id || '?'} 缺字段: ${column}`);
    }
    if (!row.id) errors.push('存在空 id 行');
    if (!row.name) errors.push(`行 ${row.id} 缺卡名`);
    if (!row.desc) errors.push(`行 ${row.id} 缺描述`);
    if (String(row.cost).length === 0) errors.push(`行 ${row.id} 缺费用`);
  }
  return errors;
}

function csvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function toCsv(rows: readonly CardRow[]): string {
  const header = CARD_TABLE_COLUMNS.join(',');
  return [header, ...rows.map((r) => CARD_TABLE_COLUMNS.map((column) => csvCell(r[column])).join(','))].join('\n') + '\n';
}

export function toMarkdown(rows: readonly CardRow[]): string {
  return [
    '# AU · 30 张卡只读数据表（B1 / D16）',
    '',
    '> 来源：本仓合并后的 `CARDS`（初始 10 + 池卡 20），由 `npm run export:cards` 自动导出，禁止手改。',
    '> `keywords` 用 `/` 分隔，`—` 表示无；`upgrade` 为升级后文案，`—` 表示设计上不可升级（E-13 `upgrade: null`）。',
    '',
    '| # | id | 卡名 | 费用 | 类型 | 稀有度 | 描述 | keywords | upgrade |',
    '|---:|---|---|---:|---|---|---|---|---|',
    ...rows.map((r, i) => `| ${i + 1} | \`${r.id}\` | ${r.name} | ${r.cost} | ${r.type} | ${r.rarity} | ${r.desc} | ${r.keywords} | ${r.upgrade} |`),
    '',
    `共 ${rows.length} 张；dataVersion=${DATA_VERSION}；textHash=${CARD_TEXT_SOURCE_HASH}。`,
  ].join('\n') + '\n';
}

function readArg(argv: readonly string[], name: string, fallback: string): string {
  const prefix = `--${name}=`;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith(prefix)) return argv[i].slice(prefix.length);
    if (argv[i] === `--${name}` && argv[i + 1] !== undefined) return argv[i + 1];
  }
  return fallback;
}

function main(): void {
  const out = readArg(process.argv.slice(2), 'out', '');
  if (!out) {
    console.error('用法：npm run export:cards -- --out <目录>');
    process.exitCode = 2;
    return;
  }
  const rows = cardRows();
  const errors = validateCardTableRows(rows);
  if (errors.length > 0) {
    for (const error of errors) console.error(`导出自检失败: ${error}`);
    process.exitCode = 1;
    return;
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'AU-卡数据表.md'), toMarkdown(rows));
  writeFileSync(join(out, 'AU-卡数据表.csv'), toCsv(rows));
  console.log(`cards=${rows.length} out=${out} upgrade=—:${rows.filter((r) => r.upgrade === '—').length}`);
}

if (require.main === module) main();

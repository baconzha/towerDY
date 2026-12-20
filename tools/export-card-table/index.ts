// 卡数据只读表导出（AU E18）：从合并后的 CARDS 生成 Markdown + CSV
// 用法：npm run export:cards -- --out <目录>
// 列：id / 卡名 / 费用 / 类型 / 稀有度 / 描述 / keywords / upgrade（升级文案，— = 不可升）

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CARDS, type CardDef } from '../../assets/scripts/data/cards';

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
    desc: card.desc,
    keywords: card.keywords.length > 0 ? card.keywords.join('/') : '—',
    upgrade: upgradeText(card),
  }));
}

function csvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function toCsv(rows: readonly CardRow[]): string {
  const header = 'id,name,cost,desc,rarity,type,keywords,upgrade';
  return [header, ...rows.map((r) => [r.id, r.name, r.cost, r.desc, r.rarity, r.type, r.keywords, r.upgrade].map(csvCell).join(','))].join('\n') + '\n';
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
    `共 ${rows.length} 张。`,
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
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'AU-卡数据表.md'), toMarkdown(rows));
  writeFileSync(join(out, 'AU-卡数据表.csv'), toCsv(rows));
  console.log(`cards=${rows.length} out=${out} upgrade=—:${rows.filter((r) => r.upgrade === '—').length}`);
}

if (require.main === module) main();

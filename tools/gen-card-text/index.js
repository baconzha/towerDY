#!/usr/bin/env node
// 卡牌文案 codegen：data/card-text.csv → assets/scripts/data/cards.text.ts
// 用法：node tools/gen-card-text/index.js [--check]
// --check：只校验生成物与源一致，不一致退出码 1（lint 单入口会调用）

const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..', '..');
const CSV_PATH = join(ROOT, 'data', 'card-text.csv');
const OUT_PATH = join(ROOT, 'assets', 'scripts', 'data', 'cards.text.ts');

// 最小 CSV 解析：支持双引号包裹、"" 转义、逗号与换行
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((line) => line.some((value) => value.length > 0));
}

function loadSource() {
  if (!existsSync(CSV_PATH)) throw new Error(`缺少文案源: ${CSV_PATH}`);
  const raw = readFileSync(CSV_PATH, 'utf8');
  const lines = parseCsv(raw);
  const [header, ...body] = lines;
  // 源格式（GD-03c）：id,desc,upgrade_desc；upgrade_desc 为空 = 设计上不可升
  if (!header || header.join(',') !== 'id,desc,upgrade_desc') {
    throw new Error('card-text.csv 表头必须是 id,desc,upgrade_desc（GD-03c 格式）');
  }
  const map = new Map();
  for (const [id, desc, upgradeDesc] of body) {
    if (!id || !desc) throw new Error(`文案行不完整: ${JSON.stringify([id, desc, upgradeDesc])}`);
    if (map.has(`${id}:desc`)) throw new Error(`重复卡牌文案: ${id}`);
    map.set(`${id}:desc`, desc);
    if (upgradeDesc) map.set(`${id}:upgrade.desc`, upgradeDesc);
  }
  return { raw, map };
}

function render(raw, map) {
  const hash = createHash('sha256').update(raw).digest('hex').slice(0, 16);
  const ids = [...new Set([...map.keys()].map((key) => key.split(':')[0]))];
  const entries = ids.map((id) => {
    const desc = map.get(`${id}:desc`);
    if (desc === undefined) throw new Error(`缺少 desc: ${id}`);
    const upgradeDesc = map.get(`${id}:upgrade.desc`);
    const upgradePart = upgradeDesc === undefined ? '' : `, upgradeDesc: ${JSON.stringify(upgradeDesc)}`;
    return `  ${id}: { desc: ${JSON.stringify(desc)}${upgradePart} },`;
  });
  return [
    '// @generated 勿手改 —— 源：data/card-text.csv，生成器：tools/gen-card-text/index.js',
    `// 本轮 ${map.size} 键（30 条基础 desc + 29 条 upgrade.desc）；源 hash ${hash}`,
    '',
    'export interface CardText {',
    '  desc: string;',
    '  upgradeDesc?: string;',
    '}',
    '',
    `export const CARD_TEXT_SOURCE_HASH = '${hash}';`,
    '',
    'export const CARD_TEXT: Readonly<Record<string, CardText>> = {',
    ...entries,
    '};',
    '',
  ].join('\n');
}

function main() {
  const checkOnly = process.argv.indexOf('--check') >= 0;
  const { raw, map } = loadSource();
  const output = render(raw, map);
  if (checkOnly) {
    const current = existsSync(OUT_PATH) ? readFileSync(OUT_PATH, 'utf8') : '';
    if (current !== output) {
      console.error('cards.text.ts 与 data/card-text.csv 不一致，请运行 npm run build:data');
      process.exitCode = 1;
      return;
    }
    console.log(`cards.text.ts 一致（${map.size} 键）`);
    return;
  }
  writeFileSync(OUT_PATH, output);
  console.log(`cards.text.ts 已生成（${map.size} 键）`);
}

if (require.main === module) main();

module.exports = { parseCsv, loadSource, render };

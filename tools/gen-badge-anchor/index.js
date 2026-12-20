#!/usr/bin/env node
// AU 角标锚点 codegen：data/badge-anchor.json → assets/scripts/ui/cardBadgeAnchor.ts
// 用法：node tools/gen-badge-anchor/index.js [--check]
// 约定（AU badge_anchor.json）：角标是独立 sprite 层，不烧进整卡；CD 在卡 prefab 上层按锚点挂载

const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..', '..');
const SRC = join(ROOT, 'data', 'badge-anchor.json');
const OUT = join(ROOT, 'assets', 'scripts', 'ui', 'cardBadgeAnchor.ts');

function load() {
  if (!existsSync(SRC)) throw new Error(`缺少角标锚点: ${SRC}`);
  const data = JSON.parse(readFileSync(SRC, 'utf8'));
  const anchor = data.anchor || {};
  for (const key of ['x', 'y', 'w', 'h']) {
    if (typeof anchor[key] !== 'number') throw new Error(`badge-anchor.anchor.${key} 必须是数字`);
  }
  if (!Array.isArray(data.upgradable) || !Array.isArray(data.notUpgradable)) {
    throw new Error('badge-anchor 需要 upgradable / notUpgradable 两个数组');
  }
  return data;
}

function render(data) {
  const anchor = data.anchor;
  const cardSize = data.cardSize || { w: 0, h: 0 };
  const sprites = data.sprites || {};
  return [
    '// @generated 勿手改 —— 源：data/badge-anchor.json（AU），生成器：tools/gen-badge-anchor/index.js',
    '// 角标是独立 sprite 层，不烧进整卡；prefab 在卡面上层按此锚点挂载',
    '',
    'export const BADGE_LAYER = \'badge\';',
    '',
    `export const BADGE_ANCHOR = { x: ${anchor.x}, y: ${anchor.y}, w: ${anchor.w}, h: ${anchor.h}, origin: ${JSON.stringify(anchor.origin || 'top-left')} } as const;`,
    `export const BADGE_CARD_SIZE = { w: ${cardSize.w}, h: ${cardSize.h} } as const;`,
    `export const BADGE_SPRITES = { upgradable: ${JSON.stringify(sprites.upgradable || '')}, upgraded: ${JSON.stringify(sprites.upgraded || '')} } as const;`,
    `export const BADGE_UPGRADABLE_IDS: readonly string[] = ${JSON.stringify(data.upgradable)};`,
    `export const BADGE_NOT_UPGRADABLE_IDS: readonly string[] = ${JSON.stringify(data.notUpgradable)};`,
    '',
  ].join('\n');
}

function main() {
  const data = load();
  const output = render(data);
  if (process.argv.indexOf('--check') >= 0) {
    const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
    if (current !== output) {
      console.error('cardBadgeAnchor.ts 与 data/badge-anchor.json 不一致，请运行 npm run build:data');
      process.exitCode = 1;
      return;
    }
    console.log('cardBadgeAnchor.ts 一致');
    return;
  }
  writeFileSync(OUT, output);
  console.log(`cardBadgeAnchor.ts 已生成（可升 ${data.upgradable.length} / 不可升 ${data.notUpgradable.length}）`);
}

if (require.main === module) main();

// E-19：npm run sim 入口。默认先 codegen + tsc；--no-build 跳过写文件，
// 直接跑已编译的 .node-build（供只读快照环境使用，避免 cards.text.ts EACCES）
'use strict';

const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

const argv = process.argv.slice(2);
const noBuild = argv.indexOf('--no-build') >= 0;
const args = argv.filter((arg) => arg !== '--no-build');

function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!noBuild) {
  run('npm', ['run', 'build:data']);
  run('npm', ['run', 'build:node']);
}

const entry = path.join(__dirname, '..', '..', '.node-build', 'tools', 'run-sim', 'index.js');
if (!existsSync(entry)) {
  console.error('缺少 .node-build/tools/run-sim/index.js：请在可写目录先执行 npm run sim（不带 --no-build）或 npm run build:node');
  process.exit(2);
}
run(process.execPath, [entry, ...args]);

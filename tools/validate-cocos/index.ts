// prefab / .scene 结构校验（CD-07 前置，不依赖 Cocos 引擎）
// 校验项：JSON 可解析、uuid 引用可解析、.meta 配套、节点树引用与环、组件必需字段、资源清单与 @2x 命名
// 用法：npm run validate:cocos -- --root <工程根> [--manifest data/asset-manifest.json] [--json]

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export type CocosIssueLevel = 'error' | 'warning' | 'not-ready';

export interface CocosIssue {
  level: CocosIssueLevel;
  file: string;
  message: string;
}

export interface ValidateOptions {
  // 资源清单（JSON 数组，路径相对 assets/resources）；给出时逐个校验存在性与 @2x
  manifest?: string;
  // 两档模式：默认 pre-import（缺 .meta 记 NOT_READY）；post-import 缺 .meta 即 error
  postImport?: boolean;
}

// 组件必需字段：缺键（undefined）即报错；值为 null 允许（空引用是合法占位）
const REQUIRED_COMPONENT_FIELDS: Record<string, string[]> = {
  'cc.UITransform': ['_contentSize'],
  'cc.Sprite': ['_spriteFrame'],
  'cc.Label': ['_string'],
  'cc.Button': ['_target'],
  'cc.Widget': ['_alignFlags'],
  'cc.Animation': ['_clips'],
  'cc.Canvas': ['_cameraComponent'],
};

const IMAGE_EXT = ['.png', '.jpg', '.jpeg'];

function walk(root: string, dir: string, out: string[]): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (name === 'library' || name === 'temp' || name === 'node_modules' || name === '.git') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(root, full, out);
    else out.push(relative(root, full).split(sep).join('/'));
  }
}

function readJson(file: string, issues: CocosIssue[], label: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    issues.push({ level: 'error', file: label, message: `JSON 解析失败: ${(error as Error).message}` });
    return undefined;
  }
}

function collectUuidRefs(value: unknown, out: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectUuidRefs(item, out);
    return;
  }
  if (value === null || typeof value !== 'object') return;
  const record = value as Record<string, unknown>;
  if (typeof record.__uuid__ === 'string') out.push(record.__uuid__);
  for (const key of Object.keys(record)) collectUuidRefs(record[key], out);
}

function collectComponents(value: unknown, out: Array<Record<string, unknown>>): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      if (item !== null && typeof item === 'object') out.push(item as Record<string, unknown>);
    }
  }
}

// 节点树：_children 里是 {__id__} 引用；校验越界、目标类型与环
function checkNodeTree(
  objects: Array<Record<string, unknown>>,
  file: string,
  issues: CocosIssue[],
): void {
  const indexOfNode = new Map<Record<string, unknown>, number>();
  objects.forEach((obj, index) => indexOfNode.set(obj, index));
  const visiting = new Set<number>();
  const visited = new Set<number>();

  function visit(index: number, stack: number[]): void {
    if (visited.has(index)) return;
    if (visiting.has(index)) {
      issues.push({ level: 'error', file, message: `节点树存在环: ${[...stack, index].join(' -> ')}` });
      return;
    }
    visiting.add(index);
    const node = objects[index];
    const children = node?._children;
    if (Array.isArray(children)) {
      for (const child of children) {
        const id = child !== null && typeof child === 'object' ? (child as Record<string, unknown>).__id__ : undefined;
        if (typeof id !== 'number' || !Number.isInteger(id) || id < 0 || id >= objects.length) {
          issues.push({ level: 'error', file, message: `节点 _children 引用了越界 __id__: ${String(id)}` });
          continue;
        }
        const target = objects[id];
        if (target.__type__ !== 'cc.Node' && target.__type__ !== 'cc.Scene') {
          issues.push({ level: 'error', file, message: `_children 指向的不是 cc.Node: #${id} (${String(target.__type__)})` });
        }
        visit(id, [...stack, index]);
      }
    }
    visiting.delete(index);
    visited.add(index);
  }

  objects.forEach((obj, index) => {
    // cc.Scene 也是节点容器，其 _children 同样要校验
    if (obj.__type__ === 'cc.Node' || obj.__type__ === 'cc.Scene') visit(index, []);
  });
}

function checkComponents(objects: Array<Record<string, unknown>>, file: string, issues: CocosIssue[]): void {
  for (const obj of objects) {
    const type = obj.__type__;
    if (typeof type !== 'string' || type === 'cc.Node') continue;
    const required = REQUIRED_COMPONENT_FIELDS[type];
    if (required) {
      for (const field of required) {
        if (obj[field] === undefined) {
          issues.push({ level: 'error', file, message: `组件 ${type} 缺必需字段 ${field}` });
        }
      }
      continue;
    }
    // 自定义脚本组件（GameRoot 等）：序列化后必须有 node 与 _enabled
    if (type.indexOf('cc.') !== 0) {
      for (const field of ['node', '_enabled']) {
        if (obj[field] === undefined) {
          issues.push({ level: 'error', file, message: `脚本组件 ${type} 缺必需字段 ${field}` });
        }
      }
    }
  }
}

function checkImages(files: string[], issues: CocosIssue[], manifest?: string): void {
  const images = files.filter((file) => file.startsWith('assets/resources/') && IMAGE_EXT.indexOf(file.slice(file.lastIndexOf('.'))) >= 0);
  const names = new Set(images);
  for (const file of images) {
    const base = file.replace(/@2x(\.[a-z]+)$/i, '$1');
    const has2x = /\@2x\.[a-z]+$/i.test(file);
    if (!has2x && !names.has(base.replace(/(\.[a-z]+)$/i, '@2x$1'))) {
      issues.push({ level: 'warning', file, message: '缺 @2x 同名资源' });
    }
    if (has2x && !names.has(base)) {
      issues.push({ level: 'error', file, message: '@2x 资源缺基础命名文件' });
    }
  }
  if (!manifest) return;
  if (!existsSync(manifest)) {
    issues.push({ level: 'error', file: manifest, message: '资源清单不存在' });
    return;
  }
  const data = readJson(manifest, issues, manifest);
  const list = Array.isArray(data) ? data : (data as { required?: unknown })?.required;
  if (!Array.isArray(list)) {
    issues.push({ level: 'error', file: manifest, message: '资源清单必须是数组或 { required: [] }' });
    return;
  }
  for (const entry of list) {
    if (typeof entry !== 'string') {
      issues.push({ level: 'error', file: manifest, message: `清单条目不是字符串: ${JSON.stringify(entry)}` });
      continue;
    }
    const target = `assets/resources/${entry}`;
    if (!names.has(target)) {
      issues.push({ level: 'error', file: manifest, message: `清单资源缺失: ${entry}` });
      continue;
    }
    const ext = entry.slice(entry.lastIndexOf('.'));
    if (IMAGE_EXT.indexOf(ext) >= 0 && !/\@2x\.[a-z]+$/i.test(entry)) {
      const twoX = `assets/resources/${entry.replace(/(\.[a-z]+)$/i, '@2x$1')}`;
      if (!names.has(twoX)) issues.push({ level: 'error', file: manifest, message: `清单资源缺 @2x: ${entry}` });
    }
  }
}

export function validateCocosProject(root: string, options: ValidateOptions = {}): CocosIssue[] {
  const issues: CocosIssue[] = [];
  if (!existsSync(join(root, 'assets'))) {
    return [{ level: 'error', file: root, message: '不是 Cocos 工程：缺少 assets/' }];
  }
  const files: string[] = [];
  walk(root, join(root, 'assets'), files);

  // .gitkeep 是仓库占位，两档模式都不要求 meta、也不参与校验
  const assetFiles = files.filter((file) => !file.endsWith('.meta') && !file.endsWith('.gitkeep'));
  const metaFiles = files.filter((file) => file.endsWith('.meta'));
  const uuidToPath = new Map<string, string>();

  for (const meta of metaFiles) {
    const data = readJson(join(root, meta), issues, meta) as { uuid?: unknown } | undefined;
    if (!data || typeof data.uuid !== 'string' || data.uuid.length === 0) {
      issues.push({ level: 'error', file: meta, message: '.meta 缺 uuid' });
      continue;
    }
    if (uuidToPath.has(data.uuid)) {
      issues.push({ level: 'error', file: meta, message: `uuid 重复: ${data.uuid}（另见 ${uuidToPath.get(data.uuid)}）` });
    }
    uuidToPath.set(data.uuid, meta.slice(0, -'.meta'.length));
    if (assetFiles.indexOf(meta.slice(0, -'.meta'.length)) < 0) {
      issues.push({ level: 'error', file: meta, message: '孤立 .meta：对应资源文件不存在' });
    }
  }

  for (const asset of assetFiles) {
    if (metaFiles.indexOf(`${asset}.meta`) < 0) {
      // pre-import：Creator 首次导入前本来就没有 meta，记 NOT_READY 不判失败
      issues.push({
        level: options.postImport ? 'error' : 'not-ready',
        file: asset,
        message: options.postImport ? '资源缺 .meta（post-import 必须全绿）' : '资源缺 .meta（等待 Creator 首次导入）',
      });
    }
  }

  for (const file of files.filter((item) => item.endsWith('.scene') || item.endsWith('.prefab'))) {
    const data = readJson(join(root, file), issues, file);
    if (data === undefined) continue;
    const refs: string[] = [];
    collectUuidRefs(data, refs);
    for (const uuid of refs) {
      if (!uuidToPath.has(uuid)) {
        // pre-import 尚无 meta，uuid 天然解析不了，归入 NOT_READY；post-import 才是结构错误
        issues.push({
          level: options.postImport ? 'error' : 'not-ready',
          file,
          message: options.postImport ? `uuid 引用无法解析: ${uuid}` : `uuid 待 Creator 导入后解析: ${uuid}`,
        });
      }
    }
    const objects: Array<Record<string, unknown>> = [];
    collectComponents(data, objects);
    checkNodeTree(objects, file, issues);
    checkComponents(objects, file, issues);
  }

  checkImages(files, issues, options.manifest);
  return issues;
}

function main(): void {
  const argv = process.argv.slice(2);
  function readArg(name: string, fallback = ''): string {
    const index = argv.indexOf(`--${name}`);
    return index >= 0 && argv[index + 1] !== undefined ? argv[index + 1] : fallback;
  }
  const root = readArg('root', '.');
  const postImport = argv.indexOf('--post-import') >= 0;
  const issues = validateCocosProject(root, { manifest: readArg('manifest') || undefined, postImport });
  const errors = issues.filter((issue) => issue.level === 'error');
  const warnings = issues.filter((issue) => issue.level === 'warning');
  const notReady = issues.filter((issue) => issue.level === 'not-ready');
  if (argv.indexOf('--json') >= 0) {
    console.log(JSON.stringify({ mode: postImport ? 'post-import' : 'pre-import', errors, warnings, notReady, ok: errors.length === 0 }, null, 2));
  } else {
    for (const issue of issues) console.log(`${issue.level.toUpperCase()} ${issue.file}: ${issue.message}`);
    console.log(
      `validate:cocos ${errors.length === 0 ? 'OK' : 'FAIL'}（mode=${postImport ? 'post-import' : 'pre-import'} error=${errors.length} warning=${warnings.length} notReady=${notReady.length}）`,
    );
  }
  if (errors.length > 0) process.exitCode = 1;
}

if (require.main === module) main();

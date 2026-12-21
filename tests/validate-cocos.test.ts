// CD-07 前置：prefab/.scene 结构校验器单测（不依赖 Cocos 引擎）

import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { validateCocosProject, type CocosIssue } from '../tools/validate-cocos/index';

const SPRITE_UUID = 'uuid-sprite-strike';

function project(files: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), 'cocos-check-'));
  for (const name of Object.keys(files)) {
    const full = join(root, name);
    mkdirSync(dirname(full), { recursive: true });
    const value = files[name];
    writeFileSync(full, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  }
  return root;
}

function meta(uuid: string): Record<string, unknown> {
  return { ver: '1.1.0', importer: 'test', imported: true, uuid, files: [] };
}

function scene(extra: Array<Record<string, unknown>> = []): unknown[] {
  return [
    { __type__: 'cc.SceneAsset', scene: { __id__: 1 } },
    { __type__: 'cc.Scene', _children: [{ __id__: 2 }] },
    { __type__: 'cc.Node', _name: 'Canvas', _children: [] },
    {
      __type__: 'cc.UITransform',
      node: { __id__: 2 },
      _contentSize: { width: 720, height: 1280 },
    },
    { __type__: 'GameRoot', node: { __id__: 2 }, _enabled: true },
    { __type__: 'cc.Sprite', node: { __id__: 2 }, _spriteFrame: { __uuid__: SPRITE_UUID } },
    ...extra,
  ];
}

function baseFiles(): Record<string, unknown> {
  return {
    'assets/scenes/Battle.scene': scene(),
    'assets/scenes/Battle.scene.meta': meta('uuid-scene'),
    'assets/resources/cards/strike.png': 'png',
    'assets/resources/cards/strike.png.meta': meta(SPRITE_UUID),
    'assets/resources/cards/strike@2x.png': 'png',
    'assets/resources/cards/strike@2x.png.meta': meta('uuid-sprite-strike-2x'),
  };
}

function errors(issues: CocosIssue[]): CocosIssue[] {
  return issues.filter((issue) => issue.level === 'error');
}

test('合法 mini 工程：0 error', () => {
  const files = baseFiles();
  // .gitkeep 两档模式都跳过
  files['assets/.gitkeep'] = '';
  files['assets/scenes/.gitkeep'] = '';
  const root = project(files);
  assert.deepEqual(errors(validateCocosProject(root)), []);
  assert.deepEqual(errors(validateCocosProject(root, { postImport: true })), []);
  // pre-import：没有 meta 的工程只报 NOT_READY，不判 FAIL
  const bare = baseFiles();
  for (const name of Object.keys(bare)) if (name.endsWith('.meta')) delete bare[name];
  const preIssues = validateCocosProject(project(bare));
  assert.deepEqual(errors(preIssues), []);
  assert.ok(preIssues.some((issue) => issue.level === 'not-ready'));
  assert.ok(errors(validateCocosProject(project(bare), { postImport: true })).some((issue) => issue.message.includes('资源缺 .meta')));
});

test('uuid 引用无法解析时报错', () => {
  const files = baseFiles();
  files['assets/scenes/Battle.scene'] = scene([{ __type__: 'cc.Sprite', _spriteFrame: { __uuid__: 'uuid-missing' } }]);
  const root = project(files);
  // pre-import 归 NOT_READY；post-import 才是 FAIL
  assert.ok(validateCocosProject(root).some((issue) => issue.level === 'not-ready' && issue.message.includes('uuid 待 Creator')));
  const issues = errors(validateCocosProject(root, { postImport: true }));
  assert.ok(issues.some((issue) => issue.message.includes('uuid 引用无法解析')));
});

test('节点 _children 越界时报错', () => {
  const files = baseFiles();
  const data = scene() as Array<Record<string, unknown>>;
  (data[1] as { _children: Array<{ __id__: number }> })._children = [{ __id__: 99 }];
  files['assets/scenes/Battle.scene'] = data;
  const issues = errors(validateCocosProject(project(files)));
  assert.ok(issues.some((issue) => issue.message.includes('越界')));
});

test('组件缺必需字段时报错（cc.Label 缺 _string）', () => {
  const files = baseFiles();
  files['assets/scenes/Battle.scene'] = scene([{ __type__: 'cc.Label', node: { __id__: 2 } }]);
  const issues = errors(validateCocosProject(project(files)));
  assert.ok(issues.some((issue) => issue.message.includes('缺必需字段 _string')));
});

test('孤立 @2x 与缺 .meta 时报错', () => {
  const files = baseFiles();
  files['assets/resources/cards/orphan@2x.png'] = 'png';
  files['assets/resources/cards/orphan@2x.png.meta'] = meta('uuid-orphan-2x');
  delete files['assets/resources/cards/strike@2x.png.meta'];
  const root = project(files);
  // pre-import：结构错误照样 FAIL，缺 meta 只是 NOT_READY
  const pre = validateCocosProject(root);
  assert.ok(errors(pre).some((issue) => issue.message.includes('@2x 资源缺基础命名文件')));
  assert.ok(pre.some((issue) => issue.level === 'not-ready' && issue.message.includes('资源缺 .meta')));
  // post-import：缺 meta 升级为 FAIL
  const post = errors(validateCocosProject(root, { postImport: true }));
  assert.ok(post.some((issue) => issue.message.includes('资源缺 .meta（post-import 必须全绿）')));
});

test('资源清单缺失条目时报错', () => {
  const files = baseFiles();
  files['data/asset-manifest.json'] = ['cards/strike.png', 'cards/ghost.png'];
  const root = project(files);
  const issues = errors(validateCocosProject(root, { manifest: join(root, 'data/asset-manifest.json') }));
  assert.ok(issues.some((issue) => issue.message.includes('清单资源缺失: cards/ghost.png')));
});

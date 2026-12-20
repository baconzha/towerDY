// AU badge_anchor.json / kw.json 对接：锚点生成物与角标独立层挂载

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import {
  BADGE_ANCHOR,
  BADGE_LAYER,
  BADGE_NOT_UPGRADABLE_IDS,
  BADGE_UPGRADABLE_IDS,
} from '../assets/scripts/ui/cardBadgeAnchor';
import { badgeMountFor, shouldShowUpgradeBadge } from '../assets/scripts/ui/cardBadge';
import { CARDS } from '../assets/scripts/data/cards';

test('badge_anchor.json 与卡表一致：29 可升 + tactics 不可升', () => {
  const upgradable = CARDS.filter((card) => card.upgrade && typeof card.upgrade === 'object').map((card) => card.id);
  assert.equal(upgradable.length, 29);
  assert.deepEqual([...BADGE_UPGRADABLE_IDS].sort(), upgradable.slice().sort());
  assert.deepEqual([...BADGE_NOT_UPGRADABLE_IDS], ['tactics']);
  for (const id of BADGE_UPGRADABLE_IDS) assert.equal(shouldShowUpgradeBadge(id), true, id);
  assert.equal(shouldShowUpgradeBadge('tactics'), false);
});

test('角标生成物与 AU 源一致，且挂独立层', () => {
  const check = spawnSync(process.execPath, ['tools/gen-badge-anchor/index.js', '--check'], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr || check.stdout);
  const mount = badgeMountFor('strike');
  assert.ok(mount);
  assert.equal(mount?.layer, BADGE_LAYER);
  assert.deepEqual({ ...BADGE_ANCHOR }, { x: 300, y: 8, w: 44, h: 44, origin: 'top-left' });
  assert.equal(mount?.sprite, 'frames/ui_card_badge_upgradable.png');
  assert.equal(badgeMountFor('strike', true)?.sprite, 'frames/ui_card_badge_upgraded.png');
  assert.equal(badgeMountFor('tactics'), null);
  assert.equal(badgeMountFor('not_a_card'), null);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { addStatus, absorbDamage, calcDamage, getStatus, tickPoison, tickTemporaryStatuses } from '../assets/scripts/battle/status';

test('护甲先吸收，溢出才扣血', () => {
  assert.deepEqual(absorbDamage(5, 70, 6), { block: 0, hp: 69, blocked: 5, hpLost: 1 });
  assert.deepEqual(absorbDamage(5, 70, 3), { block: 2, hp: 70, blocked: 3, hpLost: 0 });
  assert.deepEqual(absorbDamage(0, 10, 99), { block: 0, hp: 0, blocked: 0, hpLost: 10 });
});

test('易伤 ×1.5 每次乘算后取整（R-2）', () => {
  assert.equal(calcDamage({ base: 6, attacker: {}, defender: { vulnerable: 1 } }), 9);
  assert.equal(calcDamage({ base: 7, attacker: {}, defender: { vulnerable: 1 } }), 10);
});

test('虚弱 ×0.75 向下取整', () => {
  assert.equal(calcDamage({ base: 6, attacker: { weak: 1 }, defender: {} }), 4);
  assert.equal(calcDamage({ base: 12, attacker: { weak: 1 }, defender: {} }), 9);
});

test('力量在乘算之前加算', () => {
  assert.equal(calcDamage({ base: 6, attacker: { strength: 2 }, defender: {} }), 8);
  assert.equal(calcDamage({ base: 6, attacker: { strength: 2 }, defender: { vulnerable: 1 } }), 12);
  assert.equal(calcDamage({ base: 6, attacker: { strength: 2, weak: 1 }, defender: { vulnerable: 1 } }), 9);
});

test('力量为负时伤害不低于 0', () => {
  assert.equal(calcDamage({ base: 3, attacker: { strength: -5 }, defender: {} }), 0);
});

test('中毒按层数扣血且层数 -1，归零后清键', () => {
  const first = tickPoison({ poison: 3 });
  assert.equal(first.damage, 3);
  assert.equal(getStatus(first.statuses, 'poison'), 2);
  const last = tickPoison({ poison: 1 });
  assert.equal(last.damage, 1);
  assert.equal(getStatus(last.statuses, 'poison'), 0);
  assert.equal('poison' in last.statuses, false);
  assert.deepEqual(tickPoison({}), { statuses: {}, damage: 0 });
});

test('易伤/虚弱按回合数衰减', () => {
  const after = tickTemporaryStatuses({ vulnerable: 2, weak: 1, strength: 3 });
  assert.equal(getStatus(after, 'vulnerable'), 1);
  assert.equal(getStatus(after, 'weak'), 0);
  assert.equal(getStatus(after, 'strength'), 3);
});

test('状态叠加是纯函数，不改原对象', () => {
  const base = { strength: 1 };
  const next = addStatus(base, 'strength', 2);
  assert.equal(getStatus(base, 'strength'), 1);
  assert.equal(getStatus(next, 'strength'), 3);
});

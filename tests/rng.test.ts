import assert from 'node:assert/strict';
import test from 'node:test';
import { initialCursor, nextInt, nextUint32, peekSequence, RNG_STREAMS, shuffled } from '../assets/scripts/core/rng';

test('同 seed 同 stream 序列完全一致', () => {
  assert.deepEqual(peekSequence(2024, 'battle', 32), peekSequence(2024, 'battle', 32));
});

test('不同 stream 在同一 seed 下取到不同序列', () => {
  const battle = peekSequence(7, 'battle', 8);
  for (const stream of RNG_STREAMS) {
    if (stream === 'battle') continue;
    assert.notDeepEqual(battle, peekSequence(7, stream, 8), `stream=${stream} 与 battle 序列相同`);
  }
});

test('消费一条子流不影响另一条子流', () => {
  const mapCursor = initialCursor(99, 'map');
  const battleCursor = initialCursor(99, 'battle');
  const battleFirst = nextUint32(battleCursor);
  for (let i = 0; i < 50; i++) nextUint32(mapCursor);
  assert.equal(nextUint32(battleCursor), peekSequence(99, 'battle', 2)[1]);
  assert.notEqual(battleFirst, peekSequence(99, 'battle', 2)[1]);
});

test('nextInt 落在闭区间内且覆盖两端', () => {
  const cursor = initialCursor(3, 'reward');
  const seen = new Set<number>();
  for (let i = 0; i < 500; i++) {
    const value = nextInt(cursor, 1, 3);
    assert.ok(value >= 1 && value <= 3);
    seen.add(value);
  }
  assert.deepEqual(Array.from(seen).sort(), [1, 2, 3]);
});

test('shuffle 同 seed 可复现且不改入参', () => {
  const source = [1, 2, 3, 4, 5, 6];
  const a = shuffled(source, initialCursor(11, 'battle'));
  const b = shuffled(source, initialCursor(11, 'battle'));
  assert.deepEqual(a, b);
  assert.deepEqual(source, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(a.slice().sort(), source);
});

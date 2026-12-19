// 确定性随机：全项目唯一随机入口，禁止 Math.random()
// 规则（§3.2-6）：所有随机走 rng(seed, stream)，stream 五条子流互不共用序列

export type RngStream = 'battle' | 'reward' | 'map' | 'shop' | 'event';

export const RNG_STREAMS: readonly RngStream[] = ['battle', 'reward', 'map', 'shop', 'event'];

// 游标是纯数据，可随 BattleState / 存档一起复制与回放
export interface RngCursor {
  state: number;
}

// FNV-1a 32：把 stream 名散列成常数，使五条子流在同一个 seed 下取到完全不同的序列
function hashStream(stream: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < stream.length; i++) {
    h ^= stream.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// splitmix32：把 seed 与 stream 常数充分打散，避免相邻 seed 序列相似
export function mixSeed(value: number): number {
  let x = (value + 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97) >>> 0;
  return (x ^ (x >>> 15)) >>> 0;
}

// 开局游标：seed + stream 决定起点，与调用顺序无关
export function initialCursor(seed: number, stream: RngStream): RngCursor {
  return { state: mixSeed(((seed >>> 0) ^ hashStream(stream)) >>> 0) };
}

// mulberry32 单步；游标原地前进，返回值 ∈ [0, 2^32)
export function nextUint32(cursor: RngCursor): number {
  const s = (cursor.state = (cursor.state + 0x6d2b79f5) >>> 0);
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

export function nextFloat(cursor: RngCursor): number {
  return nextUint32(cursor) / 4294967296;
}

// 闭区间整数
export function nextInt(cursor: RngCursor, min: number, maxInclusive: number): number {
  return min + Math.floor(nextFloat(cursor) * (maxInclusive - min + 1));
}

export function pickIndex(cursor: RngCursor, length: number): number {
  if (length <= 0) return -1;
  return Math.floor(nextFloat(cursor) * length);
}

// Fisher-Yates；返回新数组，不改入参
export function shuffled<T>(items: readonly T[], cursor: RngCursor): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = pickIndex(cursor, i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

// 便于调试与断言：取前 n 个值，不影响真实游标
export function peekSequence(seed: number, stream: RngStream, n: number): number[] {
  const cursor = initialCursor(seed, stream);
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(nextUint32(cursor));
  return out;
}

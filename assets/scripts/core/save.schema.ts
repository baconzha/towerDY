// 存档 schema（CD-04 只定义不实现；D15 冻结）
// 硬要求：version / seed / replay 三样齐全，否则坏档无法复现
// M-26：replay = { seed, streams, cursors, actions[] }（不再与 streams 双写冲突）
// M-06：跨战斗标记统一命名 run.flags，不进永久存档

export const SAVE_KEY = 'tower_save_v1';
export const SAVE_VERSION = 1;

export const RNG_STREAM_KEYS = ['battle', 'reward', 'map', 'shop', 'event'] as const;

export type StreamSeeds = Record<(typeof RNG_STREAM_KEYS)[number], number>;
export type StreamCursors = Record<(typeof RNG_STREAM_KEYS)[number], number>;

// 出牌序列一步：回放 = seed + streams + cursors + actions
export interface ReplayAction {
  turn: number;
  kind: 'playCard' | 'endTurn';
  cardId?: string;
  targetId?: string;
  upgraded?: boolean;
}

export interface ReplayData {
  seed: number;
  streams: StreamSeeds;
  cursors: StreamCursors;
  actions: ReplayAction[];
}

export interface RunSave {
  seed: number;
  characterId: string;
  nodeIndex: number;
  hp: number;
  maxHp: number;
  gold: number;
  deck: string[];
  relics: string[];
  // 跨战斗标记（onBattleWin 写入），本局有效；meta 永久解锁另存 unlocks
  flags: Record<string, number>;
  replay: ReplayData;
}

export interface SettingsSave {
  music: boolean;
  sfx: boolean;
  vibration: boolean;
}

export interface UnlockSave {
  cards: string[];
  relics: string[];
  characters: string[];
}

export interface SaveV1 {
  version: 1;
  seed: number;
  replay: ReplayData;
  run: RunSave | null;
  settings: SettingsSave;
  unlocks: UnlockSave;
  updatedAt: number;
}

export type SaveData = SaveV1;

export interface MigrationStep {
  from: number;
  to: number;
  migrate(data: Record<string, unknown>): Record<string, unknown>;
}

// 迁移骨架：1 是首版，暂无历史档；新增版本时在此追加，不允许原地改旧 step
export const MIGRATIONS: readonly MigrationStep[] = [];

function isReplayData(value: unknown): value is ReplayData {
  if (typeof value !== 'object' || value === null) return false;
  const replay = value as Record<string, unknown>;
  if (typeof replay.seed !== 'number' || !Array.isArray(replay.actions)) return false;
  const streams = replay.streams as Record<string, unknown> | undefined;
  const cursors = replay.cursors as Record<string, unknown> | undefined;
  if (!streams || !cursors) return false;
  return RNG_STREAM_KEYS.every((key) => typeof streams[key] === 'number' && typeof cursors[key] === 'number');
}

export function isSaveV1(data: unknown): data is SaveV1 {
  if (typeof data !== 'object' || data === null) return false;
  const value = data as Record<string, unknown>;
  return value.version === SAVE_VERSION && typeof value.seed === 'number' && isReplayData(value.replay);
}

// SAV-03：坏档校验返回可读原因，供 save.ts 兜底（不静默吞错）
export interface SaveCheck {
  ok: boolean;
  reason?: string;
}

export function validateSave(data: unknown): SaveCheck {
  if (typeof data !== 'object' || data === null) return { ok: false, reason: '存档不是对象' };
  const value = data as Record<string, unknown>;
  if (typeof value.version !== 'number') return { ok: false, reason: 'version 缺失或不是数字' };
  if (value.version !== SAVE_VERSION) return { ok: false, reason: `version 不支持: ${value.version}` };
  if (typeof value.seed !== 'number') return { ok: false, reason: 'seed 缺失或不是数字' };
  if (!isReplayData(value.replay)) return { ok: false, reason: 'replay 结构非法（需 seed/streams/cursors/actions）' };
  if (value.run !== null && value.run !== undefined) {
    const run = value.run as Record<string, unknown>;
    if (!Array.isArray(run.deck) || run.deck.some((id) => typeof id !== 'string')) {
      return { ok: false, reason: 'run.deck 必须是字符串数组' };
    }
    for (const key of ['hp', 'maxHp', 'gold', 'nodeIndex']) {
      if (typeof run[key] !== 'number') return { ok: false, reason: `run.${key} 必须是数字` };
    }
  }
  return { ok: true };
}

export function needsMigration(version: number): boolean {
  return version < SAVE_VERSION;
}

// D15 冻结前不实现迁移逻辑：坏档或不认识的版本必须显式失败，不允许静默兜底
export function migrateToLatest(data: unknown): SaveData {
  if (isSaveV1(data)) return data;
  throw new Error(`存档迁移未实现（D15 冻结后由 CD-14 补齐）: ${JSON.stringify(data).slice(0, 64)}`);
}

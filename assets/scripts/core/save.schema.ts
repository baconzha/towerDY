// 存档 schema（CD-04 只定义不实现；字段与迁移规则 D15 冻结）
// 硬要求：必须有 version / seed / replay 三样，否则无法复现坏档

export const SAVE_KEY = 'tower_save_v1';
export const SAVE_VERSION = 1;

// 出牌序列一步：回放 = seed + replay，二者必须能完整重演一局
export interface ReplayStep {
  turn: number;
  kind: 'playCard' | 'endTurn';
  cardId?: string;
  targetId?: string;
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
  replay: ReplayStep[];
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
  replay: ReplayStep[];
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

export function isSaveV1(data: unknown): data is SaveV1 {
  if (typeof data !== 'object' || data === null) return false;
  const value = data as Record<string, unknown>;
  return value.version === SAVE_VERSION && typeof value.seed === 'number' && Array.isArray(value.replay);
}

export function needsMigration(version: number): boolean {
  return version < SAVE_VERSION;
}

// D15 冻结前不实现迁移逻辑：坏档或不认识的版本必须显式失败，不允许静默兜底
export function migrateToLatest(data: unknown): SaveData {
  if (isSaveV1(data)) return data;
  throw new Error(`存档迁移未实现（D15 冻结后由 CD-14 补齐）: ${JSON.stringify(data).slice(0, 64)}`);
}

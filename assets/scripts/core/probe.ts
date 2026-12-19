// __TW 只读探针（CD-01）：只暴露快照，不暴露改状态的方法
// 验收：__TW.tick 递增；切后台暂停；全局对象被冻结

import type { BattleState } from '../battle/types';

export const PROBE_VERSION = 'b1.1.0';
// HUD 契约字段冻结（审核 D12 前冻结快照字段）：改动需走变更单
export const SNAPSHOT_FIELDS: readonly string[] = ['version', 'dataVersion', 'tick', 'scene', 'paused', 'battle'];
export const BATTLE_SNAPSHOT_FIELDS: readonly string[] = [
  'seed',
  'phase',
  'turn',
  'player',
  'enemies',
  'hand',
  'drawCount',
  'discardCount',
  'exhaustCount',
  'cardsPlayed',
  'autoAttacks',
];

export interface BattleSnapshot {
  seed: number;
  phase: string;
  turn: number;
  player: { hp: number; maxHp: number; block: number; energy: number; statuses: Record<string, number> };
  enemies: Array<{
    id: string;
    hp: number;
    maxHp: number;
    block: number;
    intent: { type: string; text: string; value: number };
  }>;
  hand: Array<{ id: string; cost: number }>;
  drawCount: number;
  discardCount: number;
  exhaustCount: number;
  cardsPlayed: number;
  autoAttacks: number;
}

export interface TwSnapshot {
  version: string;
  dataVersion: string;
  tick: number;
  scene: string;
  paused: boolean;
  battle: BattleSnapshot | null;
}

export interface TwProbe {
  readonly version: string;
  readonly dataVersion: string;
  readonly tick: number;
  readonly scene: string;
  snapshot(): TwSnapshot;
}

let tick = 0;
let sceneName = 'Boot';
let paused = false;
let readBattle: () => BattleSnapshot | null = () => null;
let dataVersion = '';
let installed = false;

export function toBattleSnapshot(state: BattleState, content: { cards: Record<string, { cost: number }> }): BattleSnapshot {
  return {
    seed: state.seed,
    phase: state.phase,
    turn: state.turn,
    player: {
      hp: state.player.hp,
      maxHp: state.player.maxHp,
      block: state.player.block,
      energy: state.player.energy,
      statuses: { ...state.player.statuses },
    },
    enemies: state.enemies.map((enemy) => ({
      id: enemy.id,
      hp: enemy.hp,
      maxHp: enemy.maxHp,
      block: enemy.block,
      // 意图文案与结算共用同一份 IntentDef，UI 不另写一套（GD-02 §2.4）
      intent: {
        type: enemy.intent.type,
        text: enemy.intent.text,
        value: enemy.intent.value ?? enemy.intent.statusValue ?? 0,
      },
    })),
    hand: state.deck.hand.map((id) => ({ id, cost: content.cards[id]?.cost ?? 0 })),
    drawCount: state.deck.drawPile.length,
    discardCount: state.deck.discardPile.length,
    exhaustCount: state.deck.exhaustPile.length,
    cardsPlayed: state.stats.cardsPlayed,
    autoAttacks: state.stats.autoAttacks,
  };
}

export function installProbe(source: () => BattleSnapshot | null, version = ''): void {
  readBattle = source;
  dataVersion = version;
  if (installed) return;
  const probe: TwProbe = Object.freeze({
    get version(): string {
      return PROBE_VERSION;
    },
    get dataVersion(): string {
      return dataVersion;
    },
    get tick(): number {
      return tick;
    },
    get scene(): string {
      return sceneName;
    },
    snapshot(): TwSnapshot {
      return {
        version: PROBE_VERSION,
        dataVersion,
        tick,
        scene: sceneName,
        paused,
        battle: readBattle(),
      };
    },
  });
  Object.defineProperty(globalThis, '__TW', { value: probe, writable: false, configurable: false, enumerable: true });
  installed = true;
}

export function tickProbe(): void {
  tick += 1;
}

export function setProbeScene(scene: string): void {
  sceneName = scene;
}

export function setProbePaused(value: boolean): void {
  paused = value;
}

export function getTick(): number {
  return tick;
}

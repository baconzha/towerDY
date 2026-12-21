// 跑分 CLI（CD-04）：node 批量对局，输出 JSON
// 用法：npm run sim -- --seed 1 --runs 100 --policy greedy [--out report.json] [--archetype 名称] [--twice] [--no-build]
//       npm run sim -- --replay save.json   # SAV-05：按存档 seed + replay.actions 重放一局
// --twice：同一进程内跑两轮，输出 determinism 块；两轮不一致时退出码 1（RNG-01 入口）

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { mixSeed } from '../../assets/scripts/core/rng';
import { CONTENT, DATA_VERSION, type ContentPack } from '../../assets/scripts/data/index';
import { resolve, validatePlay, type BattlePlay } from '../../assets/scripts/battle/resolve';
import { createBattle, isBattleOver } from '../../assets/scripts/battle/state';
import type { BattleState } from '../../assets/scripts/battle/types';

export type PolicyName = 'greedy' | 'attackOnly' | 'idle';

export interface RunResult {
  index: number;
  seed: number;
  result: 'win' | 'lose' | 'timeout';
  turns: number;
  hpLeft: number;
  enemyHpLeft: Record<string, number>;
  cardsPlayed: number;
  autoAttacks: number;
  damageDealt: number;
  damageTaken: number;
}

export interface SimSummary {
  wins: number;
  losses: number;
  timeouts: number;
  winRate: number;
  avgTurns: number;
  avgHpLeft: number;
  digest: string;
}

export interface SimReport {
  meta: {
    tool: string;
    dataVersion: string;
    seed: number;
    runs: number;
    policy: PolicyName;
    archetype: string;
    twice: boolean;
    generatedAt: string;
  };
  runs: RunResult[];
  summary: SimSummary;
  // 仅 --twice 时出现：同 seed 两轮逐字段对比
  determinism?: {
    same: boolean;
    runsEqual: boolean;
    digestA: string;
    digestB: string;
  };
}

const MAX_TURNS = 200;

export interface ReplayActionLike {
  kind: 'playCard' | 'endTurn';
  cardId?: string;
  handIndex?: number;
  targetId?: string;
  upgraded?: boolean;
}

export interface ReplayInput {
  seed: number;
  actions: ReplayActionLike[];
}

export interface ReplayResult {
  seed: number;
  result: 'win' | 'lose' | 'unfinished';
  turns: number;
  hp: number;
  enemyHp: Record<string, number>;
  cardsPlayed: number;
  actionsApplied: number;
}

// SAV-05：纯 CLI 重放，不依赖 UI；actions 逐条走与正常对局相同的 resolve()
export function replayRun(input: ReplayInput, content: ContentPack = CONTENT, enemyIds?: readonly string[]): ReplayResult {
  let state = createBattle({ seed: input.seed, enemyIds }, content);
  let applied = 0;
  for (const action of input.actions) {
    if (isBattleOver(state)) break;
    if (action.kind === 'endTurn') {
      state = resolve(state, { kind: 'endTurn' }, content);
    } else {
      if (!action.cardId) throw new Error('replay action 缺少 cardId');
      state = resolve(
        state,
        { kind: 'playCard', cardId: action.cardId, handIndex: action.handIndex, targetId: action.targetId, upgraded: action.upgraded },
        content,
      );
    }
    applied += 1;
  }
  const enemyHp: Record<string, number> = {};
  for (const enemy of state.enemies) enemyHp[enemy.id] = enemy.hp;
  return {
    seed: input.seed,
    result: isBattleOver(state) ? (state.phase === 'Win' ? 'win' : 'lose') : 'unfinished',
    turns: state.turn,
    hp: state.player.hp,
    enemyHp,
    cardsPlayed: state.stats.cardsPlayed,
    actionsApplied: applied,
  };
}

function loadReplay(path: string): ReplayInput {
  const raw = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
  const replay = raw.replay as Record<string, unknown> | undefined;
  const seed = typeof raw.seed === 'number' ? raw.seed : (replay?.seed as number | undefined);
  if (typeof seed !== 'number') throw new Error('replay 文件缺少 seed');
  const actions = (replay?.actions ?? []) as ReplayActionLike[];
  if (!Array.isArray(actions) || actions.length === 0) throw new Error('replay.actions 为空，无法重放');
  return { seed, actions };
}

function lowestHpEnemyId(state: BattleState): string | undefined {
  const alive = state.enemies.filter((enemy) => enemy.hp > 0);
  if (alive.length === 0) return undefined;
  return alive.reduce((best, enemy) => (enemy.hp < best.hp ? enemy : best), alive[0]).id;
}

// 极简代理策略：只依赖卡牌 type/effects 枚举，不认具体卡 id
function pickPlay(state: BattleState, content: ContentPack, policy: PolicyName): BattlePlay | null {
  if (policy === 'idle') return null;
  const candidates: number[] = [];
  state.deck.hand.forEach((cardId, index) => {
    const card = content.cards[cardId];
    if (!card) return;
    if (policy === 'attackOnly' && card.type !== 'attack') return;
    candidates.push(index);
  });
  const rank = (index: number): number => {
    const card = content.cards[state.deck.hand[index]];
    return card && card.type === 'attack' ? 0 : 1;
  };
  candidates.sort((a, b) => rank(a) - rank(b) || a - b);
  for (const handIndex of candidates) {
    const cardId = state.deck.hand[handIndex];
    const card = content.cards[cardId];
    if (!card) continue;
    const play: BattlePlay = {
      kind: 'playCard',
      cardId,
      handIndex,
      targetId: card.target === 'enemy' ? lowestHpEnemyId(state) : undefined,
    };
    if (validatePlay(state, play, content).ok) return play;
  }
  return null;
}

export interface RunOptions {
  seed: number;
  content?: ContentPack;
  policy?: PolicyName;
  enemyIds?: readonly string[];
}

export function simulateRun(options: RunOptions): RunResult {
  const content = options.content ?? CONTENT;
  const policy = options.policy ?? 'greedy';
  let state = createBattle({ seed: options.seed, enemyIds: options.enemyIds }, content);
  let turns = 0;
  while (!isBattleOver(state) && turns < MAX_TURNS) {
    turns++;
    let play = pickPlay(state, content, policy);
    while (play && state.phase === 'PlayerTurn') {
      state = resolve(state, play, content);
      if (state.phase !== 'PlayerTurn') break;
      play = pickPlay(state, content, policy);
    }
    if (state.phase !== 'PlayerTurn') break;
    state = resolve(state, { kind: 'endTurn' }, content);
  }
  const enemyHpLeft: Record<string, number> = {};
  for (const enemy of state.enemies) enemyHpLeft[enemy.id] = enemy.hp;
  const result: RunResult['result'] = state.phase === 'Win' ? 'win' : state.phase === 'Lose' ? 'lose' : 'timeout';
  return {
    index: 0,
    seed: options.seed,
    result,
    turns: state.turn,
    hpLeft: state.player.hp,
    enemyHpLeft,
    cardsPlayed: state.stats.cardsPlayed,
    autoAttacks: state.stats.autoAttacks,
    damageDealt: state.stats.damageDealt,
    damageTaken: state.stats.damageTaken,
  };
}

export function runSeed(baseSeed: number, index: number): number {
  return mixSeed(((baseSeed >>> 0) ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0);
}

interface BatchResult {
  runs: RunResult[];
  summary: SimSummary;
}

function runBatch(
  baseSeed: number,
  runs: number,
  policy: PolicyName,
  content: ContentPack,
  enemyIds?: readonly string[],
): BatchResult {
  const results: RunResult[] = [];
  for (let i = 0; i < runs; i++) {
    const result = simulateRun({ seed: runSeed(baseSeed, i), content, policy, enemyIds });
    result.index = i;
    results.push(result);
  }
  const wins = results.filter((r) => r.result === 'win').length;
  const timeouts = results.filter((r) => r.result === 'timeout').length;
  const losses = results.length - wins - timeouts;
  const avgTurns = results.reduce((sum, r) => sum + r.turns, 0) / Math.max(results.length, 1);
  const avgHpLeft = results.reduce((sum, r) => sum + r.hpLeft, 0) / Math.max(results.length, 1);
  const digest = createHash('sha256').update(JSON.stringify(results)).digest('hex');
  return {
    runs: results,
    summary: {
      wins,
      losses,
      timeouts,
      winRate: wins / Math.max(results.length, 1),
      avgTurns,
      avgHpLeft,
      digest,
    },
  };
}

export function simulate(
  baseSeed: number,
  runs: number,
  policy: PolicyName,
  content: ContentPack = CONTENT,
  enemyIds?: readonly string[],
  archetype = '',
  twice = false,
): SimReport {
  const first = runBatch(baseSeed, runs, policy, content, enemyIds);
  const report: SimReport = {
    meta: {
      tool: 'run-sim',
      dataVersion: DATA_VERSION,
      seed: baseSeed,
      runs,
      policy,
      archetype,
      twice,
      generatedAt: new Date().toISOString(),
    },
    runs: first.runs,
    summary: first.summary,
  };
  // RNG-01：同进程再跑一轮，逐字段比对（digest 覆盖 runs 全部字段）
  if (twice) {
    const second = runBatch(baseSeed, runs, policy, content, enemyIds);
    const runsEqual = JSON.stringify(first.runs) === JSON.stringify(second.runs);
    report.determinism = {
      same: runsEqual && first.summary.digest === second.summary.digest,
      runsEqual,
      digestA: first.summary.digest,
      digestB: second.summary.digest,
    };
  }
  return report;
}

function readArg(argv: readonly string[], name: string, fallback: string): string {
  const prefix = `--${name}=`;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith(prefix)) return argv[i].slice(prefix.length);
    if (argv[i] === `--${name}` && argv[i + 1] !== undefined) return argv[i + 1];
  }
  return fallback;
}

function main(): void {
  const argv = process.argv.slice(2);
  if (argv.indexOf('--help') >= 0 || argv.indexOf('-h') >= 0) {
    console.log(
      [
        '用法: npm run sim -- [选项]',
        '  --seed <n>        随机种子（默认 1）',
        '  --runs <n>        局数（默认 100）',
        '  --policy <name>   greedy | attackOnly | idle',
        '  --enemies <ids>   逗号分隔的敌人 id',
        '  --archetype <名>  仅打标记，D18 前不施加抓牌权重，不能当正式分段结果',
        '  --twice           同进程跑两轮比对（RNG-01）',
        '  --replay <file>   重放存档动作',
        '  --out <file>      输出 JSON；带 --out 才打印摘要行',
        '  --no-build        跳过 codegen + tsc，直接跑已编译产物（只读快照用）',
      ].join('\n'),
    );
    return;
  }
  const seed = Number(readArg(argv, 'seed', '1'));
  const runs = Number(readArg(argv, 'runs', '100'));
  const policy = readArg(argv, 'policy', 'greedy') as PolicyName;
  const out = readArg(argv, 'out', '');
  const archetype = readArg(argv, 'archetype', '');
  const enemiesArg = readArg(argv, 'enemies', '');
  const enemyIds = enemiesArg ? enemiesArg.split(',').map((id) => id.trim()).filter((id) => id.length > 0) : undefined;
  const replayPath = readArg(argv, 'replay', '');
  if (replayPath) {
    try {
      const result = replayRun(loadReplay(replayPath), CONTENT, enemyIds);
      console.log(JSON.stringify(result, null, 2));
    } catch (error) {
      console.error(`replay 失败: ${(error as Error).message}`);
      process.exitCode = 1;
    }
    return;
  }
  if (!Number.isFinite(seed) || !Number.isFinite(runs) || runs <= 0) {
    console.error('参数不合法：--seed <number> --runs <positive number>');
    process.exitCode = 2;
    return;
  }
  if (['greedy', 'attackOnly', 'idle'].indexOf(policy) < 0) {
    console.error(`未知 policy: ${policy}（可选 greedy / attackOnly / idle）`);
    process.exitCode = 2;
    return;
  }
  // --twice：同进程跑两轮，供 QA 的 RNG-01 双轮一致性检查
  const twice = argv.indexOf('--twice') >= 0;
  // --archetype 只打分组标记：D18 前不施加抓牌权重，不能当正式分段结果
  const report = simulate(seed, Math.floor(runs), policy, CONTENT, enemyIds, archetype, twice);
  const json = JSON.stringify(report, null, 2);
  if (out) {
    mkdirSync(dirname(out) || '.', { recursive: true });
    writeFileSync(out, json);
    const s = report.summary;
    console.log(
      `runs=${report.meta.runs} seed=${seed} policy=${policy} win=${s.wins} lose=${s.losses} ` +
        `timeout=${s.timeouts} winRate=${(s.winRate * 100).toFixed(1)}% avgTurns=${s.avgTurns.toFixed(1)}` +
        ` archetype=${archetype || '-'} digest=${s.digest}` +
        (report.determinism ? ` twice=${report.determinism.same ? 'same' : 'MISMATCH'}` : ''),
    );
    if (report.determinism && !report.determinism.same) process.exitCode = 1;
    return;
  }
  console.log(json);
}

if (require.main === module) main();

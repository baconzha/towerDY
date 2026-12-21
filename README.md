# towerDY · 方案 B「构筑爬塔」

Cocos Creator 3.8 + TypeScript，竖屏 720×1280。当前进度：**B1 批次（CD-01 ~ CD-05）战斗骨架**。

## 目录

```
assets/scripts/
  core/     rng.ts（rng(seed,stream) 五子流）· events.ts（UI 事件总线）· probe.ts（__TW 只读探针）
            flow.ts（场景流程白名单）· save.schema.ts（存档 schema，D15 冻结前只定义不实现）
  battle/   types.ts（状态数据结构）· state.ts（状态机与回合时序）· deck.ts（牌堆/抽牌/能量）
            upgrade.ts（营火升级判定：M-81 可升清单 / M-82 无目标置灰文案）
            resolve.ts（出牌与结算纯函数）· status.ts（护甲与四关键词）· intent.ts（意图）
            damage.ts（伤害与胜负）· hooks.ts（8 hook 白名单）· log.ts · rand.ts
  data/     cards.ts（唯一合并点：base 结构 + GC 升级 + CSV 文案，导出 30 张）
            cards.starter.base.ts（GD-03d 逐字节副本：10 张初始卡结构，无 desc）
            cards.starter.ts（GC 逐字节副本：STARTER_UPGRADES 9 条 + tactics:null）
            cards.pool.ts（GC-01 二十张池卡，无 desc）· battle.ts（PlayerDef 定稿）
            enemies.ts（GD-05 契约 + GC-03 数值：8 普通 / 3 精英 / 1 Boss）· index.ts（ContentPack）
  boot/     GameRoot.ts（Cocos 组件：分辨率 / 探针 / 切后台暂停）
tools/      run-sim/（跑分 CLI）· lint-data/（表合法性校验）
tests/      node:test 单测（105 条）
```

## 命令

```bash
npm install                 # 只装 typescript + @types/node（开发依赖）
npm test                    # 编译 + 跑全部单测
npm run typecheck           # 只做类型检查
npm run lint:data           # 校验卡表/玩家表/敌人意图表
npm run validate:cocos -- --root <工程根> [--post-import]   # prefab/.scene 结构校验（uuid/组件字段/节点树/@2x）
npm run sim -- --seed 1 --runs 100 --policy greedy --archetype 力量叠伤
npm run sim -- --seed 1 --runs 100 --policy idle --enemies rot_rat --out .sim-out/report.json
```

`--policy`：`greedy`（攻击优先）/ `attackOnly` / `idle`（不出牌，只验证普攻推进回合）。
输出 JSON 的 `summary.digest` 是 `runs` 的 sha256，同 seed 两次跑分 digest 必须一致。

## 约定（B 方向硬规则）

- 初始卡改哪份：结构/文案字段改 `b1/gd/GD-03d-初始卡无desc.ts`，升级数值改 `b1/gc/cards.starter.ts`；仓库内 `cards.starter.base.ts` / `cards.starter.ts` 只做逐字节同步、不手改，合并只发生在 `cards.ts`。

- 随机只走 `rng(seed, RngStream)`；禁止 `Math.random()`，禁止跨子流共用序列。
- `resolve(state, play, content)` 是纯函数：不改入参，非法出牌原样返回。
- 数值与文案全部在 `assets/scripts/data/`（GD/GC 所有），代码里不写魔法数值。
- UI 只读 `globalThis.__TW.snapshot()`，交互只发 `events.emit('ui:*')`。
- 8 个遗物 hook 白名单在 `battle/hooks.ts`：同 hook 按 `relicOrder` 串行、handler 只返回 patch；
  `onHurt` 在扣血前且仅当预判 `hpLoss>0`；`onBattleWin` 写 `run.flags`（跨战斗，不进永久存档）。
  遗物 hook 属于 run 级会话（`battle/session.ts`），因此 `resolve(state, play, content)` 保持三参。
- 文案走裁 C：源表 `data/card-text.csv`（GD-03c，59 键）→ `npm run build:data` 生成
  `assets/scripts/data/cards.text.ts`（`// @generated`），`cards.ts` 装配时注入 `desc`/`upgrade.desc`；
  `npm run lint:data` 校验生成物一致与文案覆盖，`npm run export:cards -- --out <目录>` 导出 AU 表。
- 升级读 `CardDef.upgrade` 三态（E-13）：省略 = lint 报错，`null` = 设计不可升，对象 = 可升（每卡每局 1 次）。
- `power` 按裁定 A/M-102：打出时走普通 effects 结算一次、随后进 `exhaust` 区（不新增 zone），
  不周期叠加；`player.powers` 已删除，`grep -r powers assets/` 为零命中。

## 已知限制

Cocos Creator 未安装在当前环境，`assets/scenes/` 场景、`.meta`、Creator 工程设置与抖音构建 profile 需在有编辑器的机器上生成；逻辑层已用 node 单测与跑分 CLI 验证。
接口与假设见 `/trae/shared/agv2_818c2e187d8108ae22f0a5d5fd1d3b570584c866/b1/cd/B1-接口与运行说明.md`。

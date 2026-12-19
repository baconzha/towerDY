# 方案 A 开发计划（平台落地版）

> 版本：v1.0 · 2026-11-30
> 配套文档：[A-开发计划-选型版.md](./A-开发计划-选型版.md)（玩法/数值/系统规格）
> 工具链：`douyinide`（抖音开发者工具 CLI，本地执行）+ `dymg`（抖音小游戏开发者平台 CLI，账号与数据）
> 一句话：**选型版回答「做什么」，本文回答「用什么命令做、怎么证明做对了、用什么数据决定继续还是收手」。**

---

## 0. 本文的边界（避免和现有文档打架）

| 文档 | 负责内容 | 本文处理方式 |
|---|---|---|
| [README.md](./README.md) | 方向选型、90 天 Go/No-Go 门槛 | 只引用门槛，不重复论证 |
| [A-三分钟割草.md](./A-三分钟割草.md) | 玩法设计意图、方案对比 | 不重复 |
| [A-开发计划-选型版.md](./A-开发计划-选型版.md) | 5 周逐日任务、数值表、系统规格、砍单表 | **不重复**，本文只按周对齐里程碑 |
| [变现与投放模型.md](./变现与投放模型.md) | 广告点位、LTV/CPI、合规 | 只补「平台侧怎么查这些数」 |
| **本文** | 平台工具链 SOP、开放能力接入、平台数据验证、工程验收 | — |

**冲突处理：** 玩法与数值以选型版为准；工具、环境、平台验收以本文为准。

---

## 1. 环境基线（2026-11-30 实测）

| 项 | 实测结果 | 结论 |
|---|---|---|
| Node.js | `v24.15.0`（`F:\node\node.exe`） | 满足 `dymg` 要求的 Node 24.x |
| `douyinide` | `C:\Users\15097\AppData\Local\Microsoft\WindowsApps\douyinide.cmd` 可调用 | 可直接用 |
| 开发者工具状态 | `ideOnline: true`、`loginExpired: false`、已登录用户 `用户3374918581199` | 可开窗、编译、截图、预览、上传 |
| 名下 AppID | `get-user-appids` 返回 `appids: []` | **没有任何有权限的小游戏 AppID**，平台能力与数据全部阻塞 |
| `dymg` | 未全局安装；`npx` 可执行 `0.8.0`；`auth check-dir-writable` 通过，但 `game game-list` 报「当前终端无法访问或初始化登录态目录」 | 需全局安装 + 登录，不能用 npx 包装跑业务命令 |
| 现有工程 | `game/1`：`appid: testAppId`、`douyinProjectType: native`、`deviceOrientation: portrait` | 只能当骨架，正式包必须换 AppID |
| 现有音频 | `libs/bgm.mp3` = 4,485,656 B（约 4.3 MB） | **不能直接进主包**，须压到 0.5–1 MB |

> `npx` 包装在 Windows 上出现过退出码 `-1073740791`（libuv 关闭时断言失败）。这是包装层问题，不影响真实结果，但会让脚本误判失败。**统一用全局安装的 `dymg`**。

### 1.1 三个必须先解决的阻塞

1. 没有正式 AppID → 无法 `upload`、无法查 `revenue`/`growth`/`performance`。
2. `dymg` 未登录 → 无法查游戏列表、广告位、能力状态。
3. 广告位不存在 → 广告只能 mock，无法验证真实填充。

这三件事不解决，后面所有「平台验证」环节都会退化成「本地自己觉得对」。

---

## 2. 双插件分工

| 场景 | 用哪个 | 具体命令域 |
|---|---|---|
| 开窗、编译、刷新、切编译模式、清缓存 | `douyinide` | `open-project-window` / `simulator-compile` / `simulator-refresh` / `simulator-set-compile-mode` / `debug-clear-cache` |
| 模拟器操作取证：截图、console、network、执行 JS | `douyinide` | `miniapp-image-screenshot` / `miniapp-get-console-messages` / `miniapp-get-simulator-network` / `miniapp-execute-js` / `miniapp-tap` / `miniapp-swipe` |
| 真机验证、提测 | `douyinide` | `create-preview-qrcode` / `upload` |
| 账号与 AppID | `dymg` | `auth login` / `game game-list` |
| 题材与选品参考 | `dymg` | `insight ranking-list` / `insight hotspot-list` / `insight element-list` |
| 流量主资质与广告位 | `dymg` | `revenue traffic-status` / `revenue placement-list` |
| 分享模板、客服状态 | `dymg` | `ability share-template-query` / `ability customer-service-status-query` |
| 留存、来源、画像、设备 | `dymg` | `analytics retention-query` / `source-query` / `profile-query` / `device-query` / `behavior-query` / `realtime-query` |
| ROI、LTV、eCPM、广告渗透 | `dymg` | `growth metric-query` |
| FPS、内存、卡顿、错误日志、启动耗时 | `dymg` | `performance runtime-performance-query` / `startup-performance-query` / `performance-diagnosis-query` / `error-log-query` / `network-performance-query` |
| 用户反馈与退款工单 | `dymg` | `feedback feedback-list` |

### 2.1 一条不能踩的红线

小游戏模拟器里**只有 Canvas，没有可定位的页面元素**，拿不到 `backendId`。因此下面这些命令对本项目**不可用**，不要在计划里排进去：

`miniapp-snapshot`、`miniapp-wait-for-selector`、`miniapp-get-computed-style`、`miniapp-get-attributes`、`miniapp-page-action`、`miniapp-runtime-info`、`miniapp-get-current-page-data`

可用的交互与取证方式是**坐标模式 + 状态探针**：`miniapp-tap --x --y`、`miniapp-swipe`、`miniapp-image-screenshot`、`miniapp-execute-js`、`miniapp-get-console-messages`、`miniapp-get-simulator-network`。

---

## 3. 第 0 周前置（5 项，做完才开工）

| # | 任务 | 命令 / 动作 | 验收 |
|---|---|---|---|
| P0-1 | 注册小游戏、拿正式 AppID | 抖音开放平台注册 → `douyinide -c Trae get-user-appids` | 返回数组里出现本项目 AppID |
| P0-2 | 安装并登录 `dymg` | `npm i -g @douyin-minigame/cli` → `dymg auth check-dir-writable` → `dymg auth login --no-wait --json` | `dymg game game-list` 能列出游戏 |
| P0-3 | 克隆骨架工程 | 复制 `game/1` → `game/roguelike`，改 `appid`、保留 `deviceOrientation: portrait` | `open-project-window` 能开窗 |
| P0-4 | 查流量主资格与广告位 | `dymg revenue traffic-status --app-id <app-id>` → `dymg revenue placement-list --app-id <app-id>` | 明确「能否真接广告」；不能就先 mock |
| P0-5 | 题材参考核对 | `dymg insight ranking-list`、`insight element-list` | 记录 3 条可复用的热点/元素，作为素材方向 |

**P0-4 判定口径（照文档抄，不要自己发挥）：** 只有 `hasPermission === true`、`needContract === false`、`isBodyVerify === true`、`isBlock === false` 四项同时满足，才算广告前置可用。`hasPermission === false` 的含义是**该小游戏不具备开通资格**（游戏维度），不是「账号没权限」。

> 广告位 `adId` 必须由人工从列表中**逐个确认**后再写进代码，不按列表顺序或名称相似度代选。

---

## 4. 开发验证闭环（`douyinide` 命令级 SOP）

### 4.1 标准流程

每个功能（摇杆、攻击、三选一、Boss、广告、分享）完成时，都走同一套 7 步，不许跳步：

```powershell
# 1) 开窗（首次）与取窗口 ID
douyinide -c Trae open-project-window --path 'F:\dykf\game\roguelike' --type microgame
douyinide -c Trae get-project-windows-info

# 2) 强制重新编译
douyinide -c Trae simulator-compile --window-id <windowId>

# 3) 操作前截图（拿尺寸与缩放信息，用于坐标换算）
douyinide -c Trae miniapp-image-screenshot --window-id <windowId> --file-name 'F:\dykf\shots\before.png'

# 4) 操作前状态探针
douyinide -c Trae miniapp-execute-js --window-id <windowId> --js "JSON.stringify(globalThis.__RG)"

# 5) 坐标操作（Canvas 只能坐标点击，不能 backendId）
douyinide -c Trae miniapp-tap --window-id <windowId> --x <x> --y <y>

# 6) 操作后：同类探针 + console
douyinide -c Trae miniapp-execute-js --window-id <windowId> --js "JSON.stringify(globalThis.__RG)"
douyinide -c Trae miniapp-get-console-messages --window-id <windowId>

# 7) 操作后截图，与第 3 步对比
douyinide -c Trae miniapp-image-screenshot --window-id <windowId>
```

**判定规则：** 截图变化 + 探针数值变化 + console 无异常，三者一致才算通过。只有截图变了、探针说没变，视为未通过。

**实测踩坑（2026-11-30）：**
- `miniapp-image-screenshot` 省略 `--file-name` 时会写系统临时目录，在 Windows 上直接报 `EPERM`；指定 `C:\Users\...\.cache` 同样失败。**必须把 `--file-name` 指到项目所在盘**（如 `F:\dykf\...`）。
- `miniapp-execute-js` 当前版本**不回传表达式值**（返回体只有 `"execute js ... success"`），`console.log` 也不出现在 `miniapp-get-console-messages` 里。因此第 4.2 节的探针目前**不能作为唯一证据**，需要先验证可用的取值通道（或改用截图 + 平台埋点），验证前不要把「探针没报错」当作通过。

### 4.2 调试探针约定（第 1 周第一天就加上）

没有 DOM，自动化只能读到显式暴露的全局对象。在 `game/roguelike/game.js` 顶层维护：

```js
globalThis.__RG = {
  version: '0.1.0',
  scene: 'boot',            // boot | menu | battle | levelup | revive | settle
  tick: 0,                  // 逻辑帧计数，用来验证主循环在跑
  fps: 0,
  run: null,                // { time, level, kills, coins, hp, maxHp, seed }
  lastEvents: [],            // 环形缓冲，最近 50 条埋点事件名
  ads: { placement: null, lastResult: null },
  save: null                // 存档快照（只读副本）
};
```

约束：
- 只暴露**只读快照**，不暴露能改游戏状态的方法，避免探针影响验证结论。
- 每个里程碑验收至少要能通过探针读到：`tick` 递增、`scene` 变化、`run.level` 变化、`lastEvents` 含目标事件名。
- 正式包可保留（体积极小），但不得包含调试作弊入口。

### 4.3 证据链模板（每次验收填一行，附在周报里）

| 验收项 | 操作前探针 | 操作 | 操作后探针 | 截图 | 结论 |
|---|---|---|---|---|---|
| 浮动摇杆移动 | `run.x=360` | tap 拖动 | `run.x≈520` | 前后两张 | 通过 / 不通过 |
| 首次三选一 | `run.level=1` | 等待击杀 | `run.level=2`, `scene=levelup` | 前后两张 | 通过 / 不通过 |
| 复活广告 | `run.hp=0` | tap 复活按钮 | `run.hp=50`, `ads.lastResult=rewarded` | 前后两张 | 通过 / 不通过 |

### 4.4 真机与提测

```powershell
# 真机预览（生成二维码，微信/抖音扫码；小游戏用 --minigame-* 参数传 scene/query）
douyinide -c Trae create-preview-qrcode --path 'F:\dykf\game\roguelike' --output <二维码保存路径>

# 上传测试版本
douyinide -c Trae upload --path 'F:\dykf\game\roguelike' --app-version 0.1.0 --app-changelog "M4 提审包" --channel <测试通道>
```

- 第 1–3 周**不上传**，只在模拟器 + 本地预览。
- 第 3 周起每周五上传一个测试版本，形成可回溯的版本序列。
- 上传成功 ≠ 审核通过 ≠ 已发布。`dymg` 的数据查询要等首次发布后才有数据。

---

## 5. 开放能力接入计划

按里程碑分配，不要一次性全接。前置未满足的一律先 mock。

| 能力 | 优先级 | 接入里程碑 | 平台前置（先把状态查清） | 关键约束 / 验收 |
|---|---|---|---|---|
| 激励视频（复活 / 双倍） | P0 | 第 3 周 | `revenue traffic-status` + `revenue placement-list`，人工确认 `adId` | 先注册 `onError`/`onClose` 再 `load()`；奖励以 `onClose` 的 `count`/`isEnded` 为准，`show()` 成功不发奖；失败必须能继续游戏 |
| 社交分享（结算战绩） | P0 | 第 3 周 | 使用模板时 `ability share-template-query`，只接受审核通过的 `templateId` | 必须由用户点击触发；`query` 用 `key=value`；分享链接 45 天有效，不能当业务主键；冷启动和热启动都要验证回流解析 |
| 侧边栏复访（**平台必接**） | P0 | 第 3 周 | 无前置查询，审核强制 | 审核要求**真实调用** `tt.navigateToScene`，只画引导页不算接入；`tt.onShow` 必须在 `game.js` 最早时机同步注册并缓存最新值；回流判定 `launch_from === 'homepage' && location === 'sidebar_card'` |
| 添加桌面 | P1 | 第 8 周 | 无 | 用 `tt.canIUse` 判断后再显示入口，不支持就隐藏 |
| 免费宝箱 / 刷新 / 插屏 / Banner | P1→P2 | 第 9–10 周 | 需要对应的额外 `adId` | 插屏：启动后 30 秒内不展示、与激励视频间隔 ≥ 60 秒、失败不立即重试；Banner 竖屏宽度 300 起；战斗内一律不展示 |
| 抖音客服 / IM | P1 | 第 10 周 | `ability customer-service-status-query` | 状态查询只读；客服入口放在设置页，不放战斗内 |
| 游戏排行榜 | P2 | 第 11 周 | 需服务端校验，MVP 不做 | 本地 best 只做展示；进榜数据必须服务端校验 |

**能力接入的统一验收口径：**
1. 能力可用 → 正常流程走通；能力不可用 → 入口隐藏且主流程不中断。
2. 取消/失败/超时都有明确 UI 反馈，不卡死、不误发奖励。
3. 每条能力在 `lastEvents` 里有对应的埋点事件。

---

## 6. 数据验证闭环（`dymg`）

### 6.1 三类数据各管一段，不要重复造

| 数据 | 来源 | 看什么 |
|---|---|---|
| 大盘：新增、留存、来源、画像、设备 | `analytics *-query` | D1/D7、来源渠道占比、低端机占比 |
| 增长与变现：CPI、eCPM、广告渗透、LTV、ROI | `growth metric-query` | 买量是否亏、广告点位是否有效 |
| 性能与崩溃 | `performance *-query`、`error-log-query` | FPS、卡顿率、内存、启动耗时、报错 |
| 局内漏斗：首局完成率、首升级时间、进化触发率、复活转化 | **自埋点**（平台看不到） | 前 90 秒是否成立 |
| 本地正确性：逻辑、存档、广告 mock | `douyinide` 截图 + 探针 + console | 功能是否真的对 |

**结论：平台侧仪表盘不用自建，自埋点只补「局内漏斗」这一段。**

### 6.2 每周固定查询清单

```powershell
# 留存 / 来源（每周一）
dymg --caller trae analytics retention-query --app-id <app-id> --start-date <周一> --end-date <周日>
dymg --caller trae analytics source-query   --app-id <app-id> --start-date <周一> --end-date <周日>

# 新增 + 次日留存 + 广告渗透（离线口径，结束日期取昨天）
dymg --caller trae growth metric-query --app-id <app-id> `
  --activate-start-date <7天前> --activate-end-date <昨天> `
  --dimension 1 --metric 1,24,27 `
  --life-time 24:1 --life-time 27:1 `
  --first-channel 1,2,3,4 --freshness-type 2

# 广告收入与 ROI（每 2 周，离线口径，看 7/14/30 日）
dymg --caller trae growth metric-query --app-id <app-id> `
  --activate-start-date <30天前> --activate-end-date <昨天> `
  --dimension 1 --metric 10,11,21,22 `
  --life-time 10:30 --life-time 11:7,14,30 --life-time 21:7,14,30 --life-time 22:7,14,30 `
  --first-channel 1,2,3,4 --freshness-type 2

# 性能与报错（每周一）
dymg --caller trae performance runtime-performance-query --app-id <app-id> --start-date <周一> --end-date <周日>
dymg --caller trae performance error-log-query --app-id <app-id> --start-date <周一> --end-date <周日>
```

- 命令参数以当前安装版本的 `dymg <命令> --help` 为准；日期按执行当天重算。
- 指标 `24/27/11/21/22` 属非首日指标，**必须**配 `--life-time`；指标 `1` 可不配。
- `--freshness-type 1`（实时）只能查今天/昨天；`2`（离线）范围为今天前 179 天至昨天。

### 6.3 门槛 → 决策（引用 README，不另立标准）

| 阶段 | 指标 | 及格 | 不达标动作 |
|---|---|---|---|
| 第 4 周（本地 + 20 人） | 首局完成率 | ≥ 60% | 只修前 90 秒，不加内容 |
| 第 5–6 周（软启动） | D1 | ≥ 30% | 降首局难度、缩短教学 |
| 第 7–8 周 | D7 | ≥ 12% | 补局外成长，不改局内核心 |
| 第 9–10 周 | 广告 ARPDAU / 激励渗透 | ≥ 0.15 元 / ≥ 35% | 调点位顺序与奖励价值，不加频次 |
| 第 11–12 周 | 30 日 LTV/CPI | ≥ 1.2 | 停投，换素材/题材，不继续放量 |

**铁律：数据不达标时不要加功能，先修漏斗最窄的一段。**

---

## 7. 12 周平台里程碑（与选型版 D1–D25 对齐）

| 周 | 玩法（选型版对应） | 平台动作 | 产物 | 门槛 |
|---|---|---|---|---|
| 0 | — | P0-1 ~ P0-5；`insight` 核对题材 | 正式 AppID、dymg 登录态、roguelike 骨架 | 5 项前置全绿 |
| 1 | D1–D5 核心战斗 | 开窗 + 编译 + 探针 + 截图，全程模拟器 | 60 秒可玩原型 | 100 怪≥55 FPS（模拟器+真机预览各一次） |
| 2 | D6–D10 一局完整 | 每周五 `create-preview-qrcode` 真机跑 | 3 分钟一局、Boss、结算、存档 | 真机上能完整打完一局 |
| 3 | D11–D15 Meta/广告/埋点 | 接激励视频（mock→真）、分享、**侧边栏复访**；`dymg ability share-template-query` 取模板 | M3 版本 | 广告失败可继续、分享回流可解析、侧边栏真实跳转 |
| 4 | D16–D20 变现/性能/提审 | 低端机实测、`debug-clear-cache` 跑冷启动、`upload --channel` | 提审包 | 首局完成率≥60%、崩溃率≤1%、包体<4MB |
| 5 | M5 缓冲+软启动 | 首次发布；`analytics retention-query` 开跑 | 软启动数据 | D1≥30% |
| 6 | 数据迭代 | 每周 `growth metric-query` + `performance` + `feedback` | 迭代版 | 首局完成率、单局时长上升 |
| 7–8 | 天赋树/第二角色/每日挑战 | 添加桌面、离线收益 | 1.1 | D7≥12%、日均≥15 分钟 |
| 9–10 | 广告全量、频控、A/B | 插屏/Banner、客服状态接入 | 1.2 | 广告 ARPDAU≥0.15、渗透≥35% |
| 11–12 | 放量、赛季 | 排行榜、买量素材、达人 | 1.3 + 投放报告 | 30 日 LTV/CPI≥1.2、自然量≥20% |

**每周五固定动作：** `simulator-compile` → 全量探针回归 → `upload --app-version x.y.z` → 写周报（附证据链表）。不发包的一周不算交付。

---

## 8. 验收标准（在选型版 DoD 上增补 4 条）

选型版 7 条 DoD（合并/无 bug/走表/美术/音效/埋点/低端机）之外，每个 P0 功能还必须满足：

1. **模拟器证据链齐全**：操作前后截图 + 操作前后探针 + console 无异常。
2. **真机预览跑过一次**：`create-preview-qrcode` 生成的包在真机上走过该功能。
3. **能力验收清单逐条过**：广告的完整观看/提前关闭/无填充/网络失败，分享的取消/回流，侧边栏的可用/不可用分支。
4. **上传过测试通道并可回查版本号**。

---

## 9. 风险与降级

| 风险 | 触发信号 | 应对 |
|---|---|---|
| 没有正式 AppID | `get-user-appids` 返回 `[]` | 阻塞级；先注册，期间只在模拟器开发，不排平台验证任务 |
| `dymg` 登录态不可用 | `game game-list` 报登录态目录错误 | 全局安装替代 npx；固定同一终端与环境；仍失败则说明阻塞，不反复试探 |
| 流量主未开通 | `traffic-status` 字段不满足四项 | 广告层保持 mock 开关，不把「假成功」当成接入完成 |
| 小游戏无 DOM 导致自动化失效 | 想用 snapshot/selector | 只走坐标 + 探针；探针缺失时明确写「缺少可验证信号」，不凭截图宣称通过 |
| 截图 EPERM | `miniapp-image-screenshot` 报 `EPERM ... Temp\*.png` | `--file-name` 指向项目盘（`F:\...`），不要用默认临时目录或 `C:\Users\*.cache` |
| 模拟器只转圈不渲染 | 截图仅加载动画，console/network 均为空 | 先排查 AppID 与 `project.config.json` 项目类型，不要盲目反复重编译 |
| npx 退出码异常 | `-1073740791` / `ASSERT` | 改用全局 `dymg`，脚本不要把 npx 退出码当业务结论 |
| 模拟器与真机表现不一致 | 模拟器 60 FPS，真机掉帧 | 每周五真机预览一次；性能结论以 `performance` 平台数据为准 |
| 音频超包体 | `bgm.mp3` 4.3 MB | 第 1 周就压缩到 0.5–1 MB，不要留到提审前 |

---

## 10. 交付物与接下来 3 天

**交付物**

- `game/roguelike/` 可运行工程（含 `globalThis.__RG` 探针与 mock 广告开关）
- 双周证据链表 + 周报
- 平台数据周报（`dymg` 查询结果 + 原始数据目录）
- 提审包 + 测试版本序列 + 上线复盘一页

**接下来 3 天**

1. **D1**：完成 P0-1/P0-2（AppID + dymg 登录），把 `game/1` 克隆成 `game/roguelike`，开窗并编译成功。
2. **D2**：落地固定步长主循环 + `globalThis.__RG` 探针，用截图 + 探针证明 `tick` 在递增、`scene` 能切换。
3. **D3**：浮动摇杆 + 玩家移动 + 冲刺，按第 4.3 节填第一行证据链。

> 前置没打通就不要开工战斗逻辑——否则第 3 周的广告、分享、侧边栏会集中爆炸。

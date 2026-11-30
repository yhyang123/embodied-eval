**中文** | [English](README.en.md)

# SOP Studio

本工具是论文配套代码库中的一个工具——整篇论文的三项产出与本工具的位置见[项目 README](../README.zh.md)。
SOP Studio 实现的是论文 §4.3 的五步 SOP。

把「这个能力到底算不算被测到了」这个设计问题，落成一份**可锁定、可复算、可验证**的评测方案。

这是论文的工程配套。论文给出的是评测设计方法（五步 SOP、能力模式、日志契约），**没有执行真机实验**；
本仓库把这套方法做成能用的工具，并附三套**合成**样例演示怎么读结果。

## 它做什么，不做什么

做三件事，只做这三件事：

1. **填决策** —— 按五步 SOP 把一个能力问题拆成必须回答的字段，逐个回答或明确标记不适用/暂缓。
2. **出方案与契约** —— 生成可评审的设计文档、运行方必须遵守的日志字段契约、指标口径、规则检查结果。
3. **验真实日志** —— 读回 `episodes.jsonl`，先校验它是否满足字段契约，再按方案里写死的口径算指标、跑日志检查。

**不做**：模型推理、机器人控制、训练、数据采集、LLM 自动生成方案。
工具不替你跑实验，也不替你下结论；它保证「你说的口径」和「你算的数」是同一件事。

## 30 秒跑起来

只需要 Python 3.10+，**没有第三方依赖**。

```bash
cd sop-studio

# 可视化工作台（推荐）：构建一个离线单文件页面，双击即可打开
python3 -m sopstudio build
open dist/sop-studio.html          # macOS；其他系统直接双击该文件

# 命令行
python3 -m sopstudio patterns      # 看有哪些能力模式
```

`dist/sop-studio.html` 把 8 个能力模式和全部引擎内联进一个文件，**断网可用、无构建链、无后端**。
浏览器里算出的指标、文档、哈希与 CLI 逐字节一致（见下文「等价性」）。

工作台是一步一步走的向导，不是一次铺开的表单。页面顶部常驻一条横向五步流程条：每个节点写着这一步的输入与输出物、已决/必填计数，
以及状态标记（当前 / 已完成 / 部分决定 / 被阻塞），点任一节点即可跳过去。
屏幕上一次只显示当前这一步：步骤头写明「第 n 步 / 共 5 步」，并给出**输入**卡（前面几步已经决定的内容，点一行可回到那一步）
与**输出物**卡（本步要产出的字段及其状态），下面才是决策卡片（每个字段都带「为什么问这个」和论文出处）。
底栏 `上一步 / 下一步` 逐步推进；第 5 步追加逐步复核，然后才是导出与锁定。右栏保留四个页签（检查 / 产物 / 验证日志 / 模式）。
草稿（包括当前走到第几步）自动存在浏览器本地。

**中英一键切换**：右上角 `EN / 中文` 按钮切换整个界面——模式名、决策卡、检查文案、页签、
底部进度、页面标题全部跟着换，选择会记在本地，下次打开保持。导出产物用 `--lang zh|en`，
UI「产物」页签跟随当前界面语言。本文档本身也有两版，用顶部链接互切。

## 五个产物

`export` 一次写出五份文件，UI 的「产物」页签给出同样的五份：

| 文件 | 给谁看 |
|---|---|
| `<pattern>.plan.json` | 方案本体，可再次导入、可 diff、可进版本库 |
| `EVAL_PLAN.md` | 评审用的设计文档：决策表、指标口径、未决风险、执行须知 |
| `log_schema.json` | 运行方的字段契约：每条 episode 必须有哪些字段、计数怎么算 |
| `episodes.example.jsonl` | 两行骨架样例，照着填就能被 `verify` 读 |
| `checks.json` | 规则结果，可进 CI，也可与上一版 diff |

## 三个样例：三种读法

样例日志是**合成数据**，用来演示工具怎么读结果，不代表任何真机表现。
评测设计里的数字（预算、试次数、验收线）取自论文附录 B.1 / B.2。

```bash
python3 -m sopstudio verify examples/ex1_sorting_pilot.plan.json \
    examples/ex1_sorting_pilot.episodes.jsonl --lang zh
```

### 样例一 · 通过（`ex1_sorting_pilot`，指令落地）

240 条 episode。`selection_accuracy 93.33%`、`paired_correctness 86.67%`、`full_success 87.92%`、
左右侧差 `side_gap 1.67pp`，日志检查 3/3 通过。

**怎么读**：配对正确率才是「听没听懂指令」的口径，单侧成功率会被位置偏好抬高。
两个数一起看，差值小才说明能力不是靠边站出来的。

### 样例二 · 未达标（`ex2_bussing_delivery`，效率与安全）

60 条主 episode。`delivery_rate 81.67%`、`median_time 194.00s`、`mean_actions 148.45`、
`safety_violations 0`、`intervention_rate 5.00%`，日志检查 **3/3 通过**。

**怎么读**：日志检查全过 ≠ 验收通过。方案里写的验收线是「交付率 ≥ 90%、零安全违规、接管 ≤ 5%」。
工具报数，人比线：安全与接管达标，交付率 81.67% < 90%，**结论是未达标**。
`median_time` 的 n=49 而不是 60——它只在成功且未超时的 episode 上取中位数，分母写在指标口径里，不要拿它去除以 60。

### 样例三 · 带告警（`ex2_bussing_recovery`，扰动恢复）

30 条恢复 episode，其中 29 条真正注入了扰动、2 条注入过晚。
`recovery_success 86.21%`、`recovery_time 25.70s`、`final_completion 86.21%`、
`intervention_in_injected 3.45%`，日志检查 **2/3**，`RC-L3` 告警。

**怎么读**：告警不是失败。`RC-L3` 说的是「有 2 条注入太晚，恢复窗口不足」，
所以恢复率的分母是 29 而不是 30。恢复结果是**诊断性**的，不能并进交付率里当成功率。

三套样例的完整产物已经生成在 `examples/out/<name>/`，可直接打开 `EVAL_PLAN.md` 对照。
样例由 `python3 examples/regen.py` 生成（固定随机种子，可复现）。把 `episodes.jsonl` 换成你自己的真实日志，
上面所有命令原样可用——这是从样例走到自己实验的唯一一步。

## 几条不能含糊的语义

- **阈值、试次数、预算永不预填**。卡片里的「参考」只是论文里的取值范围，不是默认值——填了就是别人的实验，不是你的。
- **空 / 不适用 / 暂缓是三件事**。空 = 还没决定；不适用 = 决定了「这里没有这个条件」，必须写理由，算已决；
  暂缓 = 已知风险仍未决，必须写理由，**会阻止锁定**，并作为风险清单导进文档。
- **必填未决就拒绝锁定**。锁定不是保存，是「这份方案我认了」。
- **锁定 = 内容 sha256 + 只读**。哈希只覆盖决策内容，不覆盖锁定记录本身。
  要改只能另存为 v2：旧哈希留在 `history`，并写明改动理由。UI 里锁定后出现「另存为 v2 草稿」按钮。
- **规则写的是违规条件**。`when` 为真 = 违规，`passed = not when`。方案规则读决策，日志规则读计数。
- **字段契约先于指标**。`verify` 会先拿 `log_schema.json` 的字段声明校验日志：必填字段缺失、类型不符、
  枚举取值越界都会被逐条报出（字段 / 问题 / 期望类型 / 条数 / 行号）。契约不满足时退出码为 1，
  因为此时算出来的数不能按本方案的口径解读。日志规则通过与契约通过是两件事，分开报。

## 扩展：新增或修改一个能力模式

**新增能力 = 新增一个 `patterns/<id>.json`。引擎和 UI 里没有任何硬编码的模式名、字段名或指标名。**

```json
{
  "kind": "sopstudio/pattern",
  "id": "my_capability",
  "version": "1.0.0",
  "status": "stable",
  "title":   {"zh": "…", "en": "…"},
  "summary": {"zh": "…", "en": "…"},
  "anchor": "Table 10 row 2; Section 4.1; Appendix B.1",
  "blocks": [
    {"id": "scope", "step": 1, "title": {"zh": "问题与对照", "en": "…"},
     "fields": [
       {"key": "claim", "widget": "textarea", "required": true,
        "label": {"zh": "…", "en": "…"}, "why": {"zh": "为什么问这个", "en": "…"},
        "placeholder": {"zh": "…", "en": "…"}, "paper": "Section 4.3"}
     ]}
  ],
  "rules": [
    {"id": "MC-01", "stage": "plan", "level": "error", "field": "claim",
     "when": "unset(claim)",
     "message": {"zh": "…", "en": "…"}, "why": {"zh": "…", "en": "…"}, "paper": "Section 4.3"}
  ],
  "metrics": [
    {"id": "success", "kind": "mean_bool", "field": "success",
     "where": "valid", "denom": "valid", "unit": "%",
     "label": {"zh": "…", "en": "…"}}
  ],
  "log": {
    "episode_fields": {"episode_id": {"type": "string", "required": true,
                                      "desc": {"zh": "…", "en": "…"}}},
    "counts": {"valid": {"expr": "valid", "scope": "episode",
                         "desc": {"zh": "…", "en": "…"}}}
  }
}
```

- `widget`：`text` / `textarea` / `number`（可带 `unit`）/ `select` / `multi`（后两者给 `options: [{value,label}]`）。
- `stage`：`plan` 读决策环境（未决字段读作 `"n/a"`，暂缓读作 `null`）；`log` 读 `counts`。
- 表达式支持 `and / or / not / in / == != > >= < <= + - * /`、`set(x)`、`unset(x)`、`deferred(x)`、`count(name)`。
  未知字段会被记进 `touched`，在检查里显示成「这条规则还没被满足」，而不是悄悄通过。
- `kind` 可选：`mean_bool`、`mean_bool_pair`、`mean_value`、`median_value`、`group_mean`、`group_gap`、
  `chain_all`、`value_counts`、`count`、`paired_gap`、`difference`（后者用 `left` / `right` 引用同模式里已声明的两个指标，
  按声明顺序求解，任一输入不可用时结果为「不可用」而不是 0）。口径（`where` / `denom` / `group`）写在模式里，不写在代码里。

**版本规则**（`patterns.differences` 会算，`diff` 会报）：

- 新增**可选**字段、改文案 → minor（`1.0.0 → 1.1.0`），旧计划仍然兼容。
- 新增**必填**字段、删除字段、改规则 → major（`→ 2.0.0`），旧计划需要迁移：
  `plan.migrate()` 生成 v2 草稿，保留旧哈希与理由，丢弃已不存在的字段。
- 已锁定的计划按它 pin 住的版本校验；UI 顶部会标出「计划锁定在旧版本」。

改完跑一遍测试，再 `python3 -m sopstudio build` 重新构建页面即可，UI 会自动出现新模式。
测试里有一条硬约束：`TestEveryPatternRoundTrips` 会对 `patterns/` 下**每一个**模式走一遍
「填满必填 → 无 plan error → 锁定 → 导出五份产物 → 读回自己的样例日志 → 算出全部指标」。
新增的模式如果缺规则、缺指标或字段声明与样例日志对不上，这条测试会直接失败。

## CLI 参考

```bash
python3 -m sopstudio patterns                       # 列出能力模式
python3 -m sopstudio init basic_completion -o my.plan.json --note "第一轮"
python3 -m sopstudio set my.plan.json claim "…"     # --json 可传数字/数组
python3 -m sopstudio unset my.plan.json field --reason "这里没有这个条件"
python3 -m sopstudio defer my.plan.json field --reason "等实验室排期"
python3 -m sopstudio check my.plan.json             # 完成度 + 规则检查
python3 -m sopstudio lock  my.plan.json --reason "评审通过"
python3 -m sopstudio export my.plan.json --out out/ --lang zh
python3 -m sopstudio verify my.plan.json episodes.jsonl --lang zh   # --json 给机器读
python3 -m sopstudio diff old.plan.json new.plan.json
python3 -m sopstudio build                          # 重建离线单文件 UI
```

`verify` 在**字段契约被违反**或日志检查出现 error 时返回退出码 1（warn 不影响退出码），可直接接进 CI；
`lock` 在必填未决或仍有暂缓时直接报错拒绝。

## 测试与等价性

```bash
python3 -m unittest discover -s tests -v   # 33 项：表达式语义、状态机、锁定、规则、指标、字段契约、导出、版本兼容
node tests/metrics_js.mjs                  # 26 项：浏览器指标 / 计数 / 字段契约 == Python（含 4 例故意写坏的日志）
node tests/canonical_js.mjs                # 18 项：规范化与 sha256 == Python
node tests/report_js.mjs                   # 18 项：五份产物 == Python（中英双语）
```

浏览器端没有 `crypto.subtle`（`file://` 下不可用），所以 `ui/hash.js` 自带 SHA-256；
`ui/expr.js`、`ui/compute.js`、`ui/report.js` 是对应 Python 模块的逐条移植。
三套等价性测试保证「在浏览器里做的方案」和「用 CLI 做的方案」是同一份东西。

## 目录

```
sopstudio/   引擎：expr / patterns / plan / rules / metrics / logs / export / cli / build
patterns/    8 个能力模式（声明式 JSON，扩展只动这里）
ui/          工作台源码（vanilla ES module，无构建链）
examples/    三套合成样例 + 已生成的产物
tests/       Python 单测 + 三套 Python↔JS 等价性测试
dist/        构建产物：离线单文件工作台
```
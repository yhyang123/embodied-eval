[English](README.md) | **中文**

# embodied-eval

论文 **《面向应用的具身操作评测：以能力为中心的综述与设计指南》**
（Application-Oriented Evaluation of Embodied Manipulation: A Capability-Centered Review and Design Guide）
的配套代码 —— Yehui Yang, Zhongpu Xia, Wenrui Hu（Anyverse Dynamics / 广州大学）。

本仓库只发布两样东西：论文概要，以及一个可运行的工具 **[SOP Studio](sop-studio/README.md)**——
论文 §4.3 五步评测 SOP 的实现。Python 3.10+，**无第三方依赖**；工作台是一个离线单文件 HTML，
无构建链、无后端、断网可用。

## 一页读懂论文

单看一个成功率，说明不了机器人是否具备某个具体应用所需要的能力。要读懂这个数，必须知道测试改变了什么、
什么算成功、在什么时刻判定、以及各分项如何合并。论文综述了 2019–2026 年的 20 个评测条目
（18 个操作 benchmark、1 个仿真平台、1 个动作表征 benchmark），给出三项产出：

| # | 产出 | 说的是什么 | 章节 |
| --- | --- | --- | --- |
| 1 | **以能力为中心的评估框架** | 逐个设计说明：它能回答什么能力问题、任务对照是什么、需要哪些证据——先讲「测了什么」，再谈「分数多高」 | §2，表 1–6 |
| 2 | **度量与报告指南** | 成功事件、分母、分项与聚合决定一个数的含义。对已发表均值的再分析：RoboTwin **413** 对可比对中 **79** 对在随机化权重全区间上可严格反转；**21/36** 条记录任务级方向不一致，删除单个任务使均值变化方向反转的记录为 **0** | §3，表 7，§3.6 |
| 3 | **资源选择 + 五步 SOP** | 复用 / 扩展 / 自建资源，然后在**计分运行开始之前**检查并锁定评测方案 | §4，表 9–10，附录 B |

综述是**有目的的样例选取，不是普查**。再分析只对已发表均值做确定性计算：配对之间共享条目、不是独立样本；
权重区间是数学压力域，不是估计出的部署权重；这里没有任何量在估计 benchmark 的固有信度。
附录 B 给出的是**已完成的设计，不是已执行的实验，阈值也未被验证**。

### 五步（§4.3，表 9）

| 步骤 | 输入 | 输出 |
| --- | --- | --- |
| 1. 定问题与对照 | 能力问题、部署条件 | 主张、对照设计、必须保持可见的错误 |
| 2. 选资源、保留留出 | 候选 benchmark、资产、划分 | 复用/扩展/自建决策、留出与曝光记录 |
| 3. 定执行与试次判定 | 机器人/接口、重置与停止规则 | 试次定义、成功判定、分母、日志字段 |
| 4. 定指标与验收 | 计分试次、分项 | 带分母的指标口径、验收线 |
| 5. 检查并锁定 | 以上全部 | 锁定的方案、日志契约、未决风险清单 |

八个能力设计模式（表 10）是这五步的实例化：短程单目标完成、指令落地、单轴泛化、长程执行、
单因素鲁棒性、失败恢复、交付/效率/安全、仿真到真机迁移。

## 工具：SOP Studio

SOP Studio 把「这个能力到底算不算被测到了」落成一份**可锁定、可复算、可验证**的评测方案。
它做三件事，只做这三件事：

1. **填决策** —— 五步引导式流程。页面顶部常驻横向五步流程图，标出每一步的输入与输出物，以及你走到了哪一步；
   一次只展示当前这一步。
2. **出方案与契约** —— 可评审的设计文档、运行方必须满足的日志字段契约、带分母的指标口径、规则检查结果。
3. **验真实日志** —— 读回 `episodes.jsonl`，先校验字段契约，再严格按锁定方案里写死的口径算指标。

它**不做**：模型推理、机器人控制、训练、数据采集，也不做 LLM 自动生成方案。

```sh
cd sop-studio
python3 -m sopstudio build          # 构建离线单文件工作台
open dist/sop-studio.html           # macOS；其他系统直接双击该文件
```

仓库里已经带了构建好的 `sop-studio/dist/sop-studio.html`，内联全部八个模式与整个引擎，断网可用；
浏览器里算出的指标、文档与哈希与 CLI 逐字节一致。

```sh
python3 -m sopstudio patterns                                  # 列出能力模式
python3 -m sopstudio init instruction_grounding -o my.plan.json
python3 -m sopstudio check  my.plan.json
python3 -m sopstudio lock   my.plan.json --reason "评审通过"
python3 -m sopstudio export my.plan.json --out out/            # 五份产物，--lang zh|en
python3 -m sopstudio verify my.plan.json episodes.jsonl        # 契约违反或 error 级检查失败时退出码 1
```

几条不能含糊的语义：

- **阈值、试次数、预算永不预填**，论文里的取值只作为参考提示。
- **空 / 不适用 / 暂缓是三件事**；暂缓会阻止锁定，并作为风险清单导出。
- **锁定 = 决策内容的 SHA-256 + 只读**；要改只能另存为 v2 草稿，保留旧哈希与改动理由。
- **字段契约先于指标**：日志不满足契约时，算出来的数不能按本方案口径解读，`verify` 直接退出码 1。

三套样例对应附录 B，日志是**合成数据**，只用于演示怎么读结果：

```sh
python3 -m sopstudio verify examples/ex1_sorting_pilot.plan.json examples/ex1_sorting_pilot.episodes.jsonl --lang zh
```

- `ex1_sorting_pilot` —— 通过。配对正确率 86.67%，单试次选择正确率 93.33%：能排除「只抓固定一侧」的是配对那个数。
- `ex2_bussing_delivery` —— 日志检查 3/3 全过，但交付率 81.67%，方案写的验收线是 ≥90%。**检查通过 ≠ 验收通过。**
- `ex2_bussing_recovery` —— 一条告警：30 条里 2 条注入过晚，恢复率分母是 29，且恢复结果是诊断性的，不并进交付率。

完整工具文档：[中文](sop-studio/README.md) · [English](sop-studio/README.en.md)。
界面右上角一键切换中英文，**默认英文**；导出产物用 `--lang` 控制。

## 怎么扩展

**新增能力 = 新增一个 `sop-studio/patterns/<id>.json`。** 引擎和 UI 里没有任何硬编码的模式名、字段名或指标名。
一个模式声明：它的决策块（每个字段属于第几步）、规则（`when` 写的是**违规条件**）、指标（11 种口径，
带 `where` / `denom` / `group`）、以及日志字段契约。版本规则：新增可选字段 → minor；新增必填字段或改规则 → major，
旧计划迁移为 v2 草稿。JSON 骨架见[工具文档](sop-studio/README.md)。

## 测试

```sh
cd sop-studio
python3 -m unittest discover -s tests    # 33 项：表达式、状态机、锁定、规则、指标、字段契约、导出、版本兼容
node tests/metrics_js.mjs                # 26 例：浏览器指标 / 计数 / 字段契约 == Python
node tests/canonical_js.mjs              # 18 例：规范化与 SHA-256 == Python
node tests/report_js.mjs                 # 18 例：五份产物 == Python（中英双语）
python3 examples/regen.py                # 重新生成合成样例（固定种子，可复现）
```

其中一条是扩展性的硬约束：`TestEveryPatternRoundTrips` 会对**每一个**模式走一遍
「填满必填 → 无 plan error → 锁定 → 导出五份产物 → 读回自己的样例日志 → 算出全部指标」。
新增模式若缺规则、缺指标或字段声明与样例日志对不上，这条测试立刻失败。

## 目录

```
README.md / README.zh.md   论文概要与工具说明（英文默认，一键互切）
sop-studio/
  sopstudio/   引擎：expr / patterns / plan / rules / metrics / logs / export / cli / build
  patterns/    8 个能力模式（声明式 JSON，扩展只动这里）
  ui/          工作台源码（vanilla ES module，无构建链）
  examples/    三套合成样例 + 已生成的产物
  tests/       Python 单测 + 三套 Python↔JS 等价性测试
  dist/        构建产物：离线单文件工作台
```

## 许可与引用

代码采用 [MIT License](LICENSE)；软件引用信息见 [CITATION.cff](CITATION.cff)。
稿件为草稿，不声称已有同行评审发表或 DOI。论文 PDF 与 LaTeX 源码随稿件分发，不打包在本仓库内。
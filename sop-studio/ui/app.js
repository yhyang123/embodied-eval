// The workbench: a low-code view over the same engine the CLI runs.
//
// Everything on screen is derived. The flow bar and the canvas render the
// pattern's blocks one step at a time, the side panels render runPlan()/
// computeAll() output, and the artifacts are the same five files export.py
// writes. No pattern id, field key or metric name appears in this file:
// adding a capability means adding a pattern JSON.
import { fingerprint } from "./hash.js";
import { parseRows, counts, computeAll, contract } from "./compute.js";
import { pick, runPlan, runLog, summarize, completeness, slug, logSchema, exampleRows, markdown, checksJson, pyJson } from "./report.js";
import { assistRequest, parseAssist, assistTrace, assistTraceOf, assistEndpoint } from "./assist.js";
import { sopBrief } from "./sop.js";

(function () {
  "use strict";

  // ------------------------------------------------------------------ text

  const L = {
    zh: {
      app_title: "SOP Studio",
      app_sub: "按五步 SOP 把能力问题落成一份可锁定、可验证的评测方案",
      pattern: "能力模式",
      plan_note: "备注", note_ph: "给这份方案一句话上下文",
      new_plan: "新建", import_plan: "导入 plan.json",
      tab_checks: "检查", tab_artifacts: "产物", tab_verify: "验证日志",
      back: "上一步", next: "下一步", inputs: "输入", outputs: "输出物",
      io_in: "入", io_out: "出", step_of: "第 {n} 步 / 共 {m} 步",
      open_required: "本步还有 {n} 项必填未决", step_ready: "本步必填已全部决定",
      nothing_yet: "前面几步还没有已决定的内容。",
      review: "锁定前复核", review_hint: "逐步确认；未决与暂缓都会阻止锁定。",
      ready_to_lock: "可以锁定", go_step: "去第 {n} 步",
      export_all: "导出全部产物", lock: "锁定方案",
      locked: "已锁定", draft: "草稿", required: "必填已决", risks: "未决风险",
      blocking: "锁定阻塞", checks_passed: "检查通过",
      unset: "不适用", defer: "暂缓", clear: "清除",
      unset_title: "标记为不适用", unset_hint: "这是一个决定：该字段在本次评测中不适用。理由会写进方案文档。",
      defer_title: "标记为暂缓", defer_hint: "暂缓不是留空：它把一条已知风险带进方案，并且会阻止锁定。",
      reason_ph: "写一句理由（必填）", cancel: "取消", confirm: "确定",
      lock_title: "锁定这份方案", lock_hint: "锁定后内容只读，并记录 sha256。要改动只能另存为 v2。",
      lock_reason_ph: "锁定的理由（可选，默认 initial lock）",
      locked_toast: "已锁定，内容转为只读",
      v2: "另存为 v2 草稿", v2_title: "基于锁定版本创建 v2", v2_hint: "旧哈希会留在 history 里，新草稿重新可编辑。写明这次为什么要改。",
      v2_ph: "为什么要改（必填）", v2_toast: "已创建 v2 草稿",
      new_title: "新建方案", new_hint: "当前草稿会被清空（已导出的文件不受影响）。",
      new_toast: "已新建空白方案",
      import_bad: "这不是一个 sopstudio/plan 文件",
      imported: "已导入方案",
      version_drift: "计划锁定在旧版本，按当前版本显示",
      need_build: "此页面尚未构建。请先运行 python3 -m sopstudio build，再打开 dist/sop-studio.html。",
      no_issues: "没有未通过的检查。", all_pass: "全部通过", passed_group: "已通过的检查",
      req_missing: "必填字段尚未决定", req_unsure: "暂缓中的必填字段", orphan: "字段已不在当前模式中",
      jump: "定位到字段",
      artifacts_hint: "与 CLI export 完全相同的五个文件。",
      download: "下载", preview: "预览",
      drop: "把 episodes.jsonl 拖到这里，或点击选择文件",
      drop_again: "换一个文件", episodes: "条 episode",
      counts: "计数", metrics: "指标", log_checks: "日志检查",
      verify_json: "下载 verify.json", log_bad: "日志无法读取",
      paper: "论文", why: "为什么",
      na: "无数据", denom: "分母",
      hint_ref: "参考", undecided: "未决定",
      export_toast: "已导出 5 个产物（浏览器可能询问是否允许批量下载）",
      reason_required: "理由不能为空",
      locked_readonly: "方案已锁定，只读",
      no_log: "还没有加载日志。",
      page_title: "SOP Studio — 评测方案工作台",
      contract: "字段契约", contract_ok: "日志满足 log_schema.json 的字段契约。",
      contract_bad: "日志不符合字段契约，下面的数字不能按本方案的口径解读。",
      contract_missing: "缺少必填字段", contract_type: "类型不符", contract_enum: "取值不在枚举内",
      contract_expect: "应为", contract_rows: "行",
      assist_btn: "教练", tab_assist: "教练",
      assist_title: "大模型教练（可选）",
      assist_intro: "规则引擎是裁判：只有它决定能否锁定，并计算 sha256。教练只影响你写下什么，它说「没问题」不能解锁，它的输出也不进指纹。",
      assist_off_hint: "默认关闭。用你自己的 API key 开启；key 只保存在本浏览器，不写进 plan.json。",
      assist_settings: "设置", assist_enable: "启用教练",
      assist_endpoint: "接口地址（OpenAI 兼容的 chat completions）",
      assist_model: "模型", assist_key: "API key",
      assist_key_ph: "仅保存在本浏览器的 localStorage",
      assist_privacy: "只发送本方案的表单文本，以及模式里的字段、规则、指标名称。episode 日志永不发送。断网或没有 key 时，工作台全部功能照常。",
      assist_saved: "教练设置已保存",
      assist_need_key: "请先填写接口地址、模型和 API key",
      assist_run_step: "校验本步输出", assist_run_redteam: "锁定前红队检查",
      assist_running: "正在请求模型…", assist_last: "最近一次",
      assist_none: "还没有意见。", assist_empty: "模型在这个范围内没有提出意见。",
      assist_failed: "模型请求失败，工作台不受影响。",
      assist_bad_json: "回复不是合法 JSON", assist_bad_shape: "回复里没有 items 数组",
      assist_empty_reply: "回复为空",
      assist_adopt: "采纳", assist_adopted: "已采纳",
      assist_ack: "已考虑并写理由", assist_ack_short: "已考虑",
      assist_ack_title: "记录你已考虑这条意见",
      assist_ack_hint: "理由作为留痕写进 plan.json。它不阻塞锁定，也不改变哈希。",
      assist_ack_ph: "为什么保留你的写法（必填）",
      assist_adopt_title: "采纳这段措辞？",
      assist_adopt_hint: "它会替换该字段的文本。plan.json 记录 origin=assisted、模型名与时间。",
      assist_trace: "plan.json 中的留痕", assist_trace_none: "还没有留痕。",
      assist_open_issues: "{n} 条教练意见未处理",
      assist_not_blocking: "教练意见永不阻塞锁定。",
      assist_locked: "方案已锁定，教练只读。",
      assist_note_tag: "教练", assist_clear: "清空意见",
      assist_scope_step: "本步", assist_scope_redteam: "全案红队", assist_scope_field: "单字段",
      assist_auto: "离开本步时自动校验",
      assist_auto_hint: "默认关闭。开启后，点「下一步」会自动校验刚离开那一步的输出；结果稍后出现在教练面板，绝不阻塞或回退导航。",
      assist_field_ok: "教练未发现问题",
      assist_raw: "查看模型原始回复",
      assist_verdict: "校验结论", assist_ref: "修改参考",
      assist_confirm_tag: "达标",
      assist_field_btn_title: "让教练看看这个字段",
      assist_configured_off: "已配置，未启用",
      assist_endpoint_hint: "任何 OpenAI 兼容端点都行：官方、第三方、自建网关或本地服务。可以只填到 /v1，会自动补上 /chat/completions。",
      assist_test: "测试连接", assist_testing: "正在测试…",
      assist_test_ok: "连接正常", assist_test_fail: "连接失败",
      assist_brief: "教练收到的 SOP 简报",
      assist_brief_hint: "每次请求先带上五步 SOP 的目的、硬语义与教练方式，再带上本模式的字段与规则。下面按当前语言和步骤生成。",
      assist_run_recommend: "推荐本步写法",
      assist_scope_recommend: "本步推荐",
      help_btn_title: "这个字段该填什么？",
      help_expect: "该填什么",
      help_example: "示例",
      help_options: "可选项",
      help_suggestions: "常见选择（建议，非白名单，可自由输入）",
      res_catalog: "公共资源目录",
      res_version: "版本", res_provides: "原样提供", res_gap: "对本能力还缺",
      res_fill: "填入名称",
      res_mine: "我的资源",
      res_mine_hint: "登记你已有的资源，任何方案都能一键填入。仅保存在本浏览器，不进方案与指纹。",
      res_add: "登记资源", res_edit: "编辑", res_del: "删除",
      res_name_ph: "资源名称（必填）", res_ver_ph: "版本 / commit / tag",
      res_note_ph: "一句备注（可选）",
      res_empty: "还没有登记。把已有的资源记下来，之后任何方案都能一键填入。",
      res_name_required: "名称不能为空",
      full_plan: "完整评测方案 · EVAL_PLAN.md",
      full_plan_hint: "五步决定汇总成的同一份文档，与「产物」页签下载的一致；锁定后随 sha256 冻结。",
      dl_plan: "下载 Markdown",
      side_hide: "收起面板", side_show: "展开面板",
    },
    en: {
      app_title: "SOP Studio",
      app_sub: "Turn a capability question into a lockable, verifiable evaluation plan in five steps",
      pattern: "Pattern",
      plan_note: "Note", note_ph: "One line of context for this plan",
      new_plan: "New", import_plan: "Import plan.json",
      tab_checks: "Checks", tab_artifacts: "Artifacts", tab_verify: "Verify log",
      back: "Back", next: "Next", inputs: "Inputs", outputs: "Outputs",
      io_in: "in", io_out: "out", step_of: "Step {n} of {m}",
      open_required: "{n} required decisions still open in this step",
      step_ready: "Every required decision in this step is made",
      nothing_yet: "Nothing decided in the earlier steps yet.",
      review: "Review before locking", review_hint: "Walk the steps; undecided and deferred both block the lock.",
      ready_to_lock: "Ready to lock", go_step: "Go to step {n}",
      export_all: "Export all artifacts", lock: "Lock plan",
      locked: "locked", draft: "draft", required: "required decided", risks: "open risks",
      blocking: "Blocking the lock", checks_passed: "checks passed",
      unset: "n/a", defer: "defer", clear: "clear",
      unset_title: "Mark as not applicable", unset_hint: "This is a decision: the field does not apply here. The reason goes into the plan document.",
      defer_title: "Mark as deferred", defer_hint: "Deferring is not leaving it blank: it carries a known risk into the plan and blocks the lock.",
      reason_ph: "One sentence of reasoning (required)", cancel: "Cancel", confirm: "Confirm",
      lock_title: "Lock this plan", lock_hint: "Locking makes the content read-only and records a sha256. Changes require a v2.",
      lock_reason_ph: "Reason for locking (optional, defaults to initial lock)",
      locked_toast: "Locked. The plan is now read-only.",
      v2: "Save as v2 draft", v2_title: "Create v2 from the locked plan", v2_hint: "The old hash stays in history; the new draft is editable again. Say why it changes.",
      v2_ph: "Why it changes (required)", v2_toast: "v2 draft created",
      new_title: "New plan", new_hint: "The current draft is discarded (exported files are untouched).",
      new_toast: "Blank plan created",
      import_bad: "Not a sopstudio/plan file",
      imported: "Plan imported",
      version_drift: "Plan pins an older version; shown against the current one",
      need_build: "This page is not built yet. Run python3 -m sopstudio build, then open dist/sop-studio.html.",
      no_issues: "No failing checks.", all_pass: "all passed", passed_group: "Passed checks",
      req_missing: "Required field never decided", req_unsure: "Required field deferred", orphan: "Field no longer in the pattern",
      jump: "Jump to field",
      artifacts_hint: "The same five files the CLI export writes.",
      download: "Download", preview: "Preview",
      drop: "Drop episodes.jsonl here, or click to choose a file",
      drop_again: "Choose another file", episodes: "episodes",
      counts: "Counts", metrics: "Metrics", log_checks: "Log checks",
      verify_json: "Download verify.json", log_bad: "Log could not be read",
      paper: "Paper", why: "Why",
      na: "n/a", denom: "denominator",
      hint_ref: "Reference", undecided: "not decided",
      export_toast: "Five artifacts exported (the browser may ask about multiple downloads)",
      reason_required: "A reason is required",
      locked_readonly: "Plan is locked and read-only",
      no_log: "No log loaded yet.",
      page_title: "SOP Studio — Evaluation Plan Workbench",
      contract: "Field contract", contract_ok: "The log satisfies log_schema.json.",
      contract_bad: "The log breaks the field contract; the numbers below cannot be read as this plan's measures.",
      contract_missing: "required field missing", contract_type: "wrong type", contract_enum: "value outside enum",
      contract_expect: "expected", contract_rows: "line",
      assist_btn: "Assist", tab_assist: "Assist",
      assist_title: "Model coach (optional)",
      assist_intro: "The rule engine is the judge: it alone decides whether the plan can lock, and it computes the sha256. The coach only influences what you write; saying \"looks fine\" never unlocks anything, and its output never enters the fingerprint.",
      assist_off_hint: "Off by default. Enable it with your own API key; the key stays in this browser and never goes into plan.json.",
      assist_settings: "Settings", assist_enable: "Enable the coach",
      assist_endpoint: "Endpoint (OpenAI-compatible chat completions)",
      assist_model: "Model", assist_key: "API key",
      assist_key_ph: "Stored only in this browser's localStorage",
      assist_privacy: "Only this plan's form text and the pattern's field, rule and metric names are sent. Episode logs are never sent. With no key or no network, the whole workbench still works.",
      assist_saved: "Coach settings saved",
      assist_need_key: "Set an endpoint, a model and an API key first",
      assist_run_step: "Validate this step's output", assist_run_redteam: "Red-team before locking",
      assist_running: "Asking the model…", assist_last: "Last run",
      assist_none: "No remarks yet.", assist_empty: "The model raised nothing in this scope.",
      assist_failed: "The model could not be reached; the workbench is unaffected.",
      assist_bad_json: "The reply was not valid JSON", assist_bad_shape: "The reply had no items array",
      assist_empty_reply: "The reply was empty",
      assist_adopt: "Adopt", assist_adopted: "adopted",
      assist_ack: "Considered — write a reason", assist_ack_short: "considered",
      assist_ack_title: "Record that you considered this",
      assist_ack_hint: "The reason goes into plan.json as a trace. It does not block the lock and does not change the hash.",
      assist_ack_ph: "Why you keep your wording (required)",
      assist_adopt_title: "Adopt this wording?",
      assist_adopt_hint: "It replaces the field's text. plan.json records origin=assisted with the model name and time.",
      assist_trace: "Trace in plan.json", assist_trace_none: "Nothing recorded yet.",
      assist_open_issues: "{n} coach remarks unanswered",
      assist_not_blocking: "Coach remarks never block the lock.",
      assist_locked: "The plan is locked; the coach is read-only.",
      assist_note_tag: "coach", assist_clear: "Clear remarks",
      assist_scope_step: "this step", assist_scope_redteam: "whole-plan red team", assist_scope_field: "single field",
      assist_auto: "Validate automatically when leaving a step",
      assist_auto_hint: "Off by default. When on, clicking Next validates the step you just left; results arrive in the coach panel later and never block or revert navigation.",
      assist_field_ok: "Coach found nothing to flag",
      assist_raw: "Show the model's raw reply",
      assist_verdict: "Verdict", assist_ref: "Reference rewrite",
      assist_confirm_tag: "sound",
      assist_field_btn_title: "Ask the coach about this field",
      assist_configured_off: "Configured, switched off",
      assist_endpoint_hint: "Any OpenAI-compatible endpoint works: the official API, a third party, your own gateway or a local server. A base URL ending at /v1 is enough; /chat/completions is appended.",
      assist_test: "Test connection", assist_testing: "Testing…",
      assist_test_ok: "Connection works", assist_test_fail: "Connection failed",
      assist_brief: "The SOP briefing the coach receives",
      assist_brief_hint: "Every request starts with the five steps, the hard semantics and the coaching moves, then the pattern's fields and rules. Shown here in the current language for the current step.",
      assist_run_recommend: "Recommend this step",
      assist_scope_recommend: "step recommendations",
      help_btn_title: "What goes in this field?",
      help_expect: "What to fill in",
      help_example: "Example",
      help_options: "Options",
      help_suggestions: "Common choices (suggestions, not a whitelist; free text allowed)",
      res_catalog: "Public resource catalog",
      res_version: "Version", res_provides: "Provides as-is", res_gap: "Still missing here",
      res_fill: "Fill name",
      res_mine: "My resources",
      res_mine_hint: "Register what you already have; any plan can fill it in with one click. Kept in this browser only — never enters the plan or its hash.",
      res_add: "Add resource", res_edit: "Edit", res_del: "Delete",
      res_name_ph: "Resource name (required)", res_ver_ph: "Version / commit / tag",
      res_note_ph: "One-line note (optional)",
      res_empty: "Nothing registered yet. Note what you already have; any plan can fill it in with one click.",
      res_name_required: "Name is required",
      full_plan: "The complete plan · EVAL_PLAN.md",
      full_plan_hint: "The five steps assembled into one document — the same file the Artifacts tab downloads; frozen with the sha256 once locked.",
      dl_plan: "Download Markdown",
      side_hide: "Hide panel", side_show: "Show panel",
    },
  };

  // The SOP spine (Table 9): what each step consumes and what it must produce.
  // Step titles and every field still come from the pattern; this is the only
  // text that is shared by all patterns, because the five steps are the method.
  const STEP_IO = {
    zh: [
      { in: "能力问题、部署条件", out: "结论、对照、必须暴露的错误" },
      { in: "候选基准、资产、划分", out: "复用/扩展/自建决策、保留集记录" },
      { in: "机器人或接口、重置与停止规则", out: "试次定义、成功判据、日志字段" },
      { in: "计分试次、需要分开看的成分", out: "带分母的指标定义、验收线" },
      { in: "以上全部", out: "锁定的方案、日志契约、未决风险清单" },
    ],
    en: [
      { in: "Capability question, deployment condition", out: "Claim, contrast, the mistake to keep visible" },
      { in: "Candidate benchmarks, assets, splits", out: "Reuse / extend / build, holdout record" },
      { in: "Robot or interface, reset and stop rules", out: "Trial definition, success predicate, log fields" },
      { in: "Scored trials, components", out: "Metrics with denominators, acceptance line" },
      { in: "All of the above", out: "Locked plan, log contract, open-risk list" },
    ],
  };

  const S = {
    lang: "en",
    patterns: [],
    byId: new Map(),
    plan: null,
    stepIndex: 0,
    tab: "checks",
    log: null,
    logName: "",
    checks: [],
    problems: [],
    helpOpen: new Set(),
    fullPlanOpen: false,
    // Browser-level registry of resources the designer already has. Reference
    // metadata only: it never enters plan.json, the artifacts or the hash.
    res: { items: [], editing: null, draft: { name: "", version: "", note: "" } },
    sideOpen: true,
    assist: {
      on: false,
      endpoint: "https://api.openai.com/v1/chat/completions",
      model: "gpt-4o-mini",
      key: "",
      auto: false,
      busy: false,
      busyField: null,
      error: "",
      raw: "",
      fieldError: null,
      fieldDone: null,
      items: [],
      at: null,
      scope: null,
      seq: 0,
    },
  };

  const t = (k, vars) => {
    const s = (L[S.lang] || L.zh)[k] || k;
    return vars ? s.replace(/\{(\w+)\}/g, (_, n) => vars[n]) : s;
  };
  const p = (v) => pick(v, S.lang);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const pattern = () => S.byId.get(S.plan.pattern.id);
  const locked = () => !!S.plan.locked;

  function stateOf(key) {
    const plan = S.plan;
    if (key in (plan.deferred || {})) return "deferred";
    if ((plan.unset || []).includes(key)) return "unset";
    if (key in (plan.values || {})) return "value";
    return "empty";
  }

  function fieldMap() {
    const out = new Map();
    for (const b of pattern().blocks) for (const f of b.fields) out.set(f.key, f);
    return out;
  }

  // The wizard's steps are derived from the pattern: every block carries the
  // step it belongs to, so a new pattern can regroup fields without UI changes.
  function stepsOf() {
    const byStep = new Map();
    for (const b of pattern().blocks) {
      if (!byStep.has(b.step)) byStep.set(b.step, []);
      byStep.get(b.step).push(b);
    }
    return [...byStep.keys()].sort((a, b) => a - b).map((no) => {
      const blocks = byStep.get(no);
      const fields = blocks.flatMap((b) => b.fields);
      const req = fields.filter((f) => f.required);
      const done = req.filter((f) => ["value", "unset"].includes(stateOf(f.key))).length;
      return {
        no, blocks, fields, req, done,
        deferred: fields.filter((f) => stateOf(f.key) === "deferred").length,
        open: req.length - done,
        title: blocks.map((b) => p(b.title)).join(" · "),
      };
    });
  }

  const stepIO = (i) => (STEP_IO[S.lang] || STEP_IO.en)[i] || { in: "", out: "" };

  function optionLabel(f, value) {
    const opt = (f.options || []).find((o) => o.value === value);
    return opt ? p(opt.label) : String(value);
  }

  function valueText(f) {
    const st = stateOf(f.key);
    if (st === "unset") return t("unset");
    if (st === "deferred") return t("defer");
    if (st === "empty") return t("undecided");
    const v = S.plan.values[f.key];
    if (Array.isArray(v)) return v.map((x) => optionLabel(f, x)).join(", ");
    if (f.widget === "select") return optionLabel(f, v);
    return String(v);
  }

  const clip = (s, n = 72) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

  // ------------------------------------------------------------- plan state

  function newPlan(pat, note = "") {
    return {
      kind: "sopstudio/plan",
      plan_version: 1,
      pattern: {
        id: pat.id,
        version: pat.version,
        title: pat.title,
        rules: pat.rules.map((r) => ({ id: r.id, stage: r.stage, level: r.level, when: r.when })),
      },
      note,
      values: {},
      unset: [],
      deferred: {},
      locked: null,
      history: [],
    };
  }

  function setValue(key, value) {
    const plan = S.plan;
    const empty = value === null || value === undefined ||
      (typeof value === "string" && !value.trim()) ||
      (Array.isArray(value) && !value.length);
    if (empty) return clearField(key);
    plan.values[key] = value;
    plan.unset = (plan.unset || []).filter((k) => k !== key);
    delete plan.deferred[key];
    if (plan.unset_reasons) delete plan.unset_reasons[key];
  }

  function clearField(key) {
    const plan = S.plan;
    delete plan.values[key];
    plan.unset = (plan.unset || []).filter((k) => k !== key);
    delete plan.deferred[key];
    if (plan.unset_reasons) delete plan.unset_reasons[key];
  }

  function markUnset(key, reason) {
    const plan = S.plan;
    delete plan.values[key];
    delete plan.deferred[key];
    if (!plan.unset.includes(key)) plan.unset.push(key);
    plan.unset_reasons = plan.unset_reasons || {};
    plan.unset_reasons[key] = reason.trim();
  }

  function markDeferred(key, reason) {
    const plan = S.plan;
    delete plan.values[key];
    plan.unset = (plan.unset || []).filter((k) => k !== key);
    if (plan.unset_reasons) delete plan.unset_reasons[key];
    plan.deferred[key] = reason.trim();
  }

  // Mirrors plan.validate: the only things that can refuse a lock.
  function validate() {
    const plan = S.plan;
    const out = [];
    const known = new Set();
    for (const b of pattern().blocks) {
      for (const f of b.fields) {
        known.add(f.key);
        const st = stateOf(f.key);
        if (st === "empty" && f.required) {
          out.push({ key: f.key, problem: "missing", level: "error", label: f.label });
        } else if (st === "deferred") {
          out.push({ key: f.key, problem: "unsure", level: "error", label: f.label,
                     reason: plan.deferred[f.key] });
        }
      }
    }
    const touched = [...Object.keys(plan.values || {}), ...(plan.unset || []),
                     ...Object.keys(plan.deferred || {})];
    for (const k of touched) {
      if (!known.has(k)) out.push({ key: k, problem: "orphan", level: "error" });
    }
    return out;
  }

  const STORE = "sopstudio.draft.v1";
  // The coach's credentials are kept apart from the plan: plan.json is meant to
  // be exported and shared, so it must never carry an API key.
  const ASSIST_STORE = "sopstudio.assist.v1";
  // "My resources" lives apart from the plan too: it is reused across plans
  // and must survive New / Import without ever touching plan.json.
  const RES_STORE = "sopstudio.resources.v1";

  function persist() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ lang: S.lang, step: S.stepIndex, plan: S.plan }));
    } catch (err) { /* a full or blocked storage must not break the workbench */ }
  }

  function restore() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (saved.lang === "en" || saved.lang === "zh") S.lang = saved.lang;
      if (Number.isInteger(saved.step)) S.stepIndex = saved.step;
      if (saved.plan && saved.plan.kind === "sopstudio/plan" &&
          S.byId.has(saved.plan.pattern.id)) {
        S.plan = saved.plan;
        S.plan.values = S.plan.values || {};
        S.plan.unset = S.plan.unset || [];
        S.plan.deferred = S.plan.deferred || {};
        S.plan.history = S.plan.history || [];
        return true;
      }
    } catch (err) { /* fall through to a blank plan */ }
    return false;
  }

  // ---------------------------------------------------------------- coach

  // Off unless the designer turns it on with their own key. With no key, no
  // network or a failing endpoint, every other part of the workbench behaves
  // exactly as it does with the coach switched off.
  function loadAssist() {
    try {
      const raw = localStorage.getItem(ASSIST_STORE);
      if (!raw) return;
      const saved = JSON.parse(raw);
      const a = S.assist;
      a.on = saved.on === true;
      a.auto = saved.auto === true;
      if (typeof saved.endpoint === "string" && saved.endpoint) a.endpoint = saved.endpoint;
      if (typeof saved.model === "string" && saved.model) a.model = saved.model;
      if (typeof saved.key === "string") a.key = saved.key;
    } catch (err) { /* a blocked storage just leaves the coach off */ }
  }

  function saveAssist() {
    const a = S.assist;
    try {
      localStorage.setItem(ASSIST_STORE, JSON.stringify({
        on: a.on, auto: a.auto, endpoint: a.endpoint, model: a.model, key: a.key,
      }));
    } catch (err) { /* the coach still works for this session */ }
  }

  function loadRes() {
    try {
      const raw = localStorage.getItem(RES_STORE);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!Array.isArray(saved.items)) return;
      S.res.items = saved.items
        .filter((it) => it && typeof it.name === "string" && it.name.trim())
        .map((it) => ({
          id: String(it.id || resId()),
          name: it.name,
          version: typeof it.version === "string" ? it.version : "",
          note: typeof it.note === "string" ? it.note : "",
        }));
    } catch (err) { /* a blocked storage just leaves the registry empty */ }
  }

  function saveRes() {
    try {
      localStorage.setItem(RES_STORE, JSON.stringify({ items: S.res.items }));
    } catch (err) { /* the registry still works for this session */ }
  }

  const resId = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const assistConfigured = () => !!(S.assist.endpoint && S.assist.model && S.assist.key);
  const assistReady = () => S.assist.on && assistConfigured();
  const assistItemsFor = (key) => (S.assist.on ? S.assist.items.filter((i) => i.field === key) : []);
  const assistItem = (id) => S.assist.items.find((i) => i.id === id);
  const assistOpen = () => S.assist.items.filter((i) => i.kind === "issue" && !i.ack && !i.adopted).length;
  const stamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");

  // The trace is the only thing the coach writes into the plan, and it sits
  // outside values/unset/deferred, so canonicalPlan() never sees it.
  function pushTrace(entry) {
    const plan = S.plan;
    plan.assist = plan.assist || {};
    if (!Array.isArray(plan.assist.trace)) plan.assist.trace = [];
    plan.assist.trace.push(entry);
  }

  function assistError(e = S.assist.error) {
    if (!e) return "";
    if (e === "bad_json") return t("assist_bad_json");
    if (e === "bad_shape") return t("assist_bad_shape");
    if (e === "empty") return t("assist_empty_reply");
    return `${t("assist_failed")} (${e})`;
  }

  // When a reply cannot be parsed, let the designer see what the model
  // actually said instead of guessing.
  const rawDetails = (raw) => raw
    ? `<details class="assist-raw"><summary>${esc(t("assist_raw"))}</summary><pre class="snippet light">${esc(raw)}</pre></details>`
    : "";

  function assistBarHtml() {
    const steps = stepsOf();
    const last = S.stepIndex === steps.length - 1;
    const off = !S.assist.on;
    const dis = S.assist.busy || locked() || !assistReady() ? " disabled" : "";
    const status = S.assist.busy ? t("assist_running")
      : S.assist.error ? assistError()
      : off ? t("assist_configured_off")
      : S.assist.at ? `${t("assist_last")}: ${S.assist.at} · ${S.assist.model} · ${
          S.assist.scope === "redteam" ? t("assist_scope_redteam")
          : S.assist.scope === "field" ? t("assist_scope_field")
          : S.assist.scope === "recommend" ? t("assist_scope_recommend") : t("assist_scope_step")}`
      : t("assist_not_blocking");
    return `<span class="tag assist-model">${esc(S.assist.model)}</span>
      ${off ? "" : `<button class="btn small" data-assist="run" data-mode="step"${dis}>${esc(t("assist_run_step"))}</button>
      <button class="btn small" data-assist="run" data-mode="recommend"${dis}>${esc(t("assist_run_recommend"))}</button>`}
      ${off || !last ? "" : `<button class="btn small" data-assist="run" data-mode="redteam"${dis}>${esc(t("assist_run_redteam"))}</button>`}
      <span class="assist-status">${esc(status)}</span>
      <button class="btn small ghost" data-open-tab="assist">${esc(t("tab_assist"))}</button>`;
  }

  async function runAssist(mode, fieldKey = null, { silent = false, stepNo = null } = {}) {
    if (!assistReady()) {
      if (!assistConfigured()) toast(t("assist_need_key"));
      assistSettings();
      return;
    }
    if (S.assist.busy || locked()) return;
    const steps = stepsOf();
    let no = stepNo;
    if (mode === "field") {
      const at = steps.findIndex((s) => s.fields.some((f) => f.key === fieldKey));
      if (at < 0) return;
      no = steps[at].no;
    } else if (no === null) {
      no = steps[S.stepIndex].no;
    }
    const req = assistRequest({ pattern: pattern(), plan: S.plan, stepNo: no, lang: S.lang, mode, fieldKey });
    S.assist.busy = true;
    S.assist.busyField = mode === "field" ? fieldKey : null;
    S.assist.error = "";
    S.assist.raw = "";
    S.assist.fieldError = null;
    if (mode === "field") { S.assist.fieldDone = null; refreshCard(fieldKey); }
    renderStepMeta();
    renderPanels();
    try {
      const res = await fetch(assistEndpoint(S.assist.endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${S.assist.key}` },
        body: JSON.stringify({
          model: S.assist.model,
          temperature: 0.2,
          max_tokens: 1200,
          messages: [{ role: "system", content: req.system }, { role: "user", content: req.user }],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const choice = data && data.choices && data.choices[0];
      const content = choice && choice.message ? choice.message.content : "";
      const out = parseAssist(content, pattern(), { mode, stepNo: no, fieldKey });
      if (out.error) {
        const raw = String(content || "").slice(0, 4000);
        if (mode === "field") S.assist.fieldError = { key: fieldKey, msg: out.error, raw };
        else { S.assist.error = out.error; S.assist.raw = raw; S.assist.items = []; }
      } else {
        if (mode === "field") {
          // A field call replaces only that field's earlier field remarks;
          // the step review and other fields keep theirs. Ids stay unique.
          const fresh = out.items.map((it) => ({ ...it, id: `F${++S.assist.seq}` }));
          S.assist.items = S.assist.items
            .filter((i) => !(i.mode === "field" && i.field === fieldKey)).concat(fresh);
          S.assist.fieldDone = { key: fieldKey, at: stamp() };
        } else {
          S.assist.items = out.items;
        }
        S.assist.at = new Date().toISOString().slice(0, 16).replace("T", " ");
        S.assist.scope = mode;
      }
    } catch (err) {
      const msg = String((err && err.message) || err);
      if (mode === "field") S.assist.fieldError = { key: fieldKey, msg };
      else { S.assist.error = msg; S.assist.items = []; }
    }
    S.assist.busy = false;
    S.assist.busyField = null;
    if (mode === "field") { refresh(); refreshCard(fieldKey); }
    else if (silent) refresh();
    else { refresh({ canvas: true }); showTab("assist"); }
  }

  function adoptItem(item) {
    if (locked() || !item || !item.suggestion) return;
    modal({
      title: t("assist_adopt_title"), hint: t("assist_adopt_hint"), placeholder: null,
      onConfirm: () => {
        setValue(item.field, item.suggestion);
        item.adopted = true;
        pushTrace(assistTrace(item, "adopt", {
          model: S.assist.model, at: stamp(), value: item.suggestion,
        }));
        refresh({ canvas: true });
        toast(t("assist_adopted"));
      },
    });
  }

  function ackItem(item) {
    if (locked() || !item) return;
    modal({
      title: t("assist_ack_title"), hint: t("assist_ack_hint"), placeholder: t("assist_ack_ph"),
      value: item.ack ? item.ack.reason : "", required: true,
      onConfirm: (reason) => {
        item.ack = { reason, at: stamp() };
        pushTrace(assistTrace(item, "ack", { model: S.assist.model, at: stamp(), reason }));
        refresh({ canvas: true });
      },
    });
  }

  function assistSettings() {
    const a = S.assist;
    const back = document.createElement("div");
    back.className = "modal-back";
    back.innerHTML =
      `<div class="modal" role="dialog" aria-modal="true">
         <h3>${esc(t("assist_title"))}</h3>
         <p>${esc(t("assist_intro"))}</p>
         <label class="assist-check"><input type="checkbox" id="assistOn"${a.on ? " checked" : ""}>
           <span>${esc(t("assist_enable"))}</span></label>
         <label class="assist-check"><input type="checkbox" id="assistAuto"${a.auto ? " checked" : ""}>
           <span>${esc(t("assist_auto"))}</span></label>
         <p class="assist-privacy">${esc(t("assist_auto_hint"))}</p>
         <label class="label">${esc(t("assist_endpoint"))}</label>
         <input type="text" id="assistEndpoint" value="${esc(a.endpoint)}">
         <p class="assist-privacy">${esc(t("assist_endpoint_hint"))}</p>
         <label class="label">${esc(t("assist_model"))}</label>
         <input type="text" id="assistModel" value="${esc(a.model)}">
         <label class="label">${esc(t("assist_key"))}</label>
         <input type="password" id="assistKey" value="${esc(a.key)}" placeholder="${esc(t("assist_key_ph"))}">
         <div class="assist-acts">
           <button class="btn small" data-act="test">${esc(t("assist_test"))}</button>
           <span class="assist-status" id="assistTestMsg"></span>
         </div>
         <p class="assist-privacy">${esc(t("assist_privacy"))}</p>
         <div class="modal-actions">
           <button class="btn" data-act="cancel">${esc(t("cancel"))}</button>
           <button class="btn primary" data-act="ok">${esc(t("confirm"))}</button>
         </div>
       </div>`;
    document.body.appendChild(back);
    const close = () => back.remove();
    // Only a press that STARTED on the backdrop dismisses. Selecting text in an
    // input and releasing outside it also fires a click on the backdrop.
    let pressedOnBack = false;
    back.addEventListener("pointerdown", (ev) => { pressedOnBack = ev.target === back; });
    back.addEventListener("click", (ev) => {
      if (ev.target === back && pressedOnBack) { close(); return; }
      const act = ev.target.dataset && ev.target.dataset.act;
      if (act === "cancel") close();
      if (act === "test") {
        const msg = back.querySelector("#assistTestMsg");
        const url = assistEndpoint(back.querySelector("#assistEndpoint").value);
        const model = back.querySelector("#assistModel").value.trim();
        const key = back.querySelector("#assistKey").value.trim();
        if (!url || !model || !key) { msg.textContent = t("assist_need_key"); return; }
        msg.textContent = t("assist_testing");
        // A one-token ping: it carries no plan content at all.
        fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, max_tokens: 1, messages: [{ role: "user", content: "ping" }] }),
        }).then((r) => {
          msg.textContent = r.ok ? t("assist_test_ok") : `${t("assist_test_fail")} (HTTP ${r.status})`;
        }).catch((err) => {
          msg.textContent = `${t("assist_test_fail")} (${String((err && err.message) || err)})`;
        });
        return;
      }
      if (act === "ok") {
        a.on = back.querySelector("#assistOn").checked;
        a.auto = back.querySelector("#assistAuto").checked;
        a.endpoint = back.querySelector("#assistEndpoint").value.trim();
        a.model = back.querySelector("#assistModel").value.trim();
        a.key = back.querySelector("#assistKey").value.trim();
        if (!a.on) { a.items = []; a.error = ""; a.raw = ""; a.at = null; a.fieldError = null; a.fieldDone = null; }
        saveAssist();
        close();
        refresh({ canvas: true });
        toast(t("assist_saved"));
      }
    });
    back.addEventListener("keydown", (ev) => { if (ev.key === "Escape") close(); });
  }

  function assistRow(it) {
    const f = fieldMap().get(it.field);
    const label = f ? p(f.label) : it.field;
    const canAct = !locked() && it.kind !== "confirm";
    const adopt = canAct && it.suggestion
      ? `<button class="btn small" data-assist-adopt="${esc(it.id)}"${it.adopted ? " disabled" : ""}>${esc(t("assist_adopt"))}</button>` : "";
    const ack = canAct && it.kind === "issue"
      ? `<button class="btn small" data-assist-ack="${esc(it.id)}">${esc(it.ack ? t("assist_ack_short") : t("assist_ack"))}</button>` : "";
    const done = it.adopted ? t("assist_adopted") : it.ack ? t("assist_ack_short") : "";
    const verdict = `<p>${esc(it.text)}</p>
      ${it.ack ? `<div class="reason-line">${esc(t("assist_ack_short"))}: ${esc(it.ack.reason)}</div>` : ""}
      ${ack ? `<div class="assist-acts">${ack}</div>` : ""}`;
    // With a reference rewrite the remark reads side by side: verdict left,
    // reference right. Without one it stays a single column.
    // A select recommendation shows the option's label next to its value, so
    // the designer adopts a decision, not a bare token.
    const opt = f && f.widget === "select" && it.suggestion
      ? (f.options || []).find((o) => o.value === it.suggestion) : null;
    const refText = opt ? `${it.suggestion} — ${p(opt.label)}` : it.suggestion;
    const body = it.suggestion
      ? `<div class="assist-cols">
          <div class="assist-col verdict"><span class="assist-col-label">${esc(t("assist_verdict"))}</span>${verdict}</div>
          <div class="assist-col ref"><span class="assist-col-label">${esc(t("assist_ref"))}</span>
            <pre class="snippet light">${esc(refText)}</pre>
            ${adopt ? `<div class="assist-acts">${adopt}</div>` : ""}
          </div>
        </div>`
      : verdict;
    return `<div class="assist-item ${it.kind}">
      <div class="assist-top">
        <span class="pill ${it.kind === "issue" ? "warn" : it.kind === "confirm" ? "ok" : ""}">${esc(it.kind === "confirm" ? t("assist_confirm_tag") : it.kind)}</span>
        <button class="assist-field" data-jump="${esc(it.field)}">${esc(label)}</button>
        ${done ? `<span class="assist-done">${esc(done)}</span>` : ""}
      </div>
      ${body}
    </div>`;
  }

  function renderAssist() {
    const a = S.assist;
    const trace = assistTraceOf(S.plan);
    let html = `<h4>${esc(t("assist_title"))}</h4>
      <p class="assist-intro">${esc(t("assist_intro"))}</p>`;
    if (!a.on) {
      html += `<p class="assist-intro">${esc(t("assist_off_hint"))}</p>
        <button class="btn small" data-assist="settings">${esc(t("assist_settings"))}</button>`;
    } else {
      const dis = a.busy || locked() || !assistReady() ? " disabled" : "";
      html += `<div class="assist-meta">${esc(a.model)} · ${esc(assistEndpoint(a.endpoint))}
          <button class="btn small ghost" data-assist="settings">${esc(t("assist_settings"))}</button>
        </div>
        <div class="assist-acts">
          <button class="btn small" data-assist="run" data-mode="step"${dis}>${esc(t("assist_run_step"))}</button>
          <button class="btn small" data-assist="run" data-mode="recommend"${dis}>${esc(t("assist_run_recommend"))}</button>
          <button class="btn small" data-assist="run" data-mode="redteam"${dis}>${esc(t("assist_run_redteam"))}</button>
          ${a.items.length ? `<button class="btn small ghost" data-assist="clear">${esc(t("assist_clear"))}</button>` : ""}
        </div>
        <p class="assist-privacy">${esc(locked() ? t("assist_locked") : t("assist_not_blocking"))}</p>`;
      if (a.busy) html += `<p class="assist-intro">${esc(t("assist_running"))}</p>`;
      if (a.error) html += `<div class="check-row error"><span class="dot"></span>
        <div class="body"><p>${esc(assistError())}</p>${rawDetails(a.raw)}</div></div>`;
      if (!a.busy && !a.error) {
        html += a.items.length ? a.items.map(assistRow).join("")
          : `<p class="assist-intro">${esc(a.at ? t("assist_empty") : t("assist_none"))}</p>`;
      }
    }
    html += `<details class="assist-brief"><summary>${esc(t("assist_brief"))}</summary>
      <p class="assist-intro">${esc(t("assist_brief_hint"))}</p>
      <pre class="snippet light">${esc(sopBrief(S.lang, stepsOf()[S.stepIndex].no, "step"))}</pre>
    </details>`;
    html += `<h4>${esc(t("assist_trace"))}</h4>`;
    html += trace.length ? trace.slice().reverse().map((e) =>
      `<div class="assist-trace">
         <div class="meta">${esc(e.at)} · ${esc(e.model)} · ${esc(e.action)} · ${esc(e.field)}</div>
         <p>${esc(e.action === "ack" ? e.reason : e.value)}</p>
       </div>`).join("")
      : `<p class="assist-intro">${esc(t("assist_trace_none"))}</p>`;
    $("panel-assist").innerHTML = html;
  }

  // ---------------------------------------------------------------- chrome

  let toastTimer = null;
  function toast(text) {
    const box = $("toast");
    box.textContent = text;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 2800);
  }

  function modal({ title, hint, placeholder, value = "", required = false, onConfirm }) {
    const back = document.createElement("div");
    back.className = "modal-back";
    back.innerHTML =
      `<div class="modal" role="dialog" aria-modal="true">
         <h3>${esc(title)}</h3>
         <p>${esc(hint)}</p>
         ${placeholder === null ? "" :
           `<label class="label">${esc(t("why"))}</label>
            <textarea placeholder="${esc(placeholder)}">${esc(value)}</textarea>`}
         <div class="modal-actions">
           <button class="btn" data-act="cancel">${esc(t("cancel"))}</button>
           <button class="btn primary" data-act="ok">${esc(t("confirm"))}</button>
         </div>
       </div>`;
    document.body.appendChild(back);
    const area = back.querySelector("textarea");
    if (area) area.focus();
    const close = () => back.remove();
    let pressedOnBack = false;
    back.addEventListener("pointerdown", (ev) => { pressedOnBack = ev.target === back; });
    back.addEventListener("click", (ev) => {
      if (ev.target === back && pressedOnBack) close();
      const act = ev.target.dataset && ev.target.dataset.act;
      if (act === "cancel") close();
      if (act === "ok") {
        const text = area ? area.value.trim() : "";
        if (required && !text) { toast(t("reason_required")); area.focus(); return; }
        close();
        onConfirm(text);
      }
    });
    back.addEventListener("keydown", (ev) => { if (ev.key === "Escape") close(); });
  }

  function applyI18n() {
    document.documentElement.lang = S.lang;
    document.title = t("page_title");
    for (const node of document.querySelectorAll("[data-i18n]")) {
      node.textContent = t(node.dataset.i18n);
    }
    for (const node of document.querySelectorAll("[data-i18n-ph]")) {
      node.placeholder = t(node.dataset.i18nPh);
    }
    $("langBtn").textContent = S.lang === "zh" ? "EN" : "中文";
  }

  // ---------------------------------------------------------------- canvas

  function issuesFor(key) {
    return S.checks.filter((c) => !c.passed && c.field === key);
  }

  function cardClass(key) {
    const st = stateOf(key);
    const issues = issuesFor(key);
    const cls = ["card"];
    if (st === "unset") cls.push("unset");
    if (st === "deferred") cls.push("deferred");
    if (issues.some((c) => c.level === "error")) cls.push("has-error");
    else if (issues.length) cls.push("flagged");
    return cls.join(" ");
  }

  function footHtml(key) {
    const plan = S.plan;
    const st = stateOf(key);
    const parts = [];
    if (st === "unset") {
      parts.push(`<div class="reason-line">${esc(t("unset"))}: ${esc((plan.unset_reasons || {})[key] || "")}</div>`);
    } else if (st === "deferred") {
      parts.push(`<div class="reason-line">${esc(t("defer"))}: ${esc(plan.deferred[key])}</div>`);
    }
    const issues = issuesFor(key);
    if (issues.length) {
      const rows = issues.map((c) =>
        `<div class="issue ${c.level === "error" ? "error" : "warn"}">
           <span class="tag">${esc(c.id)}</span><span>${esc(p(c.message))}</span>
         </div>`).join("");
      parts.push(`<div class="issues">${rows}</div>`);
    }
    const notes = assistItemsFor(key);
    const tag = `<span class="tag">${esc(t("assist_note_tag"))}</span>`;
    if (S.assist.busyField === key) {
      parts.push(`<div class="assist-notes"><div class="assist-note">${tag}<span>${esc(t("assist_running"))}</span></div></div>`);
    }
    const fe = S.assist.fieldError;
    if (fe && fe.key === key) {
      parts.push(`<div class="assist-notes"><div class="assist-note issue">${tag}<span>${esc(assistError(fe.msg))}</span></div>${rawDetails(fe.raw)}</div>`);
    }
    if (notes.length) {
      // Field-scoped remarks and step recommendations carry their actions
      // right here; step-review remarks stay read-only notes handled in the
      // coach panel.
      parts.push(`<div class="assist-notes">${notes.map((n) => n.mode === "field" || n.mode === "recommend" ? assistRow(n) :
        `<div class="assist-note ${n.kind}">
           ${tag}<span>${esc(n.text)}</span>
           ${n.adopted ? `<span class="assist-done">${esc(t("assist_adopted"))}</span>`
             : n.ack ? `<span class="assist-done">${esc(t("assist_ack_short"))}</span>` : ""}
         </div>`).join("")}</div>`);
    } else if (S.assist.fieldDone && S.assist.fieldDone.key === key && !(fe && fe.key === key)) {
      parts.push(`<div class="assist-notes"><div class="assist-note">${tag}<span>${esc(t("assist_field_ok"))}</span></div></div>`);
    }
    return parts.join("");
  }

  function inputHtml(f) {
    const key = f.key;
    const st = stateOf(key);
    const value = S.plan.values[key];
    const dis = locked() || st === "unset" || st === "deferred" ? " disabled" : "";
    const ph = esc(p(f.placeholder));
    if (f.widget === "textarea") {
      return `<textarea data-key="${esc(key)}" placeholder="${ph}"${dis}>${esc(value ?? "")}</textarea>`;
    }
    if (f.widget === "number") {
      return `<input type="number" step="any" data-key="${esc(key)}" placeholder="${ph}"
        value="${value === undefined ? "" : esc(value)}"${dis}>`;
    }
    if (f.widget === "select") {
      const opts = (f.options || []).map((o) =>
        `<option value="${esc(o.value)}"${value === o.value ? " selected" : ""}>${esc(p(o.label))}</option>`).join("");
      return `<select data-key="${esc(key)}"${dis}>
        <option value="">— ${esc(t("undecided"))} —</option>${opts}</select>`;
    }
    if (f.widget === "multi") {
      const chosen = Array.isArray(value) ? value : [];
      const opts = (f.options || []).map((o) =>
        `<button class="opt" data-multi="${esc(key)}" data-value="${esc(o.value)}"
          aria-pressed="${chosen.includes(o.value)}"${dis}>${esc(p(o.label))}</button>`).join("");
      return `<div class="opts">${opts}</div>`;
    }
    // Suggestions are an open set: a datalist offers common choices but any
    // text stays valid. The list is pattern metadata, never plan content.
    const sug = Array.isArray(f.suggestions) && f.suggestions.length ? f.suggestions : null;
    const list = sug ? ` list="dl-${esc(key)}"` : "";
    const dl = sug ? `<datalist id="dl-${esc(key)}">${sug.map((s) => `<option value="${esc(s)}"></option>`).join("")}</datalist>` : "";
    return `<input type="text" data-key="${esc(key)}" placeholder="${ph}"
      value="${esc(value ?? "")}"${list}${dis}>${dl}`;
  }

  // The "?" popover: what this input expects, assembled only from the
  // pattern's own metadata (help / placeholder / options / why / paper).
  function helpHtml(f) {
    const open = S.helpOpen.has(f.key);
    const rows = [`<div class="help-row"><b>${esc(t("help_expect"))}</b>${esc(p(f.help || f.why))}</div>`];
    if (f.placeholder) rows.push(`<div class="help-row"><b>${esc(t("help_example"))}</b>${esc(p(f.placeholder))}</div>`);
    if (f.options) rows.push(`<div class="help-row"><b>${esc(t("help_options"))}</b>${
      f.options.map((o) => `${esc(o.value)} · ${esc(p(o.label))}`).join("; ")}</div>`);
    if (f.suggestions) rows.push(`<div class="help-row"><b>${esc(t("help_suggestions"))}</b>${
      f.suggestions.map((s) => esc(s)).join("; ")}</div>`);
    if (f.default_hint) rows.push(`<div class="help-row"><b>${esc(t("hint_ref"))}</b>${esc(p(f.default_hint))}</div>`);
    if (f.help) rows.push(`<div class="help-row"><b>${esc(t("why"))}</b>${esc(p(f.why))}</div>`);
    if (f.paper) rows.push(`<div class="help-row"><b>${esc(t("paper"))}</b>${esc(f.paper)}</div>`);
    return `<div class="field-help" data-helppanel="${esc(f.key)}"${open ? "" : " hidden"}>${rows.join("")}</div>`;
  }

  function cardHtml(f) {
    const key = f.key;
    const st = stateOf(key);
    const ro = locked() ? " disabled" : "";
    // Always offered: fill, click, get a verdict. If the coach is not set up
    // yet, runAssist() opens the settings instead of failing silently.
    const coach = !locked()
      ? `<button class="icon-btn assist-ask" data-assist="field" data-key="${esc(key)}"
           title="${esc(t("assist_field_btn_title"))}"${S.assist.busy ? " disabled" : ""}>${esc(t("assist_btn"))}</button>` : "";
    const tools =
      `<div class="card-tools">
         ${coach}
         <button class="icon-btn" data-act="unset" data-key="${esc(key)}"
           aria-pressed="${st === "unset"}"${ro}>${esc(t("unset"))}</button>
         <button class="icon-btn" data-act="defer" data-key="${esc(key)}"
           aria-pressed="${st === "deferred"}"${ro}>${esc(t("defer"))}</button>
         <button class="icon-btn" data-act="clear" data-key="${esc(key)}"${ro}>${esc(t("clear"))}</button>
       </div>`;
    return `<div class="${cardClass(key)}" data-card="${esc(key)}" id="field-${esc(key)}">
      <div class="card-top">
        <label class="field-label">${esc(p(f.label))}${f.unit ? ` (${esc(f.unit)})` : ""}${f.required ? '<span class="req">*</span>' : ""}<button class="help-btn" data-help="${esc(key)}"
          title="${esc(t("help_btn_title"))}" aria-expanded="${S.helpOpen.has(key)}" aria-label="${esc(t("help_btn_title"))}">?</button></label>
        ${tools}
      </div>
      ${helpHtml(f)}
      <div class="field-input">${inputHtml(f)}</div>
      <div class="card-foot" data-foot="${esc(key)}">${footHtml(key)}</div>
    </div>`;
  }

  // What this step consumes (the method's input, plus what earlier steps
  // actually decided) and what it must produce (this step's own fields).
  function stepIoHtml(steps) {
    const i = S.stepIndex;
    const step = steps[i];
    const io = stepIO(i);
    const earlier = steps.slice(0, i).flatMap((s) => s.fields)
      .filter((f) => ["value", "unset"].includes(stateOf(f.key)));
    const inRows = [`<div class="io-line static">${esc(io.in)}</div>`];
    if (i > 0) {
      inRows.push(earlier.length
        ? earlier.map((f) => `<div class="io-line" data-jump="${esc(f.key)}">
            <span class="io-key">${esc(p(f.label))}</span>
            <span class="io-val">${esc(clip(valueText(f)))}</span></div>`).join("")
        : `<div class="io-line static muted">${esc(t("nothing_yet"))}</div>`);
    }
    const outRows = step.fields.map((f) =>
      `<div class="io-line ${stateOf(f.key)}" data-jump="${esc(f.key)}">
         <span class="io-key">${esc(p(f.label))}${f.required ? '<span class="req">*</span>' : ""}</span>
         <span class="io-val">${esc(clip(valueText(f), 48))}</span>
       </div>`).join("");
    return `<div class="io-card"><h4>${esc(t("inputs"))}</h4>${inRows.join("")}</div>
      <div class="io-card"><h4>${esc(t("outputs"))}
        <span class="io-tick">${step.done}/${step.req.length}</span></h4>${outRows}</div>`;
  }

  function stepStateHtml(step) {
    // A status caption, not a control: no border, no box, so it can never be
    // mistaken for an input field.
    const bits = [step.open
      ? `<span class="state-line warn">${esc(t("open_required", { n: step.open }))}</span>`
      : `<span class="state-line ok">${esc(t("step_ready"))}</span>`];
    if (step.deferred) bits.push(`<span class="state-line err">${step.deferred} ${esc(t("defer"))}</span>`);
    return bits.join("");
  }

  function reviewHtml(steps) {
    const rows = steps.map((s, i) =>
      `<div class="review-row ${s.deferred ? "blocked" : s.open ? "open" : "done"}">
         <span class="rv-no">${s.no}</span>
         <span class="rv-title">${esc(s.title)}</span>
         <span class="rv-tick">${s.done}/${s.req.length}</span>
         <button class="btn small" data-goto="${i}">${esc(t("go_step", { n: i + 1 }))}</button>
       </div>`).join("");
    const ready = S.problems.length
      ? `<span class="pill err">${S.problems.length} ${esc(t("blocking"))}</span>`
      : `<span class="pill ok">${esc(t("ready_to_lock"))}</span>`;
    const open = S.assist.on ? assistOpen() : 0;
    const coach = open
      ? `<span class="pill">${esc(t("assist_open_issues", { n: open }))}</span>` : "";
    return `<div class="block-head"><h3>${esc(t("review"))}</h3>${ready}${coach}</div>
      <p class="review-hint">${esc(t("review_hint"))}${open ? " " + esc(t("assist_not_blocking")) : ""}</p>
      ${rows}
      <div class="review-actions">
        <button class="btn small" data-open-tab="artifacts">${esc(t("tab_artifacts"))}</button>
        <button class="btn small" data-open-tab="verify">${esc(t("tab_verify"))}</button>
        ${S.assist.on ? `<button class="btn small" data-open-tab="assist">${esc(t("tab_assist"))}</button>` : ""}
      </div>
      <details class="full-plan" id="fullPlan"${S.fullPlanOpen ? " open" : ""}>
        <summary>${esc(t("full_plan"))}</summary>
        <p class="review-hint">${esc(t("full_plan_hint"))}</p>
        <div class="md-bar">
          <button class="btn small" id="dlPlanBtn">${esc(t("dl_plan"))}</button>
        </div>
        <div class="md">${renderMd(markdown(S.plan, pattern(), S.checks, S.lang))}</div>
      </details>`;
  }

  // ------------------------------------------------------ resource reference

  // Two read-only reference layers beside the resources field: the pattern's
  // public catalog and the designer's own registry. Both only fill the name
  // skeleton into the input — the version pin and the reuse/extend/build
  // decision are still made by the designer, and neither layer is plan data.
  const resFillBlocked = (cat) =>
    locked() || ["unset", "deferred"].includes(stateOf(cat.field));

  function catalogHtml(cat) {
    const dis = resFillBlocked(cat) ? " disabled" : "";
    const rows = cat.entries.map((e, i) =>
      `<div class="res-entry">
         <div class="res-entry-head">
           <b>${esc(p(e.name))}</b>
           <button class="btn small" data-cat="${i}"${dis}>${esc(t("res_fill"))}</button>
         </div>
         <div class="res-line"><b>${esc(t("res_version"))}</b>${esc(p(e.version))}</div>
         <div class="res-line"><b>${esc(t("res_provides"))}</b>${esc(p(e.provides))}</div>
         <div class="res-line gap"><b>${esc(t("res_gap"))}</b>${esc(p(e.gap))}</div>
       </div>`).join("");
    return `<div class="res-catalog">
      <h4>${esc(t("res_catalog"))}</h4>
      <p class="res-note">${esc(p(cat.note))}</p>
      ${rows}
    </div>`;
  }

  function myResHtml(cat) {
    const dis = resFillBlocked(cat) ? " disabled" : "";
    const r = S.res;
    const form = r.editing !== null
      ? `<div class="res-form">
           <input type="text" data-reskey="name" placeholder="${esc(t("res_name_ph"))}" value="${esc(r.draft.name)}">
           <input type="text" data-reskey="version" placeholder="${esc(t("res_ver_ph"))}" value="${esc(r.draft.version)}">
           <input type="text" data-reskey="note" placeholder="${esc(t("res_note_ph"))}" value="${esc(r.draft.note)}">
           <div class="res-form-actions">
             <button class="btn small primary" data-res="save">${esc(t("confirm"))}</button>
             <button class="btn small" data-res="cancel">${esc(t("cancel"))}</button>
           </div>
         </div>`
      : "";
    const rows = r.items.map((it) =>
      `<div class="res-entry mine">
         <div class="res-entry-head">
           <b>${esc(it.name)}</b>
           ${it.version ? `<span class="res-ver">${esc(it.version)}</span>` : ""}
           <span class="res-entry-tools">
             <button class="btn small" data-res="fill" data-id="${esc(it.id)}"${dis}>${esc(t("res_fill"))}</button>
             <button class="btn small ghost" data-res="edit" data-id="${esc(it.id)}">${esc(t("res_edit"))}</button>
             <button class="btn small ghost" data-res="del" data-id="${esc(it.id)}">${esc(t("res_del"))}</button>
           </span>
         </div>
         ${it.note ? `<div class="res-line">${esc(it.note)}</div>` : ""}
       </div>`).join("");
    return `<div class="res-mine">
      <div class="res-mine-head">
        <h4>${esc(t("res_mine"))}</h4>
        <button class="btn small" data-res="add">${esc(t("res_add"))}</button>
      </div>
      <p class="res-note">${esc(t("res_mine_hint"))}</p>
      ${form}
      ${rows || (r.editing === null ? `<p class="res-note muted">${esc(t("res_empty"))}</p>` : "")}
    </div>`;
  }

  // Registry CRUD is browser-level: it stays available even on a locked plan.
  // Only "fill" writes into the plan, through the same setValue as typing.
  function handleRes(act, id) {
    const r = S.res;
    const cat = pattern().resource_catalog;
    if (act === "add") {
      r.editing = "new";
      r.draft = { name: "", version: "", note: "" };
    } else if (act === "edit") {
      const it = r.items.find((x) => x.id === id);
      if (!it) return;
      r.editing = id;
      r.draft = { name: it.name, version: it.version, note: it.note };
    } else if (act === "del") {
      r.items = r.items.filter((x) => x.id !== id);
      if (r.editing === id) r.editing = null;
      saveRes();
    } else if (act === "cancel") {
      r.editing = null;
    } else if (act === "save") {
      const name = r.draft.name.trim();
      if (!name) { toast(t("res_name_required")); return; }
      const entry = { name, version: r.draft.version.trim(), note: r.draft.note.trim() };
      if (r.editing === "new") r.items.push(Object.assign({ id: resId() }, entry));
      else {
        const it = r.items.find((x) => x.id === r.editing);
        if (it) Object.assign(it, entry);
      }
      r.editing = null;
      saveRes();
    } else if (act === "fill") {
      if (!cat || resFillBlocked(cat)) return;
      const it = r.items.find((x) => x.id === id);
      if (!it) return;
      setValue(cat.field, it.version ? `${it.name} @ ${it.version}` : it.name);
    }
    refresh({ canvas: true });
  }

  function renderCanvas() {
    const pat = pattern();
    const plan = S.plan;
    const steps = stepsOf();
    S.stepIndex = Math.max(0, Math.min(S.stepIndex, steps.length - 1));
    const step = steps[S.stepIndex];
    const last = S.stepIndex === steps.length - 1;
    const drift = plan.pattern.version !== pat.version;
    const pills = [
      `<span class="pill">${esc(pat.id)} @ ${esc(pat.version)}</span>`,
      plan.locked
        ? `<span class="pill ok">${esc(t("locked"))} · ${esc(plan.locked.hash.slice(0, 12))}…</span>`
        : `<span class="pill">${esc(t("draft"))}</span>`,
      drift ? `<span class="pill warn">${esc(t("version_drift"))} (${esc(plan.pattern.version)})</span>` : "",
    ].join("");
    const head = `<div class="step-head">
      <div class="step-kicker">
        <span class="step-of">${esc(t("step_of", { n: S.stepIndex + 1, m: steps.length }))}</span>
        ${pills}
      </div>
      <h2>${esc(step.title)}</h2>
      ${S.stepIndex === 0 ? `<p class="step-summary">${esc(p(pat.title))} — ${esc(p(pat.summary))}</p>` : ""}
      <div class="io-grid" id="stepIo">${stepIoHtml(steps)}</div>
      <div class="step-state" id="stepState">${stepStateHtml(step)}</div>
      ${S.assist.on || assistConfigured() ? `<div class="assist-bar" id="assistBar">${assistBarHtml()}</div>` : ""}
    </div>`;
    const cat = pat.resource_catalog;
    const body = step.blocks.map((b) => {
      const ref = cat && b.fields.some((f) => f.key === cat.field)
        ? catalogHtml(cat) + myResHtml(cat) : "";
      return `<section class="block" id="step-${esc(b.id)}">
         ${step.blocks.length > 1 ? `<div class="block-head"><h3>${esc(p(b.title))}</h3></div>` : ""}
         ${ref}
         ${b.fields.map(cardHtml).join("")}
       </section>`;
    }).join("");
    const review = last ? `<section class="review" id="stepReview">${reviewHtml(steps)}</section>` : "";
    $("canvas").innerHTML = head + body + review;
  }

  // Live updates that must not re-render the field cards (focus would be lost).
  function renderStepMeta() {
    const steps = stepsOf();
    const step = steps[S.stepIndex];
    if (!step) return;
    const io = $("stepIo");
    if (io) io.innerHTML = stepIoHtml(steps);
    const st = $("stepState");
    if (st) st.innerHTML = stepStateHtml(step);
    const rv = $("stepReview");
    if (rv) rv.innerHTML = reviewHtml(steps);
    const ab = $("assistBar");
    if (ab) ab.innerHTML = assistBarHtml();
  }

  function refreshCard(key) {
    const card = document.querySelector(`[data-card="${key}"]`);
    if (!card) return;
    card.className = cardClass(key);
    const foot = card.querySelector("[data-foot]");
    foot.innerHTML = footHtml(key);
    const ask = card.querySelector("[data-assist='field']");
    if (ask) ask.disabled = S.assist.busy;
  }

  // --------------------------------------------------------------- flow bar

  // Always on screen: one node per step, each showing what it takes in, what
  // it produces and how far along it is. Clicking a node jumps to that step.
  function renderFlow() {
    const steps = stepsOf();
    $("flowSteps").innerHTML = steps.map((s, i) => {
      const cls = ["flow-step"];
      if (i === S.stepIndex) cls.push("current");
      if (s.deferred) cls.push("blocked");
      else if (!s.open) cls.push("done");
      else if (s.done) cls.push("partial");
      const io = stepIO(i);
      return `<li class="${cls.join(" ")}">
        <button class="flow-node" data-goto="${i}"${i === S.stepIndex ? ' aria-current="step"' : ""}>
          <span class="flow-top">
            <span class="flow-no">${s.no}</span>
            <span class="flow-title">${esc(s.title)}</span>
            <span class="flow-tick">${s.done}/${s.req.length}</span>
          </span>
          <span class="flow-io"><b>${esc(t("io_in"))}</b> ${esc(io.in)}</span>
          <span class="flow-io"><b>${esc(t("io_out"))}</b> ${esc(io.out)}</span>
        </button>
      </li>`;
    }).join("");
  }

  function goto(i) {
    const steps = stepsOf();
    S.stepIndex = Math.max(0, Math.min(i, steps.length - 1));
    renderFlow();
    renderCanvas();
    renderBottom();
    $("canvas").scrollTop = 0;
    persist();
  }

  function renderStatus() {
    if (document.activeElement !== $("planNote")) $("planNote").value = S.plan.note || "";
    $("planNote").disabled = locked();
    $("lockBtn").disabled = locked() || S.problems.length > 0;
    $("lockBtn").textContent = locked() ? t("locked") : t("lock");
    $("v2Btn").textContent = t("v2");
    $("assistBtn").setAttribute("aria-pressed", String(S.assist.on));
    // The coach tab only exists once the designer has set the coach up.
    const showAssist = S.assist.on || assistConfigured();
    document.querySelector('.tab[data-panel="assist"]').hidden = !showAssist;
    if (!showAssist && S.tab === "assist") showTab("checks");
  }

  function renderBottom() {
    const done = completeness(S.plan, pattern());
    const s = summarize(S.checks);
    const risks = Object.keys(S.plan.deferred || {}).length;
    const pctDone = done.total ? Math.round((100 * done.filled) / done.total) : 0;
    const bits = [
      `<span class="count">${done.filled}/${done.total} ${esc(t("required"))}</span>`,
      `<span class="bar"><i style="width:${pctDone}%"></i></span>`,
      `<span class="sep">|</span>`,
      `<span class="count">${s.passed}/${s.total} ${esc(t("checks_passed"))}</span>`,
    ];
    if (s.errors) bits.push(`<span class="pill err">${s.errors} error</span>`);
    if (s.warnings) bits.push(`<span class="pill warn">${s.warnings} warn</span>`);
    if (risks) bits.push(`<span class="pill warn">${risks} ${esc(t("risks"))}</span>`);
    if (S.problems.length) bits.push(`<span class="pill err">${S.problems.length} ${esc(t("blocking"))}</span>`);
    $("bottomSummary").innerHTML = bits.join("");

    // Guided navigation: export and lock belong to the last step.
    const steps = stepsOf();
    const last = S.stepIndex >= steps.length - 1;
    $("backBtn").disabled = S.stepIndex === 0;
    $("backBtn").textContent = t("back");
    $("nextBtn").hidden = last;
    if (!last) $("nextBtn").textContent = `${t("next")} · ${steps[S.stepIndex + 1].title}`;
    $("exportBtn").hidden = !last;
    $("lockBtn").hidden = !last && !locked();
    $("v2Btn").hidden = !last || !locked();
  }

  // ---------------------------------------------------------------- panels

  function checkRow(c) {
    const cls = c.passed ? "ok" : c.level === "error" ? "error" : "warn";
    const meta = [c.id, c.field, c.paper].filter(Boolean).join(" · ");
    return `<div class="check-row ${cls}" data-jump="${esc(c.field || "")}">
      <span class="dot"></span>
      <div class="body"><p>${esc(p(c.message))}</p><div class="meta">${esc(meta)}</div></div>
    </div>`;
  }

  function renderChecks() {
    const failing = S.checks.filter((c) => !c.passed);
    const passing = S.checks.filter((c) => c.passed);
    let html = "";
    if (S.problems.length) {
      html += `<h4>${esc(t("blocking"))}</h4>`;
      html += S.problems.map((pr) => {
        const label = pr.label ? p(pr.label) : pr.key;
        const msg = pr.problem === "missing" ? t("req_missing")
          : pr.problem === "unsure" ? t("req_unsure") : t("orphan");
        return `<div class="check-row error" data-jump="${esc(pr.key)}">
          <span class="dot"></span>
          <div class="body"><p>${esc(label)} — ${esc(msg)}</p>
          <div class="meta">${esc(pr.key)}${pr.reason ? " · " + esc(pr.reason) : ""}</div></div>
        </div>`;
      }).join("");
    }
    html += `<h4>${esc(t("tab_checks"))}</h4>`;
    html += failing.length ? failing.map(checkRow).join("")
      : `<div class="check-row ok"><span class="dot"></span><div class="body"><p>${esc(t("no_issues"))}</p></div></div>`;
    if (passing.length) {
      html += `<details><summary class="check-row ok" style="list-style:none">
        <span class="dot"></span><div class="body"><p>${esc(t("passed_group"))} (${passing.length})</p></div>
      </summary>${passing.map(checkRow).join("")}</details>`;
    }
    $("panel-checks").innerHTML = html;
  }

  function artifacts() {
    const plan = S.plan;
    const pat = pattern();
    const base = slug(plan);
    return [
      { name: `${base}.plan.json`, desc: "plan", text: pyJson(plan) + "\n" },
      { name: "EVAL_PLAN.md", desc: "doc", text: markdown(plan, pat, S.checks, S.lang) },
      { name: "log_schema.json", desc: "schema", text: pyJson(logSchema(plan, pat, S.lang)) + "\n" },
      { name: "episodes.example.jsonl", desc: "example",
        text: exampleRows(plan, pat).map((r) => JSON.stringify(r)).join("\n") + "\n" },
      { name: "checks.json", desc: "checks", text: pyJson(checksJson(plan, pat, S.checks)) + "\n" },
    ];
  }

  const ART_DESC = {
    zh: { plan: "方案本体，可再次导入", doc: "可评审的设计文档", schema: "运行方必须输出的字段契约",
          example: "两行骨架样例，照着填", checks: "规则结果，可进 CI 或做 diff" },
    en: { plan: "The plan itself, re-importable", doc: "The reviewable design document",
          schema: "The field contract a runner must satisfy", example: "Two skeleton rows to copy",
          checks: "Rule outcomes for CI or a diff" },
  };

  // ------------------------------------------------------- rendered plan

  // Render exactly the markdown subset markdown() emits: headings, tables,
  // lists, blockquotes, fenced code, inline code/bold/italic. Every line is
  // escaped first, so only the markers we generate become markup.
  function renderMd(md) {
    const inline = (s) => esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");
    const out = [];
    let list = false, table = false, code = false;
    const closeList = () => { if (list) { out.push("</ul>"); list = false; } };
    const closeTable = () => { if (table) { out.push("</tbody></table>"); table = false; } };
    for (const line of md.split("\n")) {
      if (code) {
        if (line.startsWith("```")) { out.push("</code></pre>"); code = false; }
        else out.push(esc(line) + "\n");
        continue;
      }
      if (line.startsWith("```")) {
        closeList(); closeTable();
        out.push('<pre class="md-code"><code>'); code = true; continue;
      }
      if (line.startsWith("|")) {
        closeList();
        const cells = line.slice(1, line.endsWith("|") ? -1 : undefined).split("|").map((c) => c.trim());
        if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
        if (!table) {
          table = true;
          out.push("<table><thead><tr>" + cells.map((c) => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>");
        } else {
          out.push("<tr>" + cells.map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>");
        }
        continue;
      }
      closeTable();
      const h = /^(#{1,3}) (.*)$/.exec(line);
      if (h) { closeList(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); continue; }
      if (line.startsWith("> ")) { closeList(); out.push(`<blockquote>${inline(line.slice(2))}</blockquote>`); continue; }
      if (line.startsWith("- ")) {
        if (!list) { out.push("<ul>"); list = true; }
        out.push(`<li>${inline(line.slice(2))}</li>`); continue;
      }
      closeList();
      if (line.trim()) out.push(`<p>${inline(line)}</p>`);
    }
    closeList(); closeTable();
    if (code) out.push("</code></pre>");
    return out.join("");
  }

  function renderArtifacts() {
    const list = artifacts();
    const desc = ART_DESC[S.lang] || ART_DESC.zh;
    const rows = list.map((a, i) =>
      `<div class="artifact-row">
         <div><div class="name">${esc(a.name)}</div><div class="desc">${esc(desc[a.desc])}</div></div>
         <button class="btn small" data-art="${i}">${esc(t("download"))}</button>
       </div>`).join("");
    $("panel-artifacts").innerHTML =
      `<h4>${esc(t("tab_artifacts"))}</h4>
       <p style="font-size:12px;color:var(--ink-3);margin:0 0 8px">${esc(t("artifacts_hint"))}</p>
       ${rows}
       <details><summary>${esc(t("preview"))} · EVAL_PLAN.md</summary>
       <div class="md">${renderMd(list[1].text)}</div></details>
       <details><summary>${esc(t("preview"))} · log_schema.json</summary>
       <pre class="snippet light">${esc(list[2].text)}</pre></details>`;
  }

  function metricValue(m) {
    if (m.value === null || m.value === undefined) return { text: t("na"), na: true };
    if (typeof m.value === "object") return { text: `${Object.keys(m.value).length} ×`, na: false };
    const unit = m.unit === "%" ? "%" : m.unit ? " " + m.unit : "";
    return { text: `${m.value}${unit}`, na: false };
  }

  function renderVerify() {
    const panel = $("panel-verify");
    const head = `<h4>${esc(t("tab_verify"))}</h4>
      <label class="dropzone" id="dropzone">
        <span>${esc(S.log ? t("drop_again") : t("drop"))}</span>
        <input type="file" id="logFile" accept=".jsonl,.json,.txt,application/x-ndjson">
      </label>`;
    if (!S.log) {
      panel.innerHTML = head + `<p style="font-size:12px;color:var(--ink-3)">${esc(t("no_log"))}</p>`;
      wireDropzone();
      return;
    }
    if (S.log.error) {
      panel.innerHTML = head + `<div class="check-row error"><span class="dot"></span>
        <div class="body"><p>${esc(t("log_bad"))}</p><div class="meta">${esc(S.log.error)}</div></div></div>`;
      wireDropzone();
      return;
    }
    const rows = S.log.rows;
    const tally = counts(rows, pattern());
    const results = computeAll(pattern(), rows);
    const checks = runLog(S.plan, pattern(), tally);
    const s = summarize(checks);
    const broken = contract(rows, pattern());
    S.verify = { counts: tally, metrics: results, contract: broken, checks, summary: s };

    const kv = Object.entries(tally).map(([k, v]) =>
      `<div class="kv"><span>${esc(k)}</span><span>${v}</span></div>`).join("");
    const ms = results.map((m) => {
      const val = metricValue(m);
      const sub = [];
      if (m.denom !== undefined) sub.push(`${t("denom")} ${m.denom}`);
      if (m.note) sub.push(m.note);
      if (m.detail && typeof m.value === "object") {
        for (const [k, n] of Object.entries(m.value)) sub.push(`${k}: ${n}`);
      } else if (m.detail && m.kind === "group_gap") {
        for (const [k, n] of Object.entries(m.detail)) sub.push(`${k}: ${n}%`);
      }
      return `<div class="metric-row">
        <span class="lbl">${esc(p(m.label))}</span>
        <span class="val${val.na ? " na" : ""}">${esc(val.text)}</span>
        ${sub.length ? `<span class="sub">${esc(sub.join(" · "))}</span>` : ""}
      </div>`;
    }).join("");
    const failing = checks.filter((c) => !c.passed);
    const cs = failing.length ? failing.map(checkRow).join("")
      : `<div class="check-row ok"><span class="dot"></span><div class="body"><p>${esc(t("all_pass"))}</p></div></div>`;
    const contractHtml = broken.length
      ? `<div class="check-row error"><span class="dot"></span><div class="body">
           <p>${esc(t("contract_bad"))}</p></div></div>` + broken.map((b) => {
          const lines = b.lines.join(",") + (b.count > b.lines.length ? "…" : "");
          return `<div class="check-row error"><span class="dot"></span><div class="body">
            <p>${esc(b.field)} — ${esc(t("contract_" + b.problem))}</p>
            <div class="meta">${esc(t("contract_expect"))} ${esc(b.expected)} · ×${b.count} · ${esc(t("contract_rows"))} ${esc(lines)}</div>
          </div></div>`;
        }).join("")
      : `<div class="check-row ok"><span class="dot"></span><div class="body">
           <p>${esc(t("contract_ok"))}</p></div></div>`;
    panel.innerHTML = head +
      `<h4>${esc(S.logName)} · ${rows.length} ${esc(t("episodes"))}</h4>
       <h4>${esc(t("contract"))}</h4>${contractHtml}
       <h4>${esc(t("counts"))}</h4>${kv}
       <h4>${esc(t("metrics"))}</h4>${ms}
       <h4>${esc(t("log_checks"))} · ${s.passed}/${s.total}</h4>${cs}
       <div style="margin-top:12px"><button class="btn small" id="verifyJson">${esc(t("verify_json"))}</button></div>`;
    wireDropzone();
    $("verifyJson").addEventListener("click", () => {
      download("verify.json", pyJson(S.verify) + "\n");
    });
  }

  // The side panel is useful (engine verdicts, artifacts, log verification)
  // but it is a reference, not the work area: it can be folded away.
  const sideMq = window.matchMedia("(max-width: 1180px)");
  function sideVisible() {
    return sideMq.matches ? document.querySelector(".side").classList.contains("open") : S.sideOpen;
  }
  function applySide() {
    document.querySelector(".workbench").classList.toggle("no-side", !S.sideOpen);
    document.querySelector(".side").classList.toggle("collapsed", !S.sideOpen);
    const open = sideVisible();
    const btn = $("sideBtn");
    btn.textContent = t(open ? "side_hide" : "side_show");
    btn.setAttribute("aria-pressed", String(open));
    const handle = $("sideHandle");
    handle.textContent = open ? "›" : "‹";
    handle.setAttribute("aria-pressed", String(open));
    handle.setAttribute("aria-label", t(open ? "side_hide" : "side_show"));
    handle.title = t(open ? "side_hide" : "side_show");
  }

  function showTab(name) {
    S.tab = name;
    for (const btn of document.querySelectorAll(".tab")) {
      btn.classList.toggle("active", btn.dataset.panel === name);
    }
    for (const panel of document.querySelectorAll(".panel")) {
      panel.classList.toggle("active", panel.id === `panel-${name}`);
    }
    S.sideOpen = true;
    document.querySelector(".side").classList.add("open");
    applySide();
    renderPanels();
  }

  function renderPanels() {
    if (S.tab === "checks") renderChecks();
    else if (S.tab === "artifacts") renderArtifacts();
    else if (S.tab === "verify") renderVerify();
    else if (S.tab === "assist") renderAssist();
    else renderChecks();
  }

  // ------------------------------------------------------------- rendering

  function recompute() {
    S.checks = runPlan(S.plan, pattern());
    S.problems = validate();
  }

  function refresh({ canvas = false } = {}) {
    recompute();
    if (canvas) renderCanvas();
    else renderStepMeta();
    renderFlow();
    renderStatus();
    renderBottom();
    renderPanels();
    applySide();
    persist();
  }

  function renderAll() {
    applyI18n();
    const sel = $("patternSelect");
    sel.innerHTML = S.patterns.map((pat) =>
      `<option value="${esc(pat.id)}"${pat.id === S.plan.pattern.id ? " selected" : ""}>${esc(p(pat.title))}</option>`).join("");
    refresh({ canvas: true });
  }

  // --------------------------------------------------------------- actions

  function download(name, text) {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function exportAll() {
    const list = artifacts();
    list.forEach((a, i) => setTimeout(() => download(a.name, a.text), i * 200));
    toast(t("export_toast"));
  }

  function lockPlan() {
    if (S.problems.length) { toast(t("blocking")); return; }
    modal({
      title: t("lock_title"), hint: t("lock_hint"),
      placeholder: t("lock_reason_ph"),
      onConfirm: (reason) => {
        const at = new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
        const hash = fingerprint(S.plan);
        S.plan.locked = {
          at, hash,
          reason: reason || "initial lock",
          pattern_version: pattern().version,
        };
        S.plan.history.push({ at, event: "lock", hash, reason: S.plan.locked.reason });
        refresh({ canvas: true });
        toast(t("locked_toast"));
      },
    });
  }

  function reopenAsV2() {
    modal({
      title: t("v2_title"), hint: t("v2_hint"), placeholder: t("v2_ph"), required: true,
      onConfirm: (reason) => {
        const at = new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
        const old = S.plan.locked;
        S.plan.history.push({ at, event: "reopen", hash: old.hash, reason });
        S.plan.locked = null;
        const pat = pattern();
        S.plan.pattern = {
          id: pat.id, version: pat.version, title: pat.title,
          rules: pat.rules.map((r) => ({ id: r.id, stage: r.stage, level: r.level, when: r.when })),
        };
        const known = fieldMap();
        for (const key of [...Object.keys(S.plan.values), ...S.plan.unset,
                           ...Object.keys(S.plan.deferred)]) {
          if (!known.has(key)) clearField(key);
        }
        refresh({ canvas: true });
        toast(t("v2_toast"));
      },
    });
  }

  function switchPattern(id) {
    const pat = S.byId.get(id);
    if (!pat) return;
    $("patternSelect").value = S.plan.pattern.id;
    const start = () => {
      S.plan = newPlan(pat);
      S.log = null;
      S.stepIndex = 0;
      S.assist.items = [];
      S.assist.error = "";
      S.assist.raw = "";
      S.assist.at = null;
      S.assist.fieldError = null;
      S.assist.fieldDone = null;
      refresh({ canvas: true });
    };
    const touched = Object.keys(S.plan.values).length + S.plan.unset.length +
      Object.keys(S.plan.deferred).length;
    if (touched || S.plan.locked) {
      modal({ title: t("new_title"), hint: t("new_hint"), placeholder: null, onConfirm: start });
    } else {
      start();
    }
  }

  function importPlan(text) {
    let plan;
    try { plan = JSON.parse(text); } catch (err) { toast(t("import_bad")); return; }
    if (!plan || plan.kind !== "sopstudio/plan" || !plan.pattern ||
        !S.byId.has(plan.pattern.id)) { toast(t("import_bad")); return; }
    plan.values = plan.values || {};
    plan.unset = plan.unset || [];
    plan.deferred = plan.deferred || {};
    plan.history = plan.history || [];
    plan.locked = plan.locked || null;
    S.plan = plan;
    S.log = null;
    S.stepIndex = 0;
    S.assist.items = [];
    S.assist.error = "";
    S.assist.raw = "";
    S.assist.at = null;
    S.assist.fieldError = null;
    S.assist.fieldDone = null;
    renderAll();
    toast(t("imported"));
  }

  function loadLog(name, text) {
    S.logName = name;
    S.log = parseRows(text);
    renderVerify();
  }

  function wireDropzone() {
    const zone = $("dropzone");
    if (!zone) return;
    const input = zone.querySelector("input");
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      if (!file) return;
      file.text().then((text) => loadLog(file.name, text));
    });
    zone.addEventListener("dragover", (ev) => { ev.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("over"));
    zone.addEventListener("drop", (ev) => {
      ev.preventDefault();
      zone.classList.remove("over");
      const file = ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (!file) return;
      file.text().then((text) => loadLog(file.name, text));
    });
  }

  function jumpTo(key) {
    if (!key) return;
    // The field may live in another step: switch there first, then flash it.
    if (!document.querySelector(`[data-card="${key}"]`)) {
      const at = stepsOf().findIndex((s) => s.fields.some((f) => f.key === key));
      if (at < 0) { toast(key); return; }
      goto(at);
    }
    const card = document.querySelector(`[data-card="${key}"]`);
    if (!card) { toast(key); return; }
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.remove("flash");
    void card.offsetWidth;
    card.classList.add("flash");
  }

  // ---------------------------------------------------------------- wiring

  function wire() {
    $("patternSelect").addEventListener("change", (ev) => switchPattern(ev.target.value));

    $("langBtn").addEventListener("click", () => {
      S.lang = S.lang === "zh" ? "en" : "zh";
      renderAll();
    });

    $("sideBtn").addEventListener("click", () => {
      if (sideMq.matches) document.querySelector(".side").classList.toggle("open");
      else S.sideOpen = !S.sideOpen;
      applySide();
    });

    $("sideHandle").addEventListener("click", () => {
      S.sideOpen = !S.sideOpen;
      applySide();
    });

    $("newBtn").addEventListener("click", () => switchPattern(S.plan.pattern.id));
    $("assistBtn").addEventListener("click", assistSettings);
    $("importBtn").addEventListener("click", () => $("importFile").click());
    $("importFile").addEventListener("change", (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (file) file.text().then(importPlan);
      ev.target.value = "";
    });

    $("planNote").addEventListener("input", (ev) => {
      S.plan.note = ev.target.value;
      persist();
    });

    for (const btn of document.querySelectorAll(".tab")) {
      btn.addEventListener("click", () => showTab(btn.dataset.panel));
    }

    $("exportBtn").addEventListener("click", () => { showTab("artifacts"); exportAll(); });
    $("lockBtn").addEventListener("click", lockPlan);
    $("v2Btn").addEventListener("click", reopenAsV2);
    $("backBtn").addEventListener("click", () => goto(S.stepIndex - 1));
    $("nextBtn").addEventListener("click", () => {
      // Optional auto-validation of the step being left. Navigation happens
      // first and is never blocked or reverted by the coach.
      const from = stepsOf()[S.stepIndex].no;
      const auto = S.assist.auto && assistReady() && !locked() && !S.assist.busy;
      goto(S.stepIndex + 1);
      if (auto) runAssist("step", null, { silent: true, stepNo: from });
    });
    // On narrow screens the side panel is a drawer; this is its entry point.
    $("bottomSummary").addEventListener("click", () => showTab("checks"));

    $("flowSteps").addEventListener("click", (ev) => {
      const node = ev.target.closest("[data-goto]");
      if (node) goto(Number(node.dataset.goto));
    });

    const canvas = $("canvas");
    // On narrow screens the side panel is a drawer; touching the canvas closes it.
    const closeDrawer = () => {
      if (window.matchMedia("(max-width: 1180px)").matches) {
        document.querySelector(".side").classList.remove("open");
        applySide();
      }
    };
    canvas.addEventListener("pointerdown", closeDrawer);
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") closeDrawer(); });
    canvas.addEventListener("input", (ev) => {
      // Registry form drafts live in S.res, so a canvas re-render keeps them.
      const rk = ev.target.dataset && ev.target.dataset.reskey;
      if (rk) { S.res.draft[rk] = ev.target.value; return; }
      const key = ev.target.dataset && ev.target.dataset.key;
      if (!key || locked()) return;
      const f = fieldMap().get(key);
      if (f.widget === "number") {
        const n = ev.target.valueAsNumber;
        setValue(key, Number.isFinite(n) ? n : null);
      } else {
        setValue(key, ev.target.value);
      }
      refresh();
      refreshCard(key);
    });
    canvas.addEventListener("change", (ev) => {
      const key = ev.target.dataset && ev.target.dataset.key;
      if (!key || locked() || ev.target.tagName !== "SELECT") return;
      setValue(key, ev.target.value || null);
      refresh();
      refreshCard(key);
    });
    canvas.addEventListener("click", (ev) => {
      const adopt = ev.target.closest("[data-assist-adopt]");
      if (adopt) { adoptItem(assistItem(adopt.dataset.assistAdopt)); return; }
      const ack = ev.target.closest("[data-assist-ack]");
      if (ack) { ackItem(assistItem(ack.dataset.assistAck)); return; }
      const coach = ev.target.closest("[data-assist]");
      if (coach) {
        if (coach.dataset.assist === "run") runAssist(coach.dataset.mode || "step");
        else if (coach.dataset.assist === "field") runAssist("field", coach.dataset.key);
        else assistSettings();
        return;
      }
      const sum = ev.target.closest("#fullPlan > summary");
      if (sum) {
        // Remember the toggle across re-renders; the default action still runs.
        S.fullPlanOpen = !sum.parentElement.open;
        return;
      }
      const help = ev.target.closest("[data-help]");
      if (help) {
        const key = help.dataset.help;
        if (S.helpOpen.has(key)) S.helpOpen.delete(key); else S.helpOpen.add(key);
        const open = S.helpOpen.has(key);
        const panel = document.querySelector(`[data-helppanel="${key}"]`);
        if (panel) panel.hidden = !open;
        help.setAttribute("aria-expanded", String(open));
        return;
      }
      const nav = ev.target.closest("[data-goto]");
      if (nav) { goto(Number(nav.dataset.goto)); return; }
      const tab = ev.target.closest("[data-open-tab]");
      if (tab) { showTab(tab.dataset.openTab); return; }
      const io = ev.target.closest("[data-jump]");
      if (io) { jumpTo(io.dataset.jump); return; }
      const opt = ev.target.closest("[data-multi]");
      if (opt && !locked()) {
        const key = opt.dataset.multi;
        const value = opt.dataset.value;
        const chosen = Array.isArray(S.plan.values[key]) ? [...S.plan.values[key]] : [];
        const at = chosen.indexOf(value);
        if (at >= 0) chosen.splice(at, 1); else chosen.push(value);
        setValue(key, chosen);
        opt.setAttribute("aria-pressed", String(at < 0));
        refresh();
        refreshCard(key);
        return;
      }
      const catBtn = ev.target.closest("[data-cat]");
      if (catBtn) {
        const cat = pattern().resource_catalog;
        if (!cat || resFillBlocked(cat)) return;
        setValue(cat.field, p(cat.entries[Number(catBtn.dataset.cat)].fill));
        refresh({ canvas: true });
        return;
      }
      const resBtn = ev.target.closest("[data-res]");
      if (resBtn) { handleRes(resBtn.dataset.res, resBtn.dataset.id); return; }
      const btn = ev.target.closest("[data-act]");
      if (!btn || locked()) return;
      const key = btn.dataset.key;
      const act = btn.dataset.act;
      if (act === "clear") {
        clearField(key);
        refresh({ canvas: true });
        return;
      }
      if (act === "unset") {
        if (stateOf(key) === "unset") { clearField(key); refresh({ canvas: true }); return; }
        modal({
          title: t("unset_title"), hint: t("unset_hint"), placeholder: t("reason_ph"),
          value: (S.plan.unset_reasons || {})[key] || "", required: true,
          onConfirm: (reason) => { markUnset(key, reason); refresh({ canvas: true }); },
        });
        return;
      }
      if (act === "defer") {
        if (stateOf(key) === "deferred") { clearField(key); refresh({ canvas: true }); return; }
        modal({
          title: t("defer_title"), hint: t("defer_hint"), placeholder: t("reason_ph"),
          value: S.plan.deferred[key] || "", required: true,
          onConfirm: (reason) => { markDeferred(key, reason); refresh({ canvas: true }); },
        });
      }
    });

    document.querySelector(".side").addEventListener("click", (ev) => {
      const adopt = ev.target.closest("[data-assist-adopt]");
      if (adopt) { adoptItem(assistItem(adopt.dataset.assistAdopt)); return; }
      const ack = ev.target.closest("[data-assist-ack]");
      if (ack) { ackItem(assistItem(ack.dataset.assistAck)); return; }
      const coach = ev.target.closest("[data-assist]");
      if (coach) {
        const act = coach.dataset.assist;
        if (act === "run") runAssist(coach.dataset.mode || "step");
        else if (act === "clear") {
          S.assist.items = []; S.assist.error = ""; S.assist.raw = "";
          S.assist.fieldError = null; S.assist.fieldDone = null;
          refresh({ canvas: true });
        }
        else assistSettings();
        return;
      }
      if (ev.target.closest("#dlPlanBtn")) {
        download("EVAL_PLAN.md", markdown(S.plan, pattern(), S.checks, S.lang));
        return;
      }
      const art = ev.target.closest("[data-art]");
      if (art) {
        const a = artifacts()[Number(art.dataset.art)];
        download(a.name, a.text);
        return;
      }
      const row = ev.target.closest("[data-jump]");
      if (row) jumpTo(row.dataset.jump);
    });
  }

  // ------------------------------------------------------------------ boot

  function boot() {
    const raw = document.getElementById("patterns-data").textContent.trim();
    let loaded;
    try { loaded = JSON.parse(raw); } catch (err) { loaded = null; }
    if (!Array.isArray(loaded) || !loaded.length) {
      document.getElementById("canvas").innerHTML =
        `<div class="banner"><h2>SOP Studio</h2><p>${esc(t("need_build"))}</p></div>`;
      return;
    }
    S.patterns = loaded;
    S.byId = new Map(loaded.map((pat) => [pat.id, pat]));
    if (!restore()) S.plan = newPlan(loaded[0]);
    loadAssist();
    loadRes();
    wire();
    renderAll();
  }

  boot();
})();
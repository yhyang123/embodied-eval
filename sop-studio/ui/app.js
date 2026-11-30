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
      tab_checks: "检查", tab_artifacts: "产物", tab_verify: "验证日志", tab_pattern: "模式",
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
      schema: "日志字段", counts_spec: "计数口径", metric_spec: "指标定义",
      plan_rules: "方案规则", log_rules: "日志规则",
      when: "违规条件", field: "字段", paper: "论文", why: "为什么",
      anchor: "论文锚点", when_to_use: "什么时候用",
      na: "无数据", denom: "分母", note: "说明",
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
    },
    en: {
      app_title: "SOP Studio",
      app_sub: "Turn a capability question into a lockable, verifiable evaluation plan in five steps",
      pattern: "Pattern",
      plan_note: "Note", note_ph: "One line of context for this plan",
      new_plan: "New", import_plan: "Import plan.json",
      tab_checks: "Checks", tab_artifacts: "Artifacts", tab_verify: "Verify log", tab_pattern: "Pattern",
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
      schema: "Log fields", counts_spec: "Count definitions", metric_spec: "Metric definitions",
      plan_rules: "Plan rules", log_rules: "Log rules",
      when: "Violation condition", field: "Field", paper: "Paper", why: "Why",
      anchor: "Paper anchor", when_to_use: "When to use",
      na: "n/a", denom: "denominator", note: "note",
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
    back.addEventListener("click", (ev) => {
      if (ev.target === back) close();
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
    return `<input type="text" data-key="${esc(key)}" placeholder="${ph}"
      value="${esc(value ?? "")}"${dis}>`;
  }

  function cardHtml(f) {
    const key = f.key;
    const st = stateOf(key);
    const ro = locked() ? " disabled" : "";
    const tools =
      `<div class="card-tools">
         <button class="icon-btn" data-act="unset" data-key="${esc(key)}"
           aria-pressed="${st === "unset"}"${ro}>${esc(t("unset"))}</button>
         <button class="icon-btn" data-act="defer" data-key="${esc(key)}"
           aria-pressed="${st === "deferred"}"${ro}>${esc(t("defer"))}</button>
         <button class="icon-btn" data-act="clear" data-key="${esc(key)}"${ro}>${esc(t("clear"))}</button>
       </div>`;
    const hint = f.default_hint
      ? `<div class="hint"><b>${esc(t("hint_ref"))}</b> ${esc(p(f.default_hint))}</div>` : "";
    const paper = f.paper ? `<span class="paper-link">${esc(f.paper)}</span>` : "";
    return `<div class="${cardClass(key)}" data-card="${esc(key)}" id="field-${esc(key)}">
      <div class="card-top">
        <label class="field-label">${esc(p(f.label))}${f.unit ? ` (${esc(f.unit)})` : ""}${f.required ? '<span class="req">*</span>' : ""}</label>
        ${tools}
      </div>
      <div class="field-input">${inputHtml(f)}</div>
      <div class="why">${esc(p(f.why))}</div>
      ${hint}
      <div class="card-foot" data-foot="${esc(key)}">${paper}${footHtml(key)}</div>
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
    const bits = [step.open
      ? `<span class="pill warn">${esc(t("open_required", { n: step.open }))}</span>`
      : `<span class="pill ok">${esc(t("step_ready"))}</span>`];
    if (step.deferred) bits.push(`<span class="pill err">${step.deferred} ${esc(t("defer"))}</span>`);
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
    return `<div class="block-head"><h3>${esc(t("review"))}</h3>${ready}</div>
      <p class="review-hint">${esc(t("review_hint"))}</p>
      ${rows}
      <div class="review-actions">
        <button class="btn small" data-open-tab="artifacts">${esc(t("tab_artifacts"))}</button>
        <button class="btn small" data-open-tab="verify">${esc(t("tab_verify"))}</button>
      </div>`;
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
    </div>`;
    const body = step.blocks.map((b) =>
      `<section class="block" id="step-${esc(b.id)}">
         ${step.blocks.length > 1 ? `<div class="block-head"><h3>${esc(p(b.title))}</h3></div>` : ""}
         ${b.fields.map(cardHtml).join("")}
       </section>`).join("");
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
  }

  function refreshCard(key) {
    const card = document.querySelector(`[data-card="${key}"]`);
    if (!card) return;
    card.className = cardClass(key);
    const foot = card.querySelector("[data-foot]");
    const f = fieldMap().get(key);
    const paper = f && f.paper ? `<span class="paper-link">${esc(f.paper)}</span>` : "";
    foot.innerHTML = paper + footHtml(key);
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
       <h4>${esc(t("preview"))} · EVAL_PLAN.md</h4>
       <pre class="snippet light">${esc(list[1].text)}</pre>
       <h4>${esc(t("preview"))} · log_schema.json</h4>
       <pre class="snippet light">${esc(list[2].text)}</pre>`;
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

  function renderPattern() {
    const pat = pattern();
    const ruleTree = (stage) => pat.rules.filter((r) => r.stage === stage).map((r) =>
      `<details>
         <summary><span class="rid">${esc(r.id)}</span>
           <span class="pill ${r.level === "error" ? "err" : "warn"}">${esc(r.level)}</span>
           ${esc(p(r.message))}</summary>
         <div class="body">
           <div>${esc(t("when"))}: <code>${esc(r.when)}</code></div>
           <div>${esc(t("field"))}: <code>${esc(r.field || "—")}</code></div>
           ${r.why ? `<div>${esc(t("why"))}: ${esc(p(r.why))}</div>` : ""}
           ${r.paper ? `<div>${esc(t("paper"))}: ${esc(r.paper)}</div>` : ""}
         </div>
       </details>`).join("");
    const fields = Object.entries(pat.log.episode_fields).map(([k, f]) =>
      `<tr><td>${esc(k)}${f.required ? '<span class="req-mark">*</span>' : ""}</td>
        <td>${esc(f.type)}</td><td>${esc(p(f.desc))}</td></tr>`).join("");
    const cspec = Object.entries(pat.log.counts).map(([k, c]) =>
      `<tr><td>${esc(k)}</td><td><code>${esc(c.expr)}</code></td>
        <td>${esc(c.scope || "episode")}${c.by ? " · " + esc(c.by) : ""}</td></tr>`).join("");
    const ms = pat.metrics.map((m) =>
      `<tr><td>${esc(m.id)}</td><td>${esc(m.kind)}</td>
        <td><code>${esc(m.where || "—")}${m.denom ? " / " + esc(m.denom) : ""}</code></td>
        <td>${esc(m.unit || "—")}</td></tr>`).join("");
    $("panel-pattern").innerHTML =
      `<h4>${esc(p(pat.title))}</h4>
       <p style="font-size:12px;color:var(--ink-2);margin:0 0 6px">${esc(p(pat.when_to_use))}</p>
       <p style="font-size:11px;color:var(--ink-3);margin:0">${esc(t("anchor"))}: ${esc(pat.anchor)}</p>
       <h4>${esc(t("plan_rules"))}</h4><div class="rule-tree">${ruleTree("plan")}</div>
       <h4>${esc(t("log_rules"))}</h4><div class="rule-tree">${ruleTree("log")}</div>
       <h4>${esc(t("schema"))}</h4>
       <table class="schema-table"><tr><th>key</th><th>type</th><th>${esc(t("note"))}</th></tr>${fields}</table>
       <h4>${esc(t("counts_spec"))}</h4>
       <table class="schema-table"><tr><th>name</th><th>expr</th><th>scope</th></tr>${cspec}</table>
       <h4>${esc(t("metric_spec"))}</h4>
       <table class="metric-table"><tr><th>id</th><th>kind</th><th>scope</th><th>unit</th></tr>${ms}</table>`;
  }

  function showTab(name) {
    S.tab = name;
    for (const btn of document.querySelectorAll(".tab")) {
      btn.classList.toggle("active", btn.dataset.panel === name);
    }
    for (const panel of document.querySelectorAll(".panel")) {
      panel.classList.toggle("active", panel.id === `panel-${name}`);
    }
    document.querySelector(".side").classList.add("open");
    renderPanels();
  }

  function renderPanels() {
    if (S.tab === "checks") renderChecks();
    else if (S.tab === "artifacts") renderArtifacts();
    else if (S.tab === "verify") renderVerify();
    else renderPattern();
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

    $("newBtn").addEventListener("click", () => switchPattern(S.plan.pattern.id));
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
    $("nextBtn").addEventListener("click", () => goto(S.stepIndex + 1));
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
      }
    };
    canvas.addEventListener("pointerdown", closeDrawer);
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") closeDrawer(); });
    canvas.addEventListener("input", (ev) => {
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
    wire();
    renderAll();
  }

  boot();
})();
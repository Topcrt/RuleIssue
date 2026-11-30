/* =========================================================
   app.js —— 界面控制：导入、解析、时间轴、播放、解答渲染
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});
  var F = PM.Fmt;

  var el = {};
  var state = {
    instance: null,
    t: 0,
    playing: false,
    speed: 1,
    vectors: true,
    trail: true,
    chartMode: "vt",
    loopStart: 0,
    loopEnd: 0,
    lastFrame: 0,
    lastChartAt: 0,
    dataCells: [],
    raf: 0
  };

  var PARAM_LABELS = {
    v0: "初速度", a: "加速度", angle: "角度", height: "高度",
    length: "斜面长", mu: "动摩擦因数", mass: "质量",
    k: "劲度系数", amplitude: "振幅", radius: "半径",
    speed: "线速度", expression: "函数", domain: "定义域", t: "题给时间"
  };

  var PARAM_UNITS = {
    v0: "m/s", a: "m/s²", angle: "°", height: "m", length: "m",
    mu: "", mass: "kg", k: "N/m", amplitude: "m", radius: "m",
    speed: "m/s", t: "s"
  };

  function $(id) { return document.getElementById(id); }

  function cache() {
    ["problem-input", "char-count", "import-status", "btn-clear", "btn-file", "file-input",
      "btn-generate", "chips", "scenario-picker", "picker-buttons",
      "scene", "canvas-empty", "canvas-tag", "btn-play", "btn-reset",
      "speed-select", "btn-vectors", "btn-trail", "time-label", "time-unit",
      "timeline-mode-label", "timeline-events",
      "time-range", "time-input", "loop-start", "loop-end", "data-strip",
      "chart", "chart-tabs", "chart-note", "solution-empty", "solution-body", "engine-badge",
      "btn-settings", "settings-modal", "api-key", "modal-note",
      "btn-key-save", "btn-key-clear", "btn-key-close", "sample-grid", "year"
    ].forEach(function (id) {
      el[id] = $(id);
    });
  }

  /* ---------------- 状态提示 ---------------- */
  function setStatus(msg, kind) {
    if (!el["import-status"]) return;
    el["import-status"].textContent = msg || "";
    el["import-status"].className = "import-status" + (kind ? " is-" + kind : "");
  }

  function updateEngineBadge() {
    var has = PM.LLM && PM.LLM.hasKey();
    el["engine-badge"].textContent = has ? "AI 增强" : "本地解析";
    el["engine-badge"].classList.toggle("is-ai", !!has);
    el["engine-badge"].title = has
      ? "已配置 API Key：优先用大模型理解题目，失败自动回退本地"
      : "纯本地规则解析，不联网";
  }

  /* ---------------- 参数 chips ---------------- */
  function renderChips(spec) {
    var box = el.chips;
    box.innerHTML = "";
    if (!spec) return;

    function add(text) {
      var s = document.createElement("span");
      s.className = "chip";
      s.textContent = text;
      box.appendChild(s);
    }

    add("题型 · " + PM.Scenarios.label(spec.scenario));

    Object.keys(spec.params).forEach(function (key) {
      if (key === "brake" || key === "t" && !spec.params[key]) return;
      var label = PARAM_LABELS[key] || key;
      var unit = PARAM_UNITS[key] || "";
      var value = spec.params[key];

      if (Array.isArray(value)) {
        add(label + " = [" + value.map(function (v) { return F.num(v, 3); }).join(", ") + "]");
      } else if (typeof value === "number") {
        add(label + " = " + F.num(value, 4) + (unit ? " " + unit : ""));
      } else if (typeof value === "string" && value) {
        add(label + " = " + value);
      }
    });

    var targets = (spec.targets && spec.targets.length) ? spec.targets
      : (spec.target ? [spec.target] : []);

    if (targets.length > 1) {
      targets.forEach(function (t) {
        var active = spec.target && t.key === spec.target.key && t.label === spec.target.label;
        var b = document.createElement("button");
        b.type = "button";
        b.className = "chip target-chip" + (active ? " is-active" : "");
        b.textContent = t.label;
        b.title = "切换到这个所求量";
        b.addEventListener("click", function () { selectTarget(t); });
        box.appendChild(b);
      });
    } else if (targets.length === 1) {
      add("所求 · " + targets[0].label);
    }

    add("置信度 · " + Math.round((spec.confidence || 0) * 100) + "%");
  }

  /* 切换所求量：只重排解答，不重置模型与时间 */
  function selectTarget(t) {
    var inst = state.instance;
    if (!inst || !inst.spec) return;
    inst.spec.target = t;
    renderChips(inst.spec);
    renderSolution(inst);
  }

  /* ---------------- 题型选择器 ---------------- */
  function showPicker() {
    var box = el["picker-buttons"];
    box.innerHTML = "";
    PM.Parse.meta.forEach(function (m) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = m.label;
      b.addEventListener("click", function () {
        var text = el["problem-input"].value;
        var res = PM.Parse.withScenario(text, m.id);
        hidePicker();
        buildFromSpec(res.spec);
      });
      box.appendChild(b);
    });
    el["scenario-picker"].hidden = false;
  }

  function hidePicker() {
    el["scenario-picker"].hidden = true;
  }

  /* ---------------- 生成 ---------------- */
  async function generate() {
    var text = el["problem-input"].value;
    hidePicker();

    if (!text.trim()) {
      setStatus("先粘贴一道题，再点「生成模型」。", "error");
      return;
    }

    setStatus("解析中…");
    el["btn-generate"].disabled = true;

    try {
      var spec = null;

      if (PM.LLM && PM.LLM.hasKey()) {
        spec = await PM.LLM.analyze(text);
      }

      if (!spec) {
        var res = PM.Parse.run(text);
        if (!res.ok) {
          setStatus(res.error, "error");
          if (res.needsChoice) showPicker();
          return;
        }
        spec = res.spec;
        if (res.needsChoice) {
          setStatus("识别把握不大，请确认题型（参数已保留）。", "error");
          showPicker();
        }
      }

      buildFromSpec(spec);
    } catch (err) {
      setStatus("生成失败：" + (err && err.message ? err.message : err), "error");
    } finally {
      el["btn-generate"].disabled = false;
    }
  }

  function buildFromSpec(spec) {
    renderChips(spec);
    var inst;
    try {
      inst = PM.Scenarios.build(spec);
    } catch (err) {
      setStatus("这个场景暂时建不出来：" + err.message, "error");
      return;
    }
    setInstance(inst);
  }

  /* ---------------- 实例与时间轴 ---------------- */
  function setInstance(inst) {
    state.instance = inst;
    state.t = 0;
    state.playing = false;
    updatePlayButton();

    var d = inst.duration;
    el["canvas-empty"].hidden = true;
    el["canvas-tag"].textContent = inst.animated === false
      ? inst.title
      : inst.title + " · 总时长 " + F.num(d, 3) + " s";

    el["time-range"].disabled = false;
    el["time-input"].disabled = false;
    el["loop-start"].disabled = false;
    el["loop-end"].disabled = false;

    applyMode(inst);

    el["time-range"].max = String(d);
    el["time-range"].step = d > 20 ? "0.05" : d > 5 ? "0.01" : "0.001";
    el["time-input"].max = String(d);
    el["time-input"].step = el["time-range"].step;

    state.loopStart = 0;
    state.loopEnd = d;
    el["time-range"].value = "0";
    el["time-input"].value = "0";
    el["loop-start"].value = "0";
    el["loop-end"].value = F.num(d, 3);

    renderEvents(inst.events || []);
    state.chartMode = "";
    renderChartTabs(inst);
    buildDataCells(inst);
    renderSolution(inst);
    renderFrame(true);
    setStatus("已生成：" + inst.title, "ok");
  }

  function renderEvents(events) {
    var box = el["timeline-events"];
    box.innerHTML = "";
    events.forEach(function (ev) {
      var s = document.createElement("span");
      s.textContent = ev.display || (ev.label + " " + F.num(ev.t, 2) + "s");
      s.title = "跳到这里";
      s.addEventListener("click", function () {
        state.t = ev.t;
        renderFrame(true);
      });
      box.appendChild(s);
    });
  }

  function renderFrame(force) {
    var inst = state.instance;
    if (!inst) return;

    var d = inst.duration;
    if (state.t > d) state.t = d;
    if (state.t < 0) state.t = 0;

    if (inst.type === "function") {
      var st0 = null;
      try { st0 = inst.stateAt(state.t); } catch (e) { /* ignore */ }
      el["time-label"].textContent = st0 ? F.num(st0.data[0].value, 3) : F.num(state.t, 3);
      el["time-unit"].textContent = "";
    } else {
      el["time-label"].textContent = F.num(state.t, 3);
      el["time-unit"].textContent = "s";
    }

    el["time-range"].value = String(state.t);
    if (document.activeElement !== el["time-input"]) {
      el["time-input"].value = F.num(state.t, 3);
    }

    PM.Scene.render(el.scene, inst, state.t, {
      vectors: state.vectors,
      trail: state.trail
    });

    updateDataCells(inst);

    /* 图表按 ~20fps 刷新，避免每帧重绘造成抖动 */
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    if (force || !state.lastChartAt || now - state.lastChartAt > 45) {
      renderChart(inst);
      state.lastChartAt = now;
    }
  }

  /* 数据格只建一次，播放时只改文字，避免整块重排 */
  function buildDataCells(inst) {
    var box = el["data-strip"];
    box.innerHTML = "";
    state.dataCells = [];

    var st;
    try { st = inst.stateAt(0); } catch (e) { return; }

    st.data.forEach(function (item) {
      var wrap = document.createElement("span");
      wrap.className = "data-item";
      wrap.appendChild(document.createTextNode(item.label + " "));
      var b = document.createElement("b");
      b.textContent = "—";
      wrap.appendChild(b);
      box.appendChild(wrap);
      state.dataCells.push({ el: b });
    });
  }

  function updateDataCells(inst) {
    if (!state.dataCells.length) return;
    var st;
    try { st = inst.stateAt(state.t); } catch (e) { return; }

    st.data.forEach(function (item, i) {
      var cell = state.dataCells[i];
      if (!cell) return;
      cell.el.textContent = F.num(item.value, 4) + (item.unit ? " " + item.unit : "");
    });
  }

  function renderChart(inst) {
    var charts = inst.charts || {};
    var keys = Object.keys(charts);
    if (!keys.length) return;

    if (!state.chartMode || !charts[state.chartMode]) {
      state.chartMode = keys[0];
    }

    var chart = charts[state.chartMode];
    var currentX = state.t;

    if (inst.type === "function") {
      try {
        currentX = inst.stateAt(state.t).data[0].value;
      } catch (e) { currentX = state.t; }
    }

    PM.Chart.render(el.chart, chart, currentX);
    el["chart-note"].textContent = chart.note || "";
  }

  function renderChartTabs(inst) {
    var box = el["chart-tabs"];
    box.innerHTML = "";

    var charts = inst.charts || {};
    var keys = Object.keys(charts);
    if (!keys.length) return;

    if (!state.chartMode || !charts[state.chartMode]) state.chartMode = keys[0];

    keys.forEach(function (key) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (key === state.chartMode ? " is-active" : "");
      b.textContent = charts[key].label || key;
      b.addEventListener("click", function () {
        state.chartMode = key;
        Array.prototype.forEach.call(box.querySelectorAll(".chip"), function (c) {
          c.classList.toggle("is-active", c === b);
        });
        if (state.instance) renderChart(state.instance);
      });
      box.appendChild(b);
    });
  }

  /* 静态 / 动态模式 */
  function applyMode(inst) {
    var runnable = !inst.spec || inst.spec.runnable !== false;
    var ws = document.querySelector(".workspace");
    if (ws) ws.classList.toggle("is-static", !runnable);
    el["timeline-mode-label"].textContent = runnable ? "时间轴" : "x 扫描";
    if (!runnable) {
      el["loop-start"].disabled = true;
      el["loop-end"].disabled = true;
    }
  }

  /* ---------------- 解答 ---------------- */
  function renderSolution(inst) {
    var sol;
    try { sol = inst.solution(); } catch (e) { sol = null; }
    if (!sol) return;

    el["solution-empty"].hidden = true;
    el["solution-body"].hidden = false;

    var html = "";
    html += '<div class="solution-head"><h2>' + F.esc(sol.title) + "</h2>";
    if (sol.target && sol.target.label) {
      html += '<span class="target">' + F.esc(sol.target.label) + "</span>";
    }
    html += "</div>";

    (sol.steps || []).forEach(function (step, i) {
      html += '<div class="step"><h3><span class="step-idx">' + (i + 1) + "</span>" +
        F.esc(step.title) + '</h3><div class="step-body">' + step.body + "</div></div>";
    });

    if (sol.target && sol.target.value !== null && sol.target.value !== undefined) {
      html += '<div class="answer">' + F.esc(sol.target.label) + " = <b>" +
        F.num(sol.target.value, 4) + " " + F.esc(sol.target.unit || "") + "</b></div>";
    }

    var warns = (inst.spec && inst.spec.warnings) || [];
    if (warns.length) {
      html += '<ul class="warn-list">';
      warns.forEach(function (w) { html += "<li>" + F.esc(w) + "</li>"; });
      html += "</ul>";
    }

    el["solution-body"].innerHTML = html;
  }

  /* ---------------- 播放 ---------------- */
  function updatePlayButton() {
    el["btn-play"].textContent = state.playing ? "❚❚ 暂停" : "▶ 播放";
    el["btn-play"].setAttribute("aria-label", state.playing ? "暂停" : "播放");
  }

  function tick(now) {
    if (!state.playing || !state.instance) return;

    if (!state.lastFrame) state.lastFrame = now;
    var dt = (now - state.lastFrame) / 1000;
    state.lastFrame = now;
    if (dt > 0.2) dt = 0.2;

    var d = state.instance.duration;
    var start = Math.max(0, Math.min(state.loopStart, d));
    var end = Math.min(d, Math.max(state.loopEnd, state.loopStart + 0.01));

    state.t += dt * state.speed;

    if (state.t >= end) {
      state.t = start;
    }
    renderFrame();
    state.raf = requestAnimationFrame(tick);
  }

  function play() {
    if (!state.instance) return;
    var d = state.instance.duration;
    if (state.t >= d - 1e-6) state.t = Math.max(0, Math.min(state.loopStart, d));
    state.playing = true;
    state.lastFrame = 0;
    updatePlayButton();
    cancelAnimationFrame(state.raf);
    state.raf = requestAnimationFrame(tick);
  }

  function pause() {
    state.playing = false;
    updatePlayButton();
    cancelAnimationFrame(state.raf);
  }

  /* ---------------- 文件导入 ---------------- */
  function readFileAs(file, mode) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error("读取文件失败")); };
      if (mode === "text") reader.readAsText(file, "utf-8");
      else reader.readAsArrayBuffer(file);
    });
  }

  async function importFile(file) {
    if (!file) return;
    var name = file.name || "";
    var lower = name.toLowerCase();

    setStatus("正在读取 " + name + " …");

    try {
      var text = "";

      if (/\.docx$/.test(lower)) {
        var buf = await readFileAs(file, "buffer");
        text = await PM.Docx.extract(buf);
      } else if (/\.pdf$/.test(lower)) {
        var buf2 = await readFileAs(file, "buffer");
        text = await PM.Pdf.extract(buf2);
      } else if (/\.(txt|md|text)$/.test(lower)) {
        text = await readFileAs(file, "text");
      } else {
        throw new Error("只支持 .docx / .pdf / .txt / .md。");
      }

      text = String(text || "").trim();
      if (!text) throw new Error("文件里没有读到文字。");

      el["problem-input"].value = text;
      updateCharCount();
      autoGrow();
      setStatus("已导入「" + name + "」，确认文字后点「生成模型」。", "ok");
    } catch (err) {
      setStatus("导入失败：" + err.message, "error");
    }
  }

  function updateCharCount() {
    var n = el["problem-input"].value.length;
    el["char-count"].textContent = n + " 字";
  }

  /* ---------------- 示例题 ---------------- */
  function renderSamples() {
    var box = el["sample-grid"];
    if (!box || !PM.Samples) return;
    box.innerHTML = "";
    PM.Samples.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "sample-card";
      b.innerHTML = '<span class="sample-tag">' + F.esc(s.tag) + "</span>" +
        "<p>" + F.esc(s.text) + "</p>";
      b.addEventListener("click", function () {
        el["problem-input"].value = s.text;
        updateCharCount();
        autoGrow();
        window.scrollTo({ top: 0, behavior: "smooth" });
        generate();
      });
      box.appendChild(b);
    });
  }

  /* ---------------- 清空与自动伸缩 ---------------- */
  function autoGrow() {
    var ta = el["problem-input"];
    if (!ta) return;
    ta.style.height = "auto";
    var h = Math.max(46, Math.min(240, ta.scrollHeight + 2));
    ta.style.height = h + "px";
  }

  function clearAll() {
    pause();
    state.instance = null;
    state.t = 0;
    state.dataCells = [];
    state.chartMode = "";

    el["problem-input"].value = "";
    updateCharCount();
    autoGrow();
    hidePicker();
    setStatus("");
    el["chips"].innerHTML = "";

    el["canvas-empty"].hidden = false;
    el["canvas-tag"].textContent = "未生成";
    el["timeline-events"].innerHTML = "";
    el["timeline-mode-label"].textContent = "时间轴";
    el["time-label"].textContent = "0.00";
    el["time-unit"].textContent = "s";

    el["data-strip"].innerHTML = '<span class="data-empty">生成模型后显示实时数据</span>';
    el["chart-tabs"].innerHTML = "";
    el["chart-note"].textContent = "";

    el["solution-body"].hidden = true;
    el["solution-body"].innerHTML = "";
    el["solution-empty"].hidden = false;

    el["time-range"].value = "0";
    el["time-range"].disabled = true;
    el["time-input"].value = "0";
    el["time-input"].disabled = true;
    el["loop-start"].value = "0";
    el["loop-end"].value = "0";
    el["loop-start"].disabled = true;
    el["loop-end"].disabled = true;

    var ws = document.querySelector(".workspace");
    if (ws) ws.classList.remove("is-static");

    PM.Scene.render(el.scene, null, 0, {});
    PM.Chart.render(el.chart, null, 0);

    el["problem-input"].focus();
  }

  /* ---------------- 设置 ---------------- */
  function openSettings() {
    el["api-key"].value = PM.LLM.getKey();
    el["modal-note"].textContent = PM.LLM.hasKey()
      ? "当前已配置 Key。清空并保存即可改回纯本地解析。"
      : "不填也能用：完全离线，只识别预设题型。";
    el["settings-modal"].hidden = false;
    el["api-key"].focus();
  }

  function closeSettings() {
    el["settings-modal"].hidden = true;
  }

  /* ---------------- 事件绑定 ---------------- */
  function bind() {
    el["problem-input"].addEventListener("input", function () {
      updateCharCount();
      autoGrow();
    });

    el["btn-generate"].addEventListener("click", generate);
    el["btn-clear"].addEventListener("click", clearAll);

    el["problem-input"].addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") generate();
    });

    el["btn-file"].addEventListener("click", function () { el["file-input"].click(); });

    el["file-input"].addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (file) importFile(file);
      e.target.value = "";
    });

    /* 拖拽导入 */
    var box = document.getElementById("import-box");
    ["dragover", "dragenter"].forEach(function (ev) {
      box.addEventListener(ev, function (e) {
        e.preventDefault();
        box.style.borderColor = "rgba(53,230,208,.8)";
      });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      box.addEventListener(ev, function (e) {
        e.preventDefault();
        box.style.borderColor = "";
      });
    });
    box.addEventListener("drop", function (e) {
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) importFile(file);
    });

    el["btn-play"].addEventListener("click", function () {
      if (state.playing) pause(); else play();
    });

    el["btn-reset"].addEventListener("click", function () {
      pause();
      state.t = 0;
      renderFrame(true);
    });

    el["speed-select"].addEventListener("change", function () {
      state.speed = parseFloat(el["speed-select"].value) || 1;
    });

    el["btn-vectors"].addEventListener("click", function () {
      state.vectors = !state.vectors;
      el["btn-vectors"].classList.toggle("is-on", state.vectors);
      el["btn-vectors"].setAttribute("aria-pressed", state.vectors ? "true" : "false");
      renderFrame(true);
    });

    el["btn-trail"].addEventListener("click", function () {
      state.trail = !state.trail;
      el["btn-trail"].classList.toggle("is-on", state.trail);
      el["btn-trail"].setAttribute("aria-pressed", state.trail ? "true" : "false");
      renderFrame(true);
    });

    el["time-range"].addEventListener("input", function () {
      state.t = parseFloat(el["time-range"].value) || 0;
      renderFrame(true);
    });

    el["time-input"].addEventListener("change", function () {
      var v = parseFloat(el["time-input"].value);
      if (!isFinite(v)) v = 0;
      if (state.instance) v = Math.max(0, Math.min(state.instance.duration, v));
      state.t = v;
      renderFrame(true);
    });

    el["loop-start"].addEventListener("change", function () {
      var v = parseFloat(el["loop-start"].value) || 0;
      state.loopStart = Math.max(0, Math.min(v, state.loopEnd));
    });

    el["loop-end"].addEventListener("change", function () {
      var v = parseFloat(el["loop-end"].value) || 0;
      state.loopEnd = Math.max(state.loopStart + 0.01, v);
    });

    el["btn-settings"].addEventListener("click", openSettings);
    el["btn-key-close"].addEventListener("click", closeSettings);

    el["btn-key-save"].addEventListener("click", function () {
      var k = el["api-key"].value.trim();
      PM.LLM.setKey(k);
      updateEngineBadge();
      setStatus(k ? "已保存 API Key，下次解析优先用大模型。" : "已清空 Key，使用本地解析。", "ok");
      closeSettings();
    });

    el["btn-key-clear"].addEventListener("click", function () {
      PM.LLM.setKey("");
      el["api-key"].value = "";
      updateEngineBadge();
      setStatus("已清空 API Key，使用本地解析。", "ok");
    });

    el["settings-modal"].addEventListener("click", function (e) {
      if (e.target === el["settings-modal"]) closeSettings();
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !el["settings-modal"].hidden) closeSettings();
    });

    var resizeTimer = 0;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (state.instance) renderFrame();
      }, 120);
    });
  }

  function init() {
    cache();
    bind();
    renderSamples();
    updateEngineBadge();
    updateCharCount();
    el["year"].textContent = String(new Date().getFullYear());
    PM.Scene.render(el.scene, null, 0, {});
    PM.Chart.render(el.chart, null, 0);
    autoGrow();
    maybeAutoSample();
  }

  /* 支持 index.html?sample=2 直接载入某道示例题（方便分享与录屏） */
  function maybeAutoSample() {
    var m = /[?&]sample=(\d+)/.exec(window.location.search);
    if (!m || !PM.Samples) return;
    var s = PM.Samples[parseInt(m[1], 10)];
    if (!s) return;
    el["problem-input"].value = s.text;
    updateCharCount();
    autoGrow();
    setTimeout(generate, 60);
  }

  document.addEventListener("DOMContentLoaded", init);

  /* 供自测脚本调用 */
  PM.App = {
    generate: generate,
    build: function (spec) { buildFromSpec(spec); },
    state: state,
    render: function () { renderFrame(); }
  };
})();

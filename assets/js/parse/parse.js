/* =========================================================
   parse.js —— 把题目文字解析成 ScenarioSpec
   纯规则：题型打分 + 参数角色识别 + 目标量抽取 + 合法性校验
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});
  var Units = PM.Units;

  var SCENARIO_META = [
    { id: "uniform", label: "匀变速直线 / 刹车" },
    { id: "incline", label: "斜面滑块" },
    { id: "projectile", label: "平抛 / 斜抛" },
    { id: "spring", label: "弹簧振子" },
    { id: "circular", label: "匀速圆周" },
    { id: "function", label: "函数图像" }
  ];

  var KEYWORDS = {
    uniform: [
      ["刹车", 3], ["制动", 3], ["匀加速", 2], ["匀减速", 2], ["匀变速", 3],
      ["初速度", 1], ["加速度", 1], ["停下", 2], ["速度", 1]
    ],
    incline: [
      ["斜面", 3], ["倾角", 3], ["下滑", 2], ["斜面顶端", 3], ["沿斜面", 2], ["滑下", 2]
    ],
    projectile: [
      ["抛出", 3], ["平抛", 4], ["斜抛", 4], ["抛体", 3], ["射程", 2],
      ["落地", 2], ["仰角", 2], ["水平距离", 2]
    ],
    spring: [
      ["弹簧", 3], ["劲度系数", 4], ["振幅", 3], ["简谐", 3], ["振子", 3], ["弹性势能", 2]
    ],
    circular: [
      ["圆周", 4], ["向心", 4], ["角速度", 2], ["转速", 2], ["转盘", 2], ["半径", 1]
    ],
    function: [
      ["函数", 3], ["f(x)", 4], ["图像", 1], ["导数", 3], ["极值", 2],
      ["最大值", 2], ["最小值", 2], ["交点", 2]
    ]
  };

  /* 物理量词典：匹配时按「位置最靠右 → 词最长」优先，
     这样「水平距离」不会被拆成「距离」，「最大高度」不会被拆成「高度」 */
  var QUANTITIES = [
    { key: "centripetal", label: "向心加速度", words: ["向心加速度"] },
    { key: "range", label: "水平射程", words: ["水平射程", "水平距离", "水平位移", "射程"] },
    { key: "height", label: "高度", words: ["最大高度", "上升高度", "下落高度", "竖直高度", "高度"] },
    { key: "speed", label: "速度", words: ["落地速度", "末速度", "线速度", "速率", "速度"] },
    { key: "accel", label: "加速度", words: ["加速度"] },
    { key: "force", label: "力", words: ["向心力", "支持力", "拉力", "摩擦力", "合外力", "力"] },
    { key: "time", label: "时间", words: ["飞行时间", "运动时间", "多长时间", "多久", "时间"] },
    { key: "displacement", label: "位移", words: ["位移", "路程", "距离"] },
    { key: "period", label: "周期", words: ["周期"] },
    { key: "frequency", label: "频率", words: ["频率"] },
    { key: "vmax", label: "最大速度", words: ["最大速度"] },
    { key: "energy", label: "能量", words: ["机械能", "总能量", "动能", "势能", "能量"] },
    { key: "extremum", label: "最值", words: ["最大值", "最小值", "极值", "最值"] },
    { key: "intersection", label: "交点", words: ["交点", "零点"] },
    { key: "derivative", label: "导数", words: ["导数", "切线"] }
  ];

  /* 在一段文字里找最靠右、最长的物理量 */
  function bestQuantity(seg) {
    var best = null;
    for (var i = 0; i < QUANTITIES.length; i++) {
      var q = QUANTITIES[i];
      for (var j = 0; j < q.words.length; j++) {
        var w = q.words[j];
        var idx = seg.lastIndexOf(w);
        if (idx < 0) continue;
        var end = idx + w.length;
        if (!best || end > best.end || (end === best.end && w.length > best.word.length)) {
          best = { key: q.key, label: w, end: end, word: w };
        }
      }
    }
    return best;
  }

  /* ---------------- 文本归一化 ---------------- */
  function normalize(text) {
    var s = String(text || "");
    s = s.replace(/[\uFF10-\uFF19]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
    });
    s = s.replace(/[\uFF21-\uFF3A\uFF41-\uFF5A]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
    });
    s = s.replace(/[：]/g, ":").replace(/[；]/g, ";").replace(/[，]/g, ",");
    s = s.replace(/[（]/g, "(").replace(/[）]/g, ")");
    s = s.replace(/[−–—]/g, "-").replace(/\u3000/g, " ");
    s = s.replace(/\r\n?/g, "\n");
    return s;
  }

  /* ---------------- 抽取带单位的数字 ---------------- */
  var UNIT_RE = "km\\/h|km\\/s|m\\/s(?:\\^2|2|²)?|cm\\/s|n\\/m|kg|km|cm|mm|dm|min|ms|kJ|kN|N|J|h|t|g|m|s|°|度|rad";

  function extractQuantities(text) {
    var re = new RegExp("([+-]?\\d+(?:\\.\\d+)?)\\s*(" + UNIT_RE + ")", "gi");
    var out = [];
    var m;
    while ((m = re.exec(text)) !== null) {
      var prefix = text.slice(Math.max(0, m.index - 12), m.index);
      var suffix = text.slice(m.index + m[0].length, m.index + m[0].length + 6);
      var q = Units.parseQuantity(m[1] + " " + m[2]);
      if (!q) continue;
      out.push({
        raw: m[0],
        value: q.value,
        kind: q.kind,
        unit: q.unit || m[2],
        prefix: prefix,
        suffix: suffix,
        index: m.index
      });
    }
    return out;
  }

  /* 形如 μ=0.2、k=200、h=10 的赋值 */
  function extractAssignments(text) {
    var re = /(μ|mu|k|m|v0|v|h|r|T|t|a|θ|theta)\s*=\s*([+-]?\d+(?:\.\d+)?)/gi;
    var map = {};
    var m;
    while ((m = re.exec(text)) !== null) {
      var key = m[1].toLowerCase();
      if (key === "mu") key = "μ";
      if (key === "theta") key = "θ";
      map[key] = parseFloat(m[2]);
    }
    return map;
  }

  function roleOf(prefix, suffix, kind) {
    var p = prefix || "";
    var s = (suffix || "").replace(/^\s+/, "");
    if (kind === "mass") return "mass";
    /* 参数名通常写在数字前面；后缀只看紧跟的「高」，避免跨句误判 */
    if (/劲度|k\s*=/.test(p)) return "stiffness";
    if (/摩擦因数|摩擦系数|μ/.test(p)) return "friction";
    if (/振幅/.test(p)) return "amplitude";
    if (/半径/.test(p)) return "radius";
    if (/倾角|角度|仰角|抛射角|θ/.test(p)) return "angle";
    if (/^高/.test(s) || /高度|平台|离地|距地面/.test(p)) return "height";
    if (/斜面长|长度|距离|位移|射程|长/.test(p)) return "distance";
    if (/周期|T\s*=/.test(p)) return "period";
    if (/初速度|速度|行驶|以/.test(p)) return "speed";
    if (kind === "accel") return "accel";
    return null;
  }

  function collectParams(text) {
    var qs = extractQuantities(text);
    var assign = extractAssignments(text);
    var found = {};
    var i;

    for (i = 0; i < qs.length; i++) {
      var q = qs[i];
      var role = roleOf(q.prefix, q.suffix, q.kind);
      if (!role) {
        if (q.kind === "accel") role = "accel";
        else if (q.kind === "speed") role = "speed";
        else if (q.kind === "angle") role = "angle";
        else if (q.kind === "length") role = "distance";
        else if (q.kind === "time") role = "time";
      }
      if (!role) continue;
      if (found[role] === undefined) found[role] = q.value;
    }

    /* 「动摩擦因数为 0.2」这类没有单位符号的写法 */
    if (found.friction === undefined) {
      var fm = /摩擦因数(?:为|是|约为)?\s*([0-9]+(?:\.[0-9]+)?)/.exec(text);
      if (fm) found.friction = parseFloat(fm[1]);
    }

    /* 赋值写法补位（单位按上下文猜） */
    if (found.friction === undefined && assign["μ"] !== undefined) found.friction = assign["μ"];
    if (found.stiffness === undefined && assign.k !== undefined) found.stiffness = assign.k;
    if (found.mass === undefined && assign.m !== undefined) found.mass = assign.m;
    if (found.height === undefined && assign.h !== undefined) found.height = assign.h;
    if (found.radius === undefined && assign.r !== undefined) found.radius = assign.r;
    if (found.angle === undefined && assign["θ"] !== undefined) found.angle = assign["θ"];
    if (found.period === undefined && assign.t !== undefined) found.period = assign.t;

    return found;
  }

  /* ---------------- 题型分类 ---------------- */
  function classify(text) {
    var scores = {};
    var id, list, i, span;

    for (id in KEYWORDS) {
      if (!Object.prototype.hasOwnProperty.call(KEYWORDS, id)) continue;
      list = KEYWORDS[id];
      scores[id] = 0;
      for (i = 0; i < list.length; i++) {
        if (text.indexOf(list[i][0]) >= 0) scores[id] += list[i][1];
      }
    }

    /* 结构特征加分 */
    if (/f\s*\(\s*x\s*\)\s*=/.test(text)) scores.function += 6;
    if (/\[[^\]]+,[^\]]+\]/.test(text) && scores.function > 0) scores.function += 1;
    if (/\d+\s*m\/s/.test(text) && scores.projectile > 0) scores.projectile += 1;

    var best = null;
    var bestScore = 0;
    for (id in scores) {
      if (scores[id] > bestScore) { bestScore = scores[id]; best = id; }
    }

    /* 函数题优先级最高：出现 f(x)= 基本不会误判 */
    if (/f\s*\(\s*x\s*\)\s*=/.test(text)) { best = "function"; bestScore = Math.max(bestScore, 8); }

    span = Math.max(1, bestScore);
    var confidence = bestScore >= 6 ? 0.9 : bestScore >= 4 ? 0.72 : bestScore >= 2 ? 0.5 : 0.2;

    return { id: best, score: bestScore, confidence: confidence, scores: scores };
  }

  /* ---------------- 目标量 ---------------- */
  function splitClauses(text) {
    var parts = String(text).split(/([。；;！!？?\n])/);
    var out = [];
    for (var i = 0; i < parts.length; i += 2) {
      var body = parts[i] || "";
      var end = parts[i + 1] || "";
      if (body.trim()) out.push({ text: body, terminator: end });
    }
    return out;
  }

  var ASK_MARK = /(试求|求|计算|问|判断|确定|证明)/g;

  /* 返回数组：[{key,label}]，按题目里出现的顺序 */
  function extractTargets(text) {
    var clauses = splitClauses(text);
    var out = [];
    var seen = {};

    function push(key, label) {
      var id = key + "|" + label;
      if (seen[id]) return;
      seen[id] = true;
      out.push({ key: key, label: label });
    }

    var carry = false;

    clauses.forEach(function (cl) {
      var body = cl.text;
      var marks = [];
      var m;
      ASK_MARK.lastIndex = 0;
      while ((m = ASK_MARK.exec(body)) !== null) {
        marks.push({ index: m.index, end: m.index + m[0].length, word: m[0] });
      }

      if (!marks.length) {
        /* 「求（1）…；（2）…」里第二个分句没有「求」，沿用前一句 */
        if (carry && /^[\s（(]*\d+[）).、]/.test(body)) {
          var h0 = bestQuantity(body);
          if (h0) push(h0.key, h0.label);
        }
        return;
      }

      marks.forEach(function (mk, i) {
        var stop = marks[i + 1] ? marks[i + 1].index : body.length;
        var seg = body.slice(mk.end, stop);
        var hit = bestQuantity(seg);

        if (mk.word === "证明") {
          /* 证明题不产出数值，但把证明对象记进标签，解答里会说明 */
          push("prove", hit ? "证明·" + hit.label : "证明");
          return;
        }

        if (hit) {
          var label = hit.label;
          if (hit.key === "extremum" && /最大/.test(seg) && /最小/.test(seg)) label = "最值";
          push(hit.key, label);
        }
      });

      carry = true;
    });

    /* 兜底 1：以问号结尾、但没写「求」的句子 */
    if (!out.length) {
      for (var i = 0; i < clauses.length; i++) {
        if (/[？?]/.test(clauses[i].terminator)) {
          var h = bestQuantity(clauses[i].text);
          if (h) { push(h.key, h.label); break; }
        }
      }
    }

    /* 兜底 2：全文最靠后的物理量 */
    if (!out.length) {
      var last = bestQuantity(text);
      if (last) push(last.key, last.label);
    }

    return out;
  }

  /* ---------------- 约束 ---------------- */
  function extractAssumptions(text) {
    var out = [];
    if (/光滑|不计摩擦|没有摩擦|无摩擦/.test(text)) out.push("接触面光滑，不计摩擦");
    if (/不计空气阻力|忽略空气阻力|空气阻力不计/.test(text)) out.push("不计空气阻力");
    if (/由静止|从静止|初速度为零|静止开始/.test(text)) out.push("由静止开始");
    return out;
  }

  /* ---------------- 按题型组装参数 ---------------- */
  function buildSpec(kind, text) {
    var p = collectParams(text);
    var g = 9.8;
    var assumptions = extractAssumptions(text);
    var warnings = [];
    var params = {};
    var mass = p.mass;

    if (mass === undefined && kind !== "function") {
      mass = 1;
      warnings.push("题目没给质量，按 1 kg 计算（只影响能量与力的显示）。");
    }

    if (kind === "uniform") {
      params.v0 = p.speed !== undefined ? p.speed : 20;
      params.a = p.accel !== undefined ? p.accel : 5;
      params.brake = /刹车|制动|减速|停下/.test(text);
      params.mass = mass;
      params.t = p.time !== undefined ? p.time : 0;
      if (p.speed === undefined) warnings.push("未识别到初速度，按 20 m/s 计算。");
      if (p.accel === undefined) warnings.push("未识别到加速度，按 5 m/s² 计算。");
      if (p.accel !== undefined && /加速度大小|大小为/.test(text) && !params.brake) {
        params.a = Math.abs(params.a);
      }
      if (params.brake) params.a = -Math.abs(params.a);
    } else if (kind === "incline") {
      params.angle = p.angle !== undefined ? p.angle : 30;
      params.length = p.distance !== undefined ? p.distance : 5;
      params.mu = p.friction !== undefined ? p.friction : 0;
      params.mass = mass;
      params.v0 = p.speed !== undefined ? p.speed : 0;
      if (p.angle === undefined) warnings.push("未识别到倾角，按 30° 计算。");
      if (p.distance === undefined) warnings.push("未识别到斜面长度，按 5 m 计算。");
    } else if (kind === "projectile") {
      params.v0 = p.speed !== undefined ? p.speed : 20;
      params.angle = p.angle !== undefined ? p.angle : 0;
      params.height = p.height !== undefined ? p.height : 0;
      params.mass = mass;
      if (/平抛/.test(text)) params.angle = 0;
      if (p.height === undefined) {
        warnings.push("未识别到抛出高度，按地面（0 m）处理。");
        params.height = 0;
      }
      if (p.speed === undefined) warnings.push("未识别到初速度，按 20 m/s 计算。");
    } else if (kind === "spring") {
      params.mass = mass;
      params.k = p.stiffness !== undefined ? p.stiffness : 200;
      params.amplitude = p.amplitude !== undefined ? p.amplitude : 0.1;
      if (p.stiffness === undefined) warnings.push("未识别到劲度系数，按 200 N/m 计算。");
      if (p.amplitude === undefined) warnings.push("未识别到振幅，按 0.1 m 计算。");
    } else if (kind === "circular") {
      params.radius = p.radius !== undefined ? p.radius : 0.5;
      params.speed = p.speed !== undefined ? p.speed : 2;
      params.mass = mass;
      if (p.radius === undefined) warnings.push("未识别到半径，按 0.5 m 计算。");
      if (p.speed === undefined) warnings.push("未识别到线速度，按 2 m/s 计算。");
    } else if (kind === "function") {
      var fm = /f\s*\(\s*x\s*\)\s*=\s*([^,;。\n]+)/.exec(text);
      var expr = fm ? fm[1] : "x^2";
      expr = expr.replace(/求.*$/, "").trim();
      params.expression = expr;
      var dm = /\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]/.exec(text);
      params.domain = dm ? [parseFloat(dm[1]), parseFloat(dm[2])] : [-2, 2];
      warnings.push("函数题不涉及运动仿真，时间轴用于沿曲线扫描切线。");
    }

    var targets = extractTargets(text);
    if (!targets.length) targets = [{ key: "unknown", label: "未识别" }];

    return {
      scenario: kind,
      title: titleOf(kind),
      g: g,
      params: params,
      mass: mass,
      targets: targets,
      target: targets[0],
      runnable: kind !== "function",
      assumptions: assumptions,
      warnings: warnings,
      text: text
    };
  }

  function titleOf(kind) {
    var map = {
      uniform: "匀变速直线运动",
      incline: "斜面滑块",
      projectile: "抛体运动",
      spring: "弹簧振子",
      circular: "匀速圆周运动",
      function: "函数图像分析"
    };
    return map[kind] || "物理问题";
  }

  function run(text) {
    var src = normalize(text);
    if (!src.trim()) {
      return { ok: false, error: "还没有输入题目。" };
    }
    if (src.trim().length < 4) {
      return { ok: false, error: "题目太短，至少写一句完整的描述。" };
    }

    var cls = classify(src);
    if (!cls.id) {
      return { ok: false, error: "没能判断题型。可以补一句「求什么」，或者手动选择题型。", needsChoice: true, text: src };
    }

    var spec = buildSpec(cls.id, src);
    spec.confidence = cls.confidence;
    spec.scores = cls.scores;

    return {
      ok: true,
      spec: spec,
      needsChoice: cls.confidence < 0.5,
      scenario: cls.id,
      confidence: cls.confidence
    };
  }

  function fromLLM(obj, text) {
    if (!obj || !obj.scenario) return null;
    var valid = SCENARIO_META.some(function (s) { return s.id === obj.scenario; });
    if (!valid) return null;

    var spec = buildSpec(obj.scenario, normalize(text || ""));
    var p = obj.params || {};
    Object.keys(p).forEach(function (k) {
      if (typeof p[k] === "number" && isFinite(p[k])) spec.params[k] = p[k];
    });
    if (obj.target && obj.target.key) {
      spec.target = obj.target;
      spec.targets = [obj.target];
    }
    if (Array.isArray(obj.assumptions)) {
      spec.assumptions = obj.assumptions.map(String);
    }
    spec.source = "llm";
    spec.confidence = typeof obj.confidence === "number" ? obj.confidence : 0.8;
    return spec;
  }

  function withScenario(text, kind) {
    var src = normalize(text);
    var spec = buildSpec(kind, src);
    spec.confidence = 1;
    return { ok: true, spec: spec, scenario: kind, confidence: 1, needsChoice: false, forced: true };
  }

  PM.Parse = {
    run: run,
    withScenario: withScenario,
    fromLLM: fromLLM,
    normalize: normalize,
    meta: SCENARIO_META,
    targets: QUANTITIES
  };
})();

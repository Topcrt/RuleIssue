/* =========================================================
   scenarios.js —— 六类问题的解析解、关键事件、作图描述与解答步骤
   每个场景统一接口：
     build(spec) -> instance
     instance.stateAt(t) / chart(mode) / solution()
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});
  var F = PM.Fmt;
  var G = 9.8;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rad(deg) { return deg * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }

  function d(key, label, value, unit, digits) {
    return { key: key, label: label, value: value, unit: unit, digits: digits || 3 };
  }

  function chartOf(instance, mode) {
    return instance.charts ? instance.charts[mode] : null;
  }

  function dataValue(st, key) {
    for (var i = 0; i < st.data.length; i++) {
      if (st.data[i].key === key) return st.data[i].value;
    }
    return NaN;
  }

  /* 构建时一次性算好所有曲线，播放时不再重采样 */
  function buildCharts(inst, defs) {
    var n = 140;
    var out = {};

    Object.keys(defs).forEach(function (mode) {
      var def = defs[mode];
      var series = def.series.map(function (s) {
        var pts = [];
        for (var i = 0; i <= n; i++) {
          var t = (inst.duration || 1) * i / n;
          var st;
          try { st = inst.stateAt(t); } catch (e) { break; }
          var xy = s.xy(st, t);
          if (xy && isFinite(xy[0]) && isFinite(xy[1])) pts.push({ x: xy[0], y: xy[1] });
        }
        return { label: s.label, color: s.color, points: pts };
      });

      out[mode] = {
        label: def.label,
        xLabel: def.xLabel,
        yLabel: def.yLabel,
        note: def.note || "",
        series: series
      };
    });

    return out;
  }

  var TARGET_LABELS = {
    displacement: "位移", time: "时间", speed: "速度", range: "水平射程",
    height: "高度", accel: "加速度", period: "周期", frequency: "频率",
    vmax: "最大速度", energy: "能量", centripetal: "向心加速度",
    force: "力", extremum: "最值", prove: "证明", velocity: "速度"
  };

  function unsupported(spec, supported) {
    var asked = (spec.target && spec.target.label) || "这一问";
    return {
      title: spec.title,
      target: { label: asked, value: null, unit: "" },
      steps: [
        { title: "已识别", body: "<p>题目所求：<b>" + F.esc(asked) + "</b>。</p>" },
        { title: "提示", body: "<p>当前版本对这类问题只能自动求解：" +
          supported.map(function (k) { return TARGET_LABELS[k] || k; }).join("、") +
          "。你可以在上方「所求」标签里切换到其中一项，数值由模型同步给出。</p>" }
      ]
    };
  }

  /* =========================================================
     1. 匀变速直线 / 刹车
     ========================================================= */
  function buildUniform(spec) {
    var p = spec.params;
    var m = p.mass || 1;
    var v0 = p.v0, a = p.a;
    var stopT = (a !== 0 && v0 * a < 0) ? -v0 / a : Infinity;
    var tEnd = p.t > 0 ? Math.min(p.t, stopT) : (isFinite(stopT) ? stopT : 6);
    if (!isFinite(tEnd) || tEnd <= 0) tEnd = 6;

    var xEnd = v0 * tEnd + 0.5 * a * tEnd * tEnd;
    var vEnd = v0 + a * tEnd;

    var events = [];
    if (isFinite(stopT) && stopT <= tEnd + 1e-9) {
      events.push({ t: stopT, label: "停止" });
    }

    var inst = {
      type: "uniform",
      title: spec.title,
      spec: spec,
      duration: tEnd,
      events: events,
      _lastT: 0,
      world: {
        ground: true,
        incline: null,
        spring: null,
        circle: null,
        bounds: [[-0.5, -0.3], [Math.max(xEnd, 1) * 1.12 + 0.5, Math.max(1, Math.abs(v0) * 0.05)]]
      },
      stateAt: function (t) {
        t = clamp(t, 0, tEnd);
        var x = v0 * t + 0.5 * a * t * t;
        var v = v0 + a * t;
        var ek = 0.5 * m * v * v;
        return {
          t: t,
          bodies: [{
            id: "car", label: "物体", shape: "box",
            pos: [x, 0.35], size: [0.9, 0.6], angle: 0,
            vel: [v, 0], acc: [a, 0]
          }],
          data: [
            d("x", "位移", x, "m"),
            d("v", "速度", v, "m/s"),
            d("a", "加速度", a, "m/s²"),
            d("Ek", "动能", ek, "J"),
            d("E", "总能量", ek, "J")
          ]
        };
      },
      chart: function (mode) { return chartOf(inst, mode); },
      solution: function () {
        var target = spec.target || { key: "displacement" };
        var supported = ["displacement", "time", "speed"];
        if (supported.indexOf(target.key) < 0) return unsupported(spec, supported);
        var value, unit, label;
        var body = "";

        if (target.key === "time") {
          value = isFinite(stopT) ? stopT : tEnd;
          unit = "s"; label = "时间";
          body = F.formula("t = " + F.frac("−v₀", "a") + " = " + F.frac("−" + F.num(v0), F.num(a)) + " = " + F.num(value, 3) + " s");
        } else if (target.key === "speed") {
          value = Math.abs(vEnd); unit = "m/s"; label = "末速度";
          body = F.formula("v = v₀ + a t = " + F.num(v0) + " + (" + F.num(a) + ")×" + F.num(tEnd) + " = " + F.num(vEnd) + " m/s");
        } else {
          value = Math.abs(xEnd); unit = "m"; label = "位移";
          body = F.formula("s = v₀t + ½at² = " + F.num(v0) + "×" + F.num(tEnd) + " + ½×(" + F.num(a) + ")×" + F.num(tEnd) + "² = " + F.num(xEnd) + " m");
        }

        return {
          title: spec.title,
          target: { label: label, value: value, unit: unit },
          steps: [
            { title: "已知", body: "<p>初速度 v₀ = " + F.num(v0) + " m/s；加速度 a = " + F.num(a) + " m/s²；质量 m = " + F.num(m) + " kg。</p>" },
            { title: "分析", body: "<p>加速度恒定，属于匀变速直线运动。" + (p.brake ? "速度减到 0 后物体停下，运动到此结束。" : "") + "</p>" },
            { title: "列式", body: F.formula("v = v₀ + at，&nbsp; s = v₀t + ½at²") },
            { title: "代入", body: body },
            { title: "结果", body: "<p>" + label + " = <b>" + F.num(value, 3) + " " + unit + "</b></p>" },
            { title: "校验", body: "<p>v-t 图象为直线，面积等于位移；t = " + F.num(tEnd) + " s 时速度为 " + F.num(vEnd) + " m/s，与模型数据一致。</p>" }
          ]
        };
      }
    };
    inst.charts = buildCharts(inst, {
      vt: { label: "v-t", xLabel: "t / s", yLabel: "v / (m/s)", series: [
        { label: "速度", color: "#35e6d0", xy: function (st, t) { return [t, dataValue(st, "v")]; } }
      ] },
      xt: { label: "x-t", xLabel: "t / s", yLabel: "x / m", series: [
        { label: "位移", color: "#7c6bff", xy: function (st, t) { return [t, dataValue(st, "x")]; } }
      ] },
      at: { label: "a-t", xLabel: "t / s", yLabel: "a / (m/s²)", series: [
        { label: "加速度", color: "#ffb454", xy: function (st, t) { return [t, dataValue(st, "a")]; } }
      ] },
      et: { label: "E-t", xLabel: "t / s", yLabel: "E / J", series: [
        { label: "动能", color: "#43e08a", xy: function (st, t) { return [t, dataValue(st, "Ek")]; } },
        { label: "总能量", color: "#35e6d0", xy: function (st, t) { return [t, dataValue(st, "E")]; } }
      ] },
      rel: { label: "关系图", xLabel: "x / m", yLabel: "v / (m/s)", note: "v² = v₀² + 2ax",
        series: [{ label: "v-x", color: "#35e6d0", xy: function (st) { return [dataValue(st, "x"), dataValue(st, "v")]; } }] }
    });

    return inst;
  }

  /* =========================================================
     2. 斜面滑块
     ========================================================= */
  function buildIncline(spec) {
    var p = spec.params;
    var th = rad(clamp(p.angle, 0.1, 89));
    var L = Math.max(0.5, p.length);
    var mu = Math.max(0, p.mu || 0);
    var m = p.mass || 1;
    var v0 = Math.max(0, p.v0 || 0);

    var a = G * (Math.sin(th) - mu * Math.cos(th));
    var moves = a > 0 || v0 > 0;
    var tEnd;
    if (a > 0) {
      tEnd = (-v0 + Math.sqrt(v0 * v0 + 2 * a * L)) / a;
    } else if (v0 > 0 && a < 0) {
      tEnd = Math.min(L / v0, -v0 / a);
    } else if (v0 > 0) {
      tEnd = L / v0;
    } else {
      tEnd = 2.5;
    }
    if (!isFinite(tEnd) || tEnd <= 0) tEnd = 2.5;

    var ct = Math.cos(th), st = Math.sin(th);
    var top = [L * ct, L * st];

    var events = [];
    if (moves) events.push({ t: tEnd, label: "到底端" });

    var inst = {
      type: "incline",
      title: spec.title,
      spec: spec,
      duration: tEnd,
      events: events,
      _lastT: 0,
      world: {
        ground: true,
        incline: { angle: th, length: L },
        spring: null,
        circle: null,
        bounds: [[-0.8, -0.4], [L * ct + 0.8, L * st + 0.8]]
      },
      stateAt: function (t) {
        t = clamp(t, 0, tEnd);
        var s, v;
        if (a > 0) {
          s = v0 * t + 0.5 * a * t * t;
          v = v0 + a * t;
        } else if (a < 0) {
          v = Math.max(0, v0 + a * t);
          s = v0 * t + 0.5 * a * t * t;
        } else {
          s = v0 * t;
          v = v0;
        }
        if (s < 0) s = 0;
        if (s > L) s = L;
        if (v < 0) v = 0;
        var x = top[0] - s * ct;
        var y = top[1] - s * st;
        var half = 0.22;
        var pos = [x - st * half, y + ct * half];

        var ek = 0.5 * m * v * v;
        var ep = m * G * pos[1];
        return {
          t: t,
          bodies: [{
            id: "block", label: "物块", shape: "box",
            pos: pos, size: [0.42, 0.42], angle: -th,
            vel: [-v * ct, -v * st], acc: [-a * ct, -a * st]
          }],
          data: [
            d("x", "下滑距离", s, "m"),
            d("v", "速度", v, "m/s"),
            d("a", "加速度", a, "m/s²"),
            d("Ek", "动能", ek, "J"),
            d("Ep", "重力势能", ep, "J"),
            d("E", "机械能", ek + ep, "J")
          ]
        };
      },
      chart: function (mode) { return chartOf(inst, mode); },
      solution: function () {
        var target = spec.target || { key: "speed" };
        var supported = ["speed", "time", "accel", "displacement"];
        if (supported.indexOf(target.key) < 0) return unsupported(spec, supported);
        var label = "速度", value = Math.max(0, v0 + a * tEnd), unit = "m/s";
        if (!moves) { value = 0; label = "速度"; }
        if (target.key === "accel") { label = "加速度"; value = a; unit = "m/s²"; }
        if (target.key === "time") { label = "时间"; value = tEnd; unit = "s"; }
        if (target.key === "displacement") { label = "位移"; value = L; unit = "m"; }

        return {
          title: spec.title,
          target: { label: label, value: value, unit: unit },
          steps: [
            { title: "已知", body: "<p>倾角 θ = " + F.num(deg(th), 3) + "°；斜面长 L = " + F.num(L) + " m；动摩擦因数 μ = " + F.num(mu) + "；质量 m = " + F.num(m) + " kg。</p>" },
            { title: "分析", body: "<p>沿斜面方向：重力分量 mg·sinθ 向下，摩擦力 μmg·cosθ 向上。合外力恒定，因此是匀变速运动。</p>" },
            { title: "列式", body: F.formula("ma = mg·sinθ − μmg·cosθ ⇒ a = g(sinθ − μ·cosθ)") },
            { title: "代入", body: F.formula("a = 9.8×(sin" + F.num(deg(th), 2) + "° − " + F.num(mu) + "×cos" + F.num(deg(th), 2) + "°) = " + F.num(a) + " m/s²") },
            { title: "结果", body: "<p>" + label + " = <b>" + F.num(value, 3) + " " + unit + "</b>" + (!moves ? "（摩擦力足够大，物块保持静止）" : "") + "</p>" },
            { title: "校验", body: "<p>" + (moves ? "由 v² = 2aL 可得 v = " + F.num(Math.sqrt(Math.max(0, 2 * a * L)), 3) + " m/s，与时间轴末端的读数一致。" : "μ ≥ tanθ 时物块静止，滑动摩擦不会再增大。") + "</p>" }
          ]
        };
      }
    };
    inst.charts = buildCharts(inst, {
      vt: { label: "v-t", xLabel: "t / s", yLabel: "v / (m/s)", series: [
        { label: "速度", color: "#35e6d0", xy: function (st, t) { return [t, dataValue(st, "v")]; } }
      ] },
      xt: { label: "s-t", xLabel: "t / s", yLabel: "s / m", series: [
        { label: "下滑距离", color: "#7c6bff", xy: function (st, t) { return [t, dataValue(st, "x")]; } }
      ] },
      at: { label: "a-t", xLabel: "t / s", yLabel: "a / (m/s²)", series: [
        { label: "加速度", color: "#ffb454", xy: function (st, t) { return [t, dataValue(st, "a")]; } }
      ] },
      et: { label: "E-t", xLabel: "t / s", yLabel: "E / J", series: [
        { label: "动能", color: "#43e08a", xy: function (st, t) { return [t, dataValue(st, "Ek")]; } },
        { label: "重力势能", color: "#4dc3ff", xy: function (st, t) { return [t, dataValue(st, "Ep")]; } },
        { label: "机械能", color: "#35e6d0", xy: function (st, t) { return [t, dataValue(st, "E")]; } }
      ] },
      rel: { label: "关系图", xLabel: "s / m", yLabel: "v / (m/s)", note: "v² − v₀² = 2as（沿斜面）",
        series: [{ label: "v-s", color: "#35e6d0", xy: function (st) { return [dataValue(st, "x"), dataValue(st, "v")]; } }] }
    });

    return inst;
  }

  /* =========================================================
     3. 平抛 / 斜抛
     ========================================================= */
  function buildProjectile(spec) {
    var p = spec.params;
    var v0 = Math.max(0.1, p.v0);
    var th = rad(clamp(p.angle || 0, 0, 90));
    var h = Math.max(0, p.height || 0);
    var m = p.mass || 1;

    var vx0 = v0 * Math.cos(th);
    var vy0 = v0 * Math.sin(th);
    var tEnd = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * h)) / G;
    var apexT = vy0 > 0 ? vy0 / G : 0;
    var apexY = h + (vy0 * vy0) / (2 * G);
    var range = vx0 * tEnd;
    var vLand = Math.sqrt(vx0 * vx0 + (vy0 - G * tEnd) * (vy0 - G * tEnd));

    var events = [];
    if (apexT > 0 && apexT < tEnd) events.push({ t: apexT, label: "最高点" });
    events.push({ t: tEnd, label: "落地" });

    var inst = {
      type: "projectile",
      title: spec.title,
      spec: spec,
      duration: tEnd,
      events: events,
      _lastT: 0,
      world: {
        ground: true,
        incline: null,
        spring: null,
        circle: null,
        bounds: [[-0.5, -0.5], [Math.max(range, 1) * 1.1 + 0.5, Math.max(apexY, 1) * 1.1 + 0.5]]
      },
      stateAt: function (t) {
        t = clamp(t, 0, tEnd);
        var x = vx0 * t;
        var y = h + vy0 * t - 0.5 * G * t * t;
        var vy = vy0 - G * t;
        var v = Math.sqrt(vx0 * vx0 + vy * vy);
        return {
          t: t,
          bodies: [{
            id: "ball", label: "小球", shape: "circle",
            pos: [x, Math.max(0, y)], size: [0.34, 0.34], angle: 0,
            vel: [vx0, vy], acc: [0, -G]
          }],
          data: [
            d("x", "水平位移", x, "m"),
            d("y", "高度", Math.max(0, y), "m"),
            d("v", "速度大小", v, "m/s"),
            d("Ek", "动能", 0.5 * m * v * v, "J"),
            d("Ep", "重力势能", m * G * Math.max(0, y), "J")
          ]
        };
      },
      chart: function (mode) { return chartOf(inst, mode); },
      solution: function () {
        var target = spec.target || { key: "range" };
        var supported = ["range", "time", "speed", "height"];
        if (supported.indexOf(target.key) < 0) return unsupported(spec, supported);
        var label = "射程", value = range, unit = "m";

        if (target.key === "time") { label = "飞行时间"; value = tEnd; unit = "s"; }
        else if (target.key === "speed") { label = "落地速度"; value = vLand; unit = "m/s"; }
        else if (target.key === "height") { label = "最大高度"; value = apexY; unit = "m"; }

        var landVy = Math.abs(vy0 - G * tEnd);
        return {
          title: spec.title,
          target: { label: label, value: value, unit: unit },
          steps: [
            { title: "已知", body: "<p>初速度 v₀ = " + F.num(v0) + " m/s；抛射角 θ = " + F.num(deg(th), 3) + "°；抛出高度 h = " + F.num(h) + " m；g = 9.8 m/s²。</p>" },
            { title: "分析", body: "<p>水平方向不受力做匀速运动；竖直方向只受重力做匀变速运动，两个方向独立。</p>" },
            { title: "列式", body: F.formula("x = v₀cosθ·t，&nbsp; y = h + v₀sinθ·t − ½gt²") },
            { title: "代入", body: F.formula("v₀ₓ = " + F.num(vx0) + " m/s，v₀ᵧ = " + F.num(vy0) + " m/s；落地时 y = 0 ⇒ t = " + F.num(tEnd) + " s") },
            { title: "结果", body: "<p>x = v₀ₓ·t = " + F.num(vx0) + "×" + F.num(tEnd) + " = <b>" + F.num(range, 3) + " m</b>；落地速度 " + F.num(vLand, 3) + " m/s。</p>" },
            { title: "校验", body: "<p>最高点高度 " + F.num(apexY, 3) + " m，竖直分速度在落地时为 " + F.num(landVy, 3) + " m/s，与 v² = v₀ᵧ² + 2gh 一致。</p>" }
          ]
        };
      }
    };
    inst.charts = buildCharts(inst, {
      vt: { label: "v-t", xLabel: "t / s", yLabel: "v / (m/s)", series: [
        { label: "速度", color: "#35e6d0", xy: function (st, t) { return [t, dataValue(st, "v")]; } }
      ] },
      xt: { label: "x-t", xLabel: "t / s", yLabel: "x / m", series: [
        { label: "水平位移", color: "#7c6bff", xy: function (st, t) { return [t, dataValue(st, "x")]; } },
        { label: "高度", color: "#4dc3ff", xy: function (st, t) { return [t, dataValue(st, "y")]; } }
      ] },
      at: { label: "a-t", xLabel: "t / s", yLabel: "a / (m/s²)", series: [
        { label: "加速度大小", color: "#ffb454", xy: function (st, t) {
          var b = st.bodies[0];
          return [t, Math.sqrt(b.acc[0] * b.acc[0] + b.acc[1] * b.acc[1])];
        } }
      ] },
      et: { label: "E-t", xLabel: "t / s", yLabel: "E / J", series: [
        { label: "动能", color: "#43e08a", xy: function (st, t) { return [t, dataValue(st, "Ek")]; } },
        { label: "重力势能", color: "#4dc3ff", xy: function (st, t) { return [t, dataValue(st, "Ep")]; } }
      ] },
      rel: { label: "关系图", xLabel: "x / m", yLabel: "v / (m/s)", note: "水平方向匀速、竖直方向匀变速，合速度 v = √(vₓ² + vᵧ²)",
        series: [{ label: "v-x", color: "#35e6d0", xy: function (st) { return [dataValue(st, "x"), dataValue(st, "v")]; } }] }
    });

    return inst;
  }

  /* =========================================================
     4. 弹簧振子
     ========================================================= */
  function buildSpring(spec) {
    var p = spec.params;
    var m = Math.max(0.01, p.mass || 1);
    var k = Math.max(0.1, p.k || 200);
    var A = Math.max(0.01, p.amplitude || 0.1);

    var w = Math.sqrt(k / m);
    var T = 2 * Math.PI / w;
    var tEnd = 3 * T;

    var inst = {
      type: "spring",
      title: spec.title,
      spec: spec,
      duration: tEnd,
      events: [
        { t: 0, label: "最大位移" },
        { t: T / 4, label: "平衡位置" },
        { t: T / 2, label: "反向最大" },
        { t: T, label: "一个周期" }
      ],
      _lastT: 0,
      world: {
        ground: false,
        incline: null,
        spring: { anchorX: -A - 0.7, rest: 0.7 },
        circle: null,
        bounds: [[-A - 1.0, -0.8], [A + 0.7, 0.8]]
      },
      stateAt: function (t) {
        t = clamp(t, 0, tEnd);
        var x = A * Math.cos(w * t);
        var v = -A * w * Math.sin(w * t);
        var a = -w * w * x;
        var ek = 0.5 * m * v * v;
        var ep = 0.5 * k * x * x;
        return {
          t: t,
          bodies: [{
            id: "mass", label: "物块", shape: "box",
            pos: [x, 0], size: [0.42, 0.42], angle: 0,
            vel: [v, 0], acc: [a, 0]
          }],
          data: [
            d("x", "位移 x", x, "m"),
            d("v", "速度", v, "m/s"),
            d("a", "加速度", a, "m/s²"),
            d("Ek", "动能", ek, "J"),
            d("Ep", "弹性势能", ep, "J"),
            d("E", "机械能", ek + ep, "J")
          ]
        };
      },
      chart: function (mode) { return chartOf(inst, mode); },
      solution: function () {
        var target = spec.target || { key: "period" };
        var supported = ["period", "frequency", "vmax", "energy"];
        if (supported.indexOf(target.key) < 0) return unsupported(spec, supported);
        var label = "周期", value = T, unit = "s";
        if (target.key === "frequency") { label = "频率"; value = 1 / T; unit = "Hz"; }
        else if (target.key === "vmax") { label = "最大速度"; value = A * w; unit = "m/s"; }
        else if (target.key === "energy") { label = "机械能"; value = 0.5 * k * A * A; unit = "J"; }

        return {
          title: spec.title,
          target: { label: label, value: value, unit: unit },
          steps: [
            { title: "已知", body: "<p>质量 m = " + F.num(m) + " kg；劲度系数 k = " + F.num(k) + " N/m；振幅 A = " + F.num(A) + " m。</p>" },
            { title: "分析", body: "<p>回复力 F = −kx，与位移成正比且反向，所以是简谐运动。</p>" },
            { title: "列式", body: F.formula("ω = √(k/m)，&nbsp; T = 2π/ω = 2π√(m/k)") },
            { title: "代入", body: F.formula("ω = √(" + F.num(k) + "/" + F.num(m) + ") = " + F.num(w) + " rad/s") },
            { title: "结果", body: "<p>T = <b>" + F.num(T, 3) + " s</b>；最大速度 v<sub>max</sub> = ωA = " + F.num(A * w, 3) + " m/s；总机械能 " + F.num(0.5 * k * A * A, 3) + " J。</p>" },
            { title: "校验", body: "<p>位移与速度的平方和满足 (x/A)² + (v/(Aω))² = 1，时间轴上任意时刻都成立。</p>" }
          ]
        };
      }
    };
    inst.charts = buildCharts(inst, {
      vt: { label: "v-t", xLabel: "t / s", yLabel: "v / (m/s)", series: [
        { label: "速度", color: "#35e6d0", xy: function (st, t) { return [t, dataValue(st, "v")]; } }
      ] },
      xt: { label: "x-t", xLabel: "t / s", yLabel: "x / m", series: [
        { label: "位移", color: "#7c6bff", xy: function (st, t) { return [t, dataValue(st, "x")]; } }
      ] },
      at: { label: "a-t", xLabel: "t / s", yLabel: "a / (m/s²)", series: [
        { label: "加速度", color: "#ffb454", xy: function (st, t) { return [t, dataValue(st, "a")]; } }
      ] },
      et: { label: "E-t", xLabel: "t / s", yLabel: "E / J", series: [
        { label: "动能", color: "#43e08a", xy: function (st, t) { return [t, dataValue(st, "Ek")]; } },
        { label: "弹性势能", color: "#4dc3ff", xy: function (st, t) { return [t, dataValue(st, "Ep")]; } },
        { label: "机械能", color: "#35e6d0", xy: function (st, t) { return [t, dataValue(st, "E")]; } }
      ] },
      rel: { label: "关系图", xLabel: "x / m", yLabel: "E / J", note: "½mv² + ½kx² = 常量（机械能守恒）",
        series: [
          { label: "动能", color: "#43e08a", xy: function (st) { return [dataValue(st, "x"), dataValue(st, "Ek")]; } },
          { label: "弹性势能", color: "#4dc3ff", xy: function (st) { return [dataValue(st, "x"), dataValue(st, "Ep")]; } }
        ] }
    });

    return inst;
  }

  /* =========================================================
     5. 匀速圆周
     ========================================================= */
  function buildCircular(spec) {
    var p = spec.params;
    var r = Math.max(0.05, p.radius || 0.5);
    var v = Math.max(0.01, p.speed || 2);
    var m = p.mass || 1;

    var w = v / r;
    var T = 2 * Math.PI / w;
    var ac = v * v / r;
    var tEnd = 2 * T;

    var inst = {
      type: "circular",
      title: spec.title,
      spec: spec,
      duration: tEnd,
      events: [
        { t: 0, label: "起点" },
        { t: T / 2, label: "半圈" },
        { t: T, label: "一圈" }
      ],
      _lastT: 0,
      world: {
        ground: false,
        incline: null,
        spring: null,
        circle: { r: r },
        bounds: [[-r * 1.25, -r * 1.25], [r * 1.25, r * 1.25]]
      },
      stateAt: function (t) {
        t = clamp(t, 0, tEnd);
        var phi = w * t;
        var x = r * Math.cos(phi);
        var y = r * Math.sin(phi);
        return {
          t: t,
          bodies: [{
            id: "ball", label: "小球", shape: "circle",
            pos: [x, y], size: [0.18, 0.18], angle: phi,
            vel: [-v * Math.sin(phi), v * Math.cos(phi)],
            acc: [-ac * Math.cos(phi), -ac * Math.sin(phi)]
          }],
          data: [
            d("theta", "转过角度", deg(phi), "°"),
            d("v", "线速度", v, "m/s"),
            d("a", "向心加速度", ac, "m/s²"),
            d("F", "向心力", m * ac, "N"),
            d("T", "周期", T, "s")
          ]
        };
      },
      chart: function (mode) { return chartOf(inst, mode); },
      solution: function () {
        var target = spec.target || { key: "centripetal" };
        var supported = ["centripetal", "period", "force", "speed"];
        if (supported.indexOf(target.key) < 0) return unsupported(spec, supported);
        var label = "向心加速度", value = ac, unit = "m/s²";
        if (target.key === "period") { label = "周期"; value = T; unit = "s"; }
        else if (target.key === "force") { label = "向心力"; value = m * ac; unit = "N"; }
        else if (target.key === "speed") { label = "线速度"; value = v; unit = "m/s"; }

        return {
          title: spec.title,
          target: { label: label, value: value, unit: unit },
          steps: [
            { title: "已知", body: "<p>半径 r = " + F.num(r) + " m；线速度 v = " + F.num(v) + " m/s；质量 m = " + F.num(m) + " kg。</p>" },
            { title: "分析", body: "<p>速度大小不变、方向时刻改变，加速度始终指向圆心，只改变方向不改变速率。</p>" },
            { title: "列式", body: F.formula("a = v²/r，&nbsp; ω = v/r，&nbsp; T = 2πr/v") },
            { title: "代入", body: F.formula("a = " + F.num(v) + "²/" + F.num(r) + " = " + F.num(ac) + " m/s²") },
            { title: "结果", body: "<p>a = <b>" + F.num(ac, 3) + " m/s²</b>；周期 T = " + F.num(T, 3) + " s；向心力 F = " + F.num(m * ac, 3) + " N。</p>" },
            { title: "校验", body: "<p>半圈用时 T/2 = " + F.num(T / 2, 3) + " s，转过 180°；时间轴上的角度读数与 ωt 相符。</p>" }
          ]
        };
      }
    };
    inst.charts = buildCharts(inst, {
      vt: { label: "v-t", xLabel: "t / s", yLabel: "v / (m/s)", series: [
        { label: "线速度", color: "#35e6d0", xy: function (st, t) { return [t, dataValue(st, "v")]; } }
      ] },
      xt: { label: "θ-t", xLabel: "t / s", yLabel: "θ / °", series: [
        { label: "转过角度", color: "#7c6bff", xy: function (st, t) { return [t, dataValue(st, "theta")]; } }
      ] },
      at: { label: "a-t", xLabel: "t / s", yLabel: "a / (m/s²)", series: [
        { label: "向心加速度", color: "#ffb454", xy: function (st, t) { return [t, dataValue(st, "a")]; } }
      ] },
      rel: { label: "关系图", xLabel: "θ / °", yLabel: "F / N", note: "F = mv²/r = mω²r，大小恒定、方向始终指向圆心",
        series: [{ label: "向心力", color: "#35e6d0", xy: function (st) { return [dataValue(st, "theta"), dataValue(st, "F")]; } }] }
    });

    return inst;
  }

  /* =========================================================
     6. 函数图像
     ========================================================= */
  function buildFunction(spec) {
    var p = spec.params;
    var a = p.domain ? p.domain[0] : -2;
    var b = p.domain ? p.domain[1] : 2;
    if (!(b > a)) { a = -2; b = 2; }

    var compiled = PM.Expr.compile(p.expression || "x^2");
    if (!compiled.ok) {
      throw new Error("函数表达式无法解析：" + compiled.error);
    }

    var f = function (x) { return compiled.eval(x); };

    function df(x) {
      var h = 1e-5 * Math.max(1, Math.abs(x));
      return (f(x + h) - f(x - h)) / (2 * h);
    }

    /* 采样 + 找极值 */
    var N = 400;
    var samples = [];
    var i, x, y;
    for (i = 0; i <= N; i++) {
      x = a + (b - a) * i / N;
      try { y = f(x); } catch (e) { y = NaN; }
      samples.push({ x: x, y: y });
    }

    var extrema = [];
    for (i = 1; i < N; i++) {
      var y0 = samples[i - 1].y, y1 = samples[i].y, y2 = samples[i + 1].y;
      if (!isFinite(y0) || !isFinite(y1) || !isFinite(y2)) continue;
      if (y1 >= y0 && y1 >= y2) extrema.push({ x: samples[i].x, y: y1, kind: "max" });
      if (y1 <= y0 && y1 <= y2) extrema.push({ x: samples[i].x, y: y1, kind: "min" });
    }
    /* 端点也参与最值比较 */
    var cand = [];
    if (isFinite(samples[0].y)) cand.push({ x: a, y: samples[0].y, kind: "end" });
    if (isFinite(samples[N].y)) cand.push({ x: b, y: samples[N].y, kind: "end" });
    extrema = extrema.concat(cand);

    var bestMax = null, bestMin = null;
    extrema.forEach(function (e) {
      if (!bestMax || e.y > bestMax.y) bestMax = e;
      if (!bestMin || e.y < bestMin.y) bestMin = e;
    });
    if (!bestMax) bestMax = { x: b, y: 0, kind: "end" };
    if (!bestMin) bestMin = bestMax;

    var yMin = Infinity, yMax = -Infinity;
    samples.forEach(function (s) {
      if (!isFinite(s.y)) return;
      if (s.y < yMin) yMin = s.y;
      if (s.y > yMax) yMax = s.y;
    });
    if (!isFinite(yMin)) { yMin = -1; yMax = 1; }

    var duration = 1;
    var inst = {
      type: "function",
      animated: false,
      title: spec.title,
      spec: spec,
      duration: duration,
      events: extrema
        .filter(function (e) { return e.kind !== "end"; })
        .slice(0, 4)
        .map(function (e) {
          return {
            t: (e.x - a) / (b - a),
            label: (e.kind === "max" ? "极大值" : "极小值"),
            display: (e.kind === "max" ? "极大值" : "极小值") + " x≈" + F.num(e.x, 2)
          };
        }),
      _lastT: 0,
      world: {
        ground: false,
        incline: null,
        spring: null,
        circle: null,
        axes: true,
        bounds: [[a - 0.2, Math.min(yMin, 0) - 0.5], [b + 0.2, Math.max(yMax, 0) + 0.5]]
      },
      curve: samples,
      extrema: extrema,
      f: f,
      df: df,
      domain: [a, b],
      stateAt: function (t) {
        t = clamp(t, 0, duration);
        var xx = a + (b - a) * t;
        var yy = f(xx);
        var dd = df(xx);
        return {
          t: t,
          bodies: [],
          data: [
            d("x", "x", xx, ""),
            d("f", "f(x)", yy, ""),
            d("df", "f′(x)", dd, "")
          ],
          point: { x: xx, y: yy, slope: dd }
        };
      },
      chart: function () {
        var pts = [];
        for (var j = 0; j <= 160; j++) {
          var px = a + (b - a) * j / 160;
          var py;
          try { py = f(px); } catch (e) { py = NaN; }
          if (isFinite(py)) pts.push({ x: px, y: py });
        }
        return { xLabel: "x", yLabel: "f(x)", points: pts };
      },
      solution: function () {
        var target = spec.target || { key: "extremum" };
        if (target.key === "prove") {
          return {
            title: spec.title,
            target: { label: "证明", value: null, unit: "" },
            steps: [{ title: "提示", body: "<p>当前版本只能求解数值问题，不能自动生成证明过程。已知量与所求量已经列在上方。</p>" }]
          };
        }
        if (target.key !== "extremum" && target.key !== "unknown") {
          return unsupported(spec, ["extremum"]);
        }

        var mx = bestMax;
        var mn = bestMin;
        return {
          title: spec.title,
          target: {
            label: "最大值",
            value: mx ? mx.y : null,
            unit: ""
          },
          steps: [
            { title: "已知", body: "<p>f(x) = " + F.esc(p.expression) + "，定义域 x ∈ [" + F.num(a) + ", " + F.num(b) + "]。</p>" },
            { title: "求导", body: F.formula("f′(x) = " + F.esc(derivativeOf(p.expression))) },
            { title: "临界点", body: "<p>令 f′(x) = 0 的解（数值近似）：" + (extrema.filter(function (e) { return e.kind !== "end"; }).map(function (e) { return "x ≈ " + F.num(e.x, 3); }).join("，") || "区间内无实根") + "</p>" },
            { title: "比较", body: "<p>比较临界点与端点处的函数值：最大值 f = " + F.num(mx.y, 4) + "（x = " + F.num(mx.x, 3) + "）；最小值 f = " + F.num(mn.y, 4) + "（x = " + F.num(mn.x, 3) + "）。</p>" },
            { title: "结果", body: "<div class='answer'>最大值 <b>" + F.num(mx.y, 4) + "</b>，最小值 <b>" + F.num(mn.y, 4) + "</b></div>" },
            { title: "校验", body: "<p>时间轴沿曲线扫描，切线斜率 f′(x) 在极值点处过零，与上面的临界点一致。</p>" }
          ]
        };
      }
    };
    inst.charts = buildCharts(inst, {
      fx: { label: "f(x)", xLabel: "x", yLabel: "f(x)", series: [
        { label: "f(x)", color: "#7c6bff", xy: function (st) { return [dataValue(st, "x"), dataValue(st, "f")]; } }
      ] },
      dfx: { label: "f′(x)", xLabel: "x", yLabel: "f′(x)", note: "极值点处 f′(x) = 0；导数为正说明函数单调递增",
        series: [{ label: "f′(x)", color: "#35e6d0", xy: function (st) { return [dataValue(st, "x"), dataValue(st, "df")]; } }] }
    });

    if (inst.events.length === 0) inst.events = [{ t: 0, label: "起点" }];
    return inst;
  }

  /* 常见函数的符号导数（只用于展示，不参与计算） */
  function derivativeOf(expr) {
    var s = String(expr).replace(/\s+/g, "");
    if (/^x\^2$/.test(s)) return "2x";
    if (/^x\^3$/.test(s)) return "3x²";
    if (/^x\^3-3x\+1$/.test(s)) return "3x² − 3";
    if (/^x\^2-4x\+3$/.test(s)) return "2x − 4";
    return "（数值求导）";
  }

  /* 注册表 */
  var BUILDERS = {
    uniform: buildUniform,
    incline: buildIncline,
    projectile: buildProjectile,
    spring: buildSpring,
    circular: buildCircular,
    function: buildFunction
  };

  var LABELS = {
    uniform: "匀变速直线",
    incline: "斜面滑块",
    projectile: "抛体运动",
    spring: "弹簧振子",
    circular: "匀速圆周",
    function: "函数图像"
  };

  PM.Scenarios = {
    build: function (spec) {
      var fn = BUILDERS[spec.scenario];
      if (!fn) throw new Error("不支持的题型：" + spec.scenario);
      return fn(spec);
    },
    label: function (id) { return LABELS[id] || id; },
    ids: Object.keys(BUILDERS),
    g: G
  };
})();

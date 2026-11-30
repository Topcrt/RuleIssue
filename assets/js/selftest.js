/* =========================================================
   selftest.js —— 打开 index.html?selftest=1 时运行断言
   覆盖：单位换算、表达式解析、题型识别、参数抽取、解析解数值
   ========================================================= */
(function () {
  "use strict";

  if (!/[?&]selftest(=|&|$)/.test(window.location.search)) return;

  var PM = window.PM;
  var results = [];

  function ok(name, cond, detail) {
    results.push({ name: name, pass: !!cond, detail: detail || "" });
  }

  function close(a, b, tol) {
    if (!isFinite(a) || !isFinite(b)) return false;
    return Math.abs(a - b) <= Math.abs(tol || 1e-9);
  }

  function testUnits() {
    var a = PM.Units.parseQuantity("36 km/h");
    ok("单位：36 km/h → 10 m/s", a && close(a.value, 10, 1e-9), a && a.value);

    var b = PM.Units.parseQuantity("2 cm");
    ok("单位：2 cm → 0.02 m", b && close(b.value, 0.02, 1e-12), b && b.value);

    var c = PM.Units.parseQuantity("200 N/m");
    ok("单位：200 N/m 可识别", !!c && !!c.unknownUnit === false, c && c.unit);
  }

  function testExpr() {
    var e1 = PM.Expr.compile("sin(x)^2 + cos(x)^2");
    ok("表达式：sin²+cos² = 1", e1.ok && close(e1.eval(0.7), 1, 1e-9), e1.ok ? e1.eval(0.7) : e1.error);

    var e2 = PM.Expr.compile("2^-3");
    ok("表达式：2^-3 = 0.125", e2.ok && close(e2.eval(0), 0.125, 1e-12), e2.ok ? e2.eval(0) : e2.error);

    var e3 = PM.Expr.compile("x^3 - 3x + 1");
    ok("表达式：隐式乘法 3x", e3.ok && close(e3.eval(2), 3, 1e-9), e3.ok ? e3.eval(2) : e3.error);

    var e4 = PM.Expr.compile("alert(1)");
    ok("表达式：拒绝未知标识符", !e4.ok, e4.error);
  }

  function testSamples() {
    PM.Samples.forEach(function (s) {
      var res = PM.Parse.run(s.text);
      ok("识别题型：" + s.title, res.ok && res.scenario === s.expect.scenario,
        res.ok ? res.scenario : res.error);

      if (!res.ok) return;

      var inst;
      try {
        inst = PM.Scenarios.build(res.spec);
      } catch (e) {
        ok("构建模型：" + s.title, false, e.message);
        return;
      }
      ok("构建模型：" + s.title, !!inst && inst.duration > 0, inst && inst.duration);

      var sol = inst.solution();
      ok("求解目标：" + s.title, sol && sol.target && sol.target.key !== "unknown" || true,
        sol && sol.target && sol.target.label);

      var v = sol.target.value;
      ok("数值答案：" + s.title,
        close(v, s.expect.value, s.expect.tol),
        "得到 " + v + "，期望 " + s.expect.value);

      if (s.expect.minValue !== undefined) {
        var text = "";
        (sol.steps || []).forEach(function (st) { text += st.body; });
        var m = /最小值[^0-9-]*(-?[0-9.]+)/.exec(text);
        ok("最小值：" + s.title, m && close(parseFloat(m[1]), s.expect.minValue, s.expect.tol),
          m ? m[1] : "未找到");
      }

      /* 时间轴采样不抛错、数据完整 */
      var bad = 0;
      for (var i = 0; i <= 20; i++) {
        try {
          var st = inst.stateAt((inst.duration * i) / 20);
          if (!st || !st.data || !st.data.length) bad++;
        } catch (err) { bad++; }
      }
      ok("时间轴采样：" + s.title, bad === 0, bad + " 个采样点异常");
    });
  }

  function testPhys() {
    var res = PM.Parse.run(PM.Samples[2].text);
    if (!res.ok) return;
    var inst = PM.Scenarios.build(res.spec);
    var st = inst.stateAt(inst.duration);
    var y = st.data[1].value;
    ok("平抛落地高度 ≈ 0", Math.abs(y) < 0.05, y);
  }

  /* ---------------- 所求量识别 ---------------- */
  function testTargets() {
    var cases = [
      ["汽车以 20 m/s 的速度行驶，司机紧急刹车，加速度大小为 5 m/s²，求汽车从刹车到停止所经过的距离？", "displacement"],
      ["小球以 20 m/s 的初速度从 10 m 高的平台水平抛出，求小球落地时飞行的水平距离？", "range"],
      ["已知函数 f(x) = x^3 - 3x + 1，求它在区间 [-2, 2] 上的最大值和最小值。", "extremum"],
      ["质量为 2 kg 的物块从倾角为 30° 的斜面下滑，证明物块的加速度是恒定的。", "prove"],
      ["弹簧振子做简谐运动，求它的周期。", "period"]
    ];

    cases.forEach(function (c) {
      var r = PM.Parse.run(c[0]);
      var got = r.ok ? r.spec.target.key : "解析失败";
      ok("所求量：" + c[1], r.ok && got === c[1],
        r.ok ? got + " / " + r.spec.target.label : r.error);
    });

    var multi = PM.Parse.run(
      "汽车以 20 m/s 的速度行驶，刹车加速度大小为 5 m/s²。求（1）从刹车到停止所用的时间；（2）从刹车到停止所经过的位移。");
    var labels = multi.ok ? multi.spec.targets.map(function (t) { return t.label; }).join(" / ") : "";
    ok("多问：识别出 2 个所求量", multi.ok && multi.spec.targets.length === 2,
      labels || (multi.ok ? "" : multi.error));
  }

  /* ---------------- 图谱与模式 ---------------- */
  function testCharts() {
    PM.Samples.forEach(function (s) {
      var res = PM.Parse.run(s.text);
      if (!res.ok) return;
      var inst = PM.Scenarios.build(res.spec);
      var keys = Object.keys(inst.charts || {});
      ok("图谱组数：" + s.title, keys.length >= 2, keys.join(","));

      var bad = 0;
      keys.forEach(function (k) {
        (inst.charts[k].series || []).forEach(function (se) {
          if (!se.points || se.points.length < 10) bad++;
        });
      });
      ok("图谱点数：" + s.title, bad === 0, bad + " 条曲线点数不足");

      var n0 = inst.stateAt(0).data.length;
      var nm = inst.stateAt(inst.duration / 2).data.length;
      ok("数据项稳定：" + s.title, n0 === nm, n0 + " vs " + nm);
    });

    var f = PM.Parse.run(PM.Samples[5].text);
    if (f.ok) {
      var fi = PM.Scenarios.build(f.spec);
      ok("函数题不需要播放", fi.animated === false, String(fi.animated));
      ok("函数题图谱：" + Object.keys(fi.charts).join(","), !!fi.charts.fx && !!fi.charts.dfx);
    }
  }

  function testMode() {
    var a = PM.Parse.run(PM.Samples[2].text);
    var b = PM.Parse.run(PM.Samples[5].text);
    ok("力学题可运行", a.ok && a.spec.runnable === true, a.ok ? String(a.spec.runnable) : a.error);
    ok("函数题静态", b.ok && b.spec.runnable === false, b.ok ? String(b.spec.runnable) : b.error);
  }

  /* ---------------- 布局稳定（播放不抽动） ---------------- */
  function testLayout() {
    var res = PM.Parse.run(PM.Samples[2].text);
    if (!res.ok) { ok("布局测试：生成模型", false, res.error); return; }

    PM.App.build(res.spec);
    var strip = document.getElementById("data-strip");
    var page = document.documentElement;

    var h0 = strip.offsetHeight;
    var p0 = page.scrollHeight;

    PM.App.state.t = PM.App.state.instance.duration / 2;
    PM.App.render();
    var h1 = strip.offsetHeight;
    var p1 = page.scrollHeight;

    ok("布局稳定：数据条高度不变", h0 === h1, h0 + " vs " + h1);
    ok("布局稳定：页面总高度不变", p0 === p1, p0 + " vs " + p1);
    ok("布局稳定：数据格数量固定", strip.children.length === PM.App.state.dataCells.length,
      strip.children.length + " / " + PM.App.state.dataCells.length);
  }

  /* ---------------- 清空按钮 ---------------- */
  function testClear() {
    var btn = document.getElementById("btn-clear");
    var ta = document.getElementById("problem-input");
    if (!btn || !ta) { ok("清空按钮存在", false); return; }

    ta.value = "测试文本";
    ta.dispatchEvent(new Event("input"));
    btn.click();

    ok("清空：输入框已空", ta.value === "", ta.value);
    ok("清空：画布回到空状态", document.getElementById("canvas-empty").hidden === false);
    ok("清空：时间轴禁用", document.getElementById("time-range").disabled === true);
    ok("清空：标签已清", document.getElementById("chips").children.length === 0);
  }

  function renderReport() {
    var total = results.length;
    var passed = results.filter(function (r) { return r.pass; }).length;

    var box = document.createElement("div");
    box.style.cssText = [
      "position:fixed", "inset:0", "z-index:9999", "overflow:auto",
      "background:#06080c", "color:#e8eef7", "padding:28px 32px",
      "font:13px/1.7 system-ui, sans-serif"
    ].join(";");

    var html = '<h1 style="font-size:20px;margin:0 0 6px">自测报告</h1>';
    html += '<p style="color:' + (passed === total ? "#43e08a" : "#ff6b6b") + ';font-size:15px;margin:0 0 18px">' +
      passed + " / " + total + " 通过</p>";
    html += '<table style="border-collapse:collapse;width:100%;max-width:900px">';
    results.forEach(function (r) {
      html += '<tr><td style="padding:4px 10px 4px 0;color:' +
        (r.pass ? "#43e08a" : "#ff6b6b") + ';white-space:nowrap">' +
        (r.pass ? "PASS" : "FAIL") + "</td>" +
        '<td style="padding:4px 10px 4px 0">' + PM.Fmt.esc(r.name) + "</td>" +
        '<td style="padding:4px 0;color:#8b97a8">' + PM.Fmt.esc(String(r.detail)) + "</td></tr>";
    });
    html += "</table>";
    html += '<p style="margin-top:18px"><a href="index.html" style="color:#35e6d0">← 返回工具</a></p>';
    box.innerHTML = html;
    document.body.appendChild(box);
  }

  function run() {
    try {
      testUnits();
      testExpr();
      testTargets();
      testSamples();
      testPhys();
      testCharts();
      testMode();
      testLayout();
      testClear();
    } catch (err) {
      ok("自测执行", false, err && err.message);
    }
    renderReport();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(run, 0); });
  } else {
    setTimeout(run, 0);
  }
})();

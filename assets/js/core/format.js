/* =========================================================
   format.js —— 数字格式化与公式拼装（纯 HTML/CSS，不依赖 KaTeX）
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});

  function num(v, sig) {
    sig = sig || 3;
    if (v === null || v === undefined || !isFinite(v)) return "—";
    if (Math.abs(v) < 1e-12) return "0";
    var abs = Math.abs(v);
    if (abs >= 1e5 || abs < 1e-3) {
      return v.toExponential(sig - 1).replace(/\.?0+e/, "e");
    }
    var s = v.toPrecision(sig);
    if (s.indexOf("e") >= 0) return s;
    if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s;
  }

  function withUnit(v, unit, sig) {
    var n = num(v, sig);
    return unit ? n + " " + unit : n;
  }

  /* 常用符号 */
  var SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵",
              "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };

  function supText(s) {
    return String(s).split("").map(function (c) { return SUP[c] || c; }).join("");
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function frac(a, b) {
    return '<span class="frac"><span class="num">' + a + "</span>" +
           '<span class="den">' + b + "</span></span>";
  }

  function sqrt(inner) {
    return "√(" + inner + ")";
  }

  function formula(html) {
    return '<div class="formula">' + html + "</div>";
  }

  /* 带下标的变量：v0 -> v₀ */
  var SUB = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
              "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉" };
  function sub(s) {
    return String(s).split("").map(function (c) { return SUB[c] || c; }).join("");
  }

  PM.Fmt = {
    num: num,
    withUnit: withUnit,
    sup: supText,
    sub: sub,
    frac: frac,
    sqrt: sqrt,
    formula: formula,
    esc: esc
  };
})();

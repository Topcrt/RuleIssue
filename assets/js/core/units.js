/* =========================================================
   units.js —— 单位识别与换算（全部换到 SI）
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});

  /* 归一化单位写法：m/s²、m/s^2、M/S2 都认 */
  function normalize(unit) {
    if (!unit) return "";
    return String(unit)
      .trim()
      .replace(/[²]/g, "2")
      .replace(/\^/g, "")
      .replace(/·/g, "*")
      .replace(/＊/g, "*")
      .replace(/／/g, "/")
      .replace(/\s+/g, "")
      .toLowerCase()
      .replace(/度|°c?$/g, "°");
  }

  /* 单位 -> { kind, factor(到 SI), label } */
  var TABLE = {
    // 长度
    m: { kind: "length", f: 1, label: "m" },
    cm: { kind: "length", f: 0.01, label: "m" },
    mm: { kind: "length", f: 0.001, label: "m" },
    dm: { kind: "length", f: 0.1, label: "m" },
    km: { kind: "length", f: 1000, label: "m" },
    米: { kind: "length", f: 1, label: "m" },
    厘米: { kind: "length", f: 0.01, label: "m" },
    千米: { kind: "length", f: 1000, label: "m" },

    // 时间
    s: { kind: "time", f: 1, label: "s" },
    ms: { kind: "time", f: 0.001, label: "s" },
    min: { kind: "time", f: 60, label: "s" },
    h: { kind: "time", f: 3600, label: "s" },
    秒: { kind: "time", f: 1, label: "s" },
    分钟: { kind: "time", f: 60, label: "s" },
    小时: { kind: "time", f: 3600, label: "s" },

    // 质量
    kg: { kind: "mass", f: 1, label: "kg" },
    g: { kind: "mass", f: 0.001, label: "kg" },
    mg: { kind: "mass", f: 1e-6, label: "kg" },
    t: { kind: "mass", f: 1000, label: "kg" },
    千克: { kind: "mass", f: 1, label: "kg" },
    克: { kind: "mass", f: 0.001, label: "kg" },

    // 速度
    "m/s": { kind: "speed", f: 1, label: "m/s" },
    "cm/s": { kind: "speed", f: 0.01, label: "m/s" },
    "mm/s": { kind: "speed", f: 0.001, label: "m/s" },
    "km/h": { kind: "speed", f: 1 / 3.6, label: "m/s" },
    "km/s": { kind: "speed", f: 1000, label: "m/s" },
    "km/min": { kind: "speed", f: 1000 / 60, label: "m/s" },

    // 加速度
    "m/s2": { kind: "accel", f: 1, label: "m/s²" },
    "cm/s2": { kind: "accel", f: 0.01, label: "m/s²" },
    g2: { kind: "accel", f: 1, label: "m/s²" },

    // 力
    n: { kind: "force", f: 1, label: "N" },
    kn: { kind: "force", f: 1000, label: "N" },
    牛: { kind: "force", f: 1, label: "N" },

    // 劲度系数
    "n/m": { kind: "stiffness", f: 1, label: "N/m" },

    // 能量
    j: { kind: "energy", f: 1, label: "J" },
    kj: { kind: "energy", f: 1000, label: "J" },
    焦: { kind: "energy", f: 1, label: "J" },

    // 角度（保留度数，不转弧度；换算到度）
    "°": { kind: "angle", f: 1, label: "°" },
    deg: { kind: "angle", f: 1, label: "°" },
    rad: { kind: "angle", f: 180 / Math.PI, label: "°" }
  };

  /* 中文场景里常见的无单位量词 */
  var NAMED = { 米: "m", 秒: "s", 千克: "kg", 克: "g", 度: "°" };

  function lookup(unit) {
    var key = normalize(unit);
    if (NAMED[key]) key = normalize(NAMED[key]);
    return TABLE[key] || null;
  }

  /* 把 "20 km/h" 这种数字+单位换算成 SI */
  function toSI(value, unit) {
    var row = lookup(unit);
    if (!row) return null;
    return { value: value * row.f, kind: row.kind, unit: row.label };
  }

  /* 解析 "20m/s" / "36 km/h" 这样的组合串 */
  var QTY_RE = /^\s*([+-]?\d+(?:\.\d+)?)\s*([a-zA-Zµ°/\^²·中米秒千克焦牛]*)\s*$/;

  function parseQuantity(text) {
    var m = QTY_RE.exec(String(text || ""));
    if (!m) return null;
    var num = parseFloat(m[1]);
    if (!isFinite(num)) return null;
    var rawUnit = m[2] || "";
    if (!rawUnit) return { value: num, kind: "number", unit: "" };
    var si = toSI(num, rawUnit);
    if (!si) return { value: num, kind: "number", unit: rawUnit, unknownUnit: true };
    return { value: si.value, kind: si.kind, unit: si.unit, rawUnit: rawUnit };
  }

  PM.Units = {
    normalize: normalize,
    lookup: lookup,
    toSI: toSI,
    parseQuantity: parseQuantity,
    table: TABLE
  };
})();

/* =========================================================
   bg.js —— 纯装饰背景层：缓慢漂浮的公式、函数曲线与粒子
   · 只在 #bg-canvas 上作画，pointer-events: none，不干扰任何交互
   · 公式/曲线预先渲染成位图，每帧只做 drawImage
   · 尊重 prefers-reduced-motion：不做动画，只画一帧静态图
   · 约 30fps，切到后台自动暂停
   ========================================================= */
(function () {
  "use strict";

  var canvas = document.getElementById("bg-canvas");
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext("2d");
  var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var reduce = !!(mq && mq.matches);

  var TEAL = "53, 230, 208";
  var VIOLET = "124, 107, 255";
  var LINK_DIST = 118;      /* 粒子连线的最大距离 */
  var FPS_MS = 33;          /* ≈30fps，和模型画布错开，避免抢帧 */

  var W = 0, H = 0, DPR = 1;
  var dust = [];
  var glyphs = [];
  var last = 0;
  var raf = 0;
  var resizeTimer = 0;

  var TEXTS = [
    "F = ma",
    "v = v0 + at",
    "s = \u00BDat\u00B2",
    "E = \u00BDmv\u00B2",
    "a = v\u00B2/r",
    "T = 2\u03C0\u221A(L/g)",
    "p = mv",
    "y = ax\u00B2 + bx + c",
    "\u222B f(x) dx",
    "\u03A3F = 0"
  ];

  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ---------------- 预渲染 ---------------- */

  function textSprite(text, px) {
    var pad = 10;
    var font = '600 ' + px + 'px "SFMono-Regular", Consolas, monospace';
    var probe = document.createElement("canvas").getContext("2d");
    probe.font = font;
    var w = Math.ceil(probe.measureText(text).width) + pad * 2;
    var h = Math.ceil(px * 1.7) + pad;
    var sp = document.createElement("canvas");
    sp.width = Math.max(1, Math.round(w * DPR));
    sp.height = Math.max(1, Math.round(h * DPR));
    var c = sp.getContext("2d");
    c.scale(DPR, DPR);
    c.font = font;
    c.fillStyle = "#e8eef7";
    c.textBaseline = "middle";
    c.fillText(text, pad, h / 2);
    return { img: sp, w: w, h: h };
  }

  function curveSprite(kind, w, h) {
    var sp = document.createElement("canvas");
    sp.width = Math.max(1, Math.round(w * DPR));
    sp.height = Math.max(1, Math.round(h * DPR));
    var c = sp.getContext("2d");
    c.scale(DPR, DPR);
    c.strokeStyle = "#e8eef7";
    c.lineWidth = 1.2;
    c.lineJoin = "round";
    c.beginPath();
    for (var i = 0; i <= 48; i++) {
      var u = i / 48;
      var x = u * w;
      var y;
      if (kind === "sine") y = h / 2 + Math.sin(u * Math.PI * 2) * h * 0.36;
      else if (kind === "parabola") y = h * 0.10 + u * u * h * 0.80;
      else y = h * 0.18 + Math.exp(-u * 3) * h * 0.60;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
    return { img: sp, w: w, h: h };
  }

  /* ---------------- 生成 ---------------- */

  function makeItem(sprite, isCurve) {
    return {
      sp: sprite,
      x: rnd(-30, Math.max(80, W)),
      y: rnd(-30, Math.max(80, H)),
      vx: rnd(-3, 3),
      vy: rnd(-5.5, -1.2),          /* 整体极缓慢上浮 */
      rot: rnd(-0.20, 0.20),
      vrot: rnd(-0.010, 0.010),
      alpha: isCurve ? rnd(0.05, 0.085) : rnd(0.055, 0.10)
    };
  }

  function buildGlyphs() {
    glyphs = [];
    var i;
    for (i = 0; i < TEXTS.length; i++) {
      glyphs.push(makeItem(textSprite(TEXTS[i], 13 + Math.round(Math.random() * 8)), false));
    }
    var kinds = ["sine", "parabola", "decay"];
    for (i = 0; i < kinds.length; i++) {
      glyphs.push(makeItem(curveSprite(kinds[i], 96 + Math.random() * 44, 46 + Math.random() * 24), true));
    }
  }

  function seedDust() {
    dust = [];
    var n = Math.round(Math.min(54, Math.max(24, (W * H) / 40000)));
    for (var i = 0; i < n; i++) {
      dust.push({
        x: rnd(0, W),
        y: rnd(0, H),
        r: rnd(0.5, 1.6),
        vx: rnd(-6, 6),
        vy: rnd(-9, -2),
        a: rnd(0.10, 0.30),
        ph: rnd(0, 6.283),
        sp: rnd(0.35, 1.0),
        violet: Math.random() < 0.25
      });
    }
  }

  /* ---------------- 每帧状态 ---------------- */

  function update(dt) {
    var i, p, g;
    for (i = 0; i < dust.length; i++) {
      p = dust[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -12) { p.y = H + 12; p.x = rnd(0, W); }
      if (p.x < -12) p.x = W + 12;
      else if (p.x > W + 12) p.x = -12;
    }
    for (i = 0; i < glyphs.length; i++) {
      g = glyphs[i];
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.rot += g.vrot * dt;
      if (g.y + g.sp.h < -24) { g.y = H + 24; g.x = rnd(-24, Math.max(60, W - g.sp.w)); }
      if (g.x + g.sp.w < -24) g.x = W + 24;
      else if (g.x > W + 24) g.x = -g.sp.w - 24;
    }
  }

  function paint(t) {
    ctx.clearRect(0, 0, W, H);

    /* 近邻连线：只和后面 6 个比，够用且便宜 */
    ctx.lineWidth = 1;
    for (var i = 0; i < dust.length; i++) {
      var max = Math.min(dust.length, i + 7);
      for (var j = i + 1; j < max; j++) {
        var dx = dust[i].x - dust[j].x;
        var dy = dust[i].y - dust[j].y;
        var d2 = dx * dx + dy * dy;
        if (d2 > LINK_DIST * LINK_DIST) continue;
        var a = (1 - Math.sqrt(d2) / LINK_DIST) * 0.05;
        ctx.strokeStyle = "rgba(" + TEAL + ", " + a.toFixed(3) + ")";
        ctx.beginPath();
        ctx.moveTo(dust[i].x, dust[i].y);
        ctx.lineTo(dust[j].x, dust[j].y);
        ctx.stroke();
      }
    }

    /* 粒子（带缓慢呼吸） */
    for (i = 0; i < dust.length; i++) {
      var p = dust[i];
      var tw = 0.62 + 0.38 * Math.sin(t * p.sp + p.ph);
      ctx.fillStyle = "rgba(" + (p.violet ? VIOLET : TEAL) + ", " + (p.a * tw).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fill();
    }

    /* 公式与函数曲线 */
    for (i = 0; i < glyphs.length; i++) {
      var g = glyphs[i];
      ctx.save();
      ctx.globalAlpha = g.alpha;
      ctx.translate(g.x + g.sp.w / 2, g.y + g.sp.h / 2);
      ctx.rotate(g.rot);
      ctx.drawImage(g.sp.img, -g.sp.w / 2, -g.sp.h / 2, g.sp.w, g.sp.h);
      ctx.restore();
    }
  }

  function frame(now) {
    raf = window.requestAnimationFrame(frame);
    if (now - last < FPS_MS) return;
    var dt = last ? Math.min(0.06, (now - last) / 1000) : 0;
    last = now;
    update(dt);
    paint(now / 1000);
  }

  /* ---------------- 尺寸 ---------------- */

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(320, window.innerWidth || 320);
    H = Math.max(320, window.innerHeight || 320);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    seedDust();
    buildGlyphs();
    paint(0);
  }

  function start() {
    resize();
    if (reduce) return;
    if (raf) window.cancelAnimationFrame(raf);
    last = 0;
    raf = window.requestAnimationFrame(frame);
  }

  window.addEventListener("resize", function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(start, 180);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
    } else if (!reduce && !raf) {
      last = 0;
      raf = window.requestAnimationFrame(frame);
    }
  });

  start();
})();

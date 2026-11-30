/* =========================================================
   scene.js —— Canvas 渲染：网格、地面、斜面、弹簧、圆轨道、坐标轴、
   物体、矢量、轨迹与当前点
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});

  var COLORS = {
    bg: "#070a10",
    grid: "rgba(255,255,255,0.045)",
    ground: "#182130",
    groundEdge: "#2b3a4f",
    incline: "#16202e",
    inclineEdge: "#35e6d0",
    bodyFill: "#1b2a3a",
    bodyStroke: "#35e6d0",
    trail: "rgba(53,230,208,0.30)",
    trailNow: "#35e6d0",
    vel: "#43e08a",
    acc: "#ffb454",
    text: "#8b97a8",
    textStrong: "#e8eef7",
    axis: "rgba(255,255,255,0.22)"
  };

  function makeView(bounds, W, H, pad) {
    var x0 = bounds[0][0], y0 = bounds[0][1];
    var x1 = bounds[1][0], y1 = bounds[1][1];
    var w = Math.max(1e-6, x1 - x0);
    var h = Math.max(1e-6, y1 - y0);
    var s = Math.min((W - pad * 2) / w, (H - pad * 2) / h);
    var cx = (x0 + x1) / 2;
    var cy = (y0 + y1) / 2;
    return {
      s: s,
      toX: function (x) { return W / 2 + (x - cx) * s; },
      toY: function (y) { return H / 2 - (y - cy) * s; }
    };
  }

  function arrow(ctx, x1, y1, x2, y2, color, width) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width || 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    var ux = dx / len, uy = dy / len;
    var head = Math.min(9, len * 0.4);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux * head - uy * head * 0.5, y2 - uy * head + ux * head * 0.5);
    ctx.lineTo(x2 - ux * head + uy * head * 0.5, y2 - uy * head - ux * head * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawGrid(ctx, W, H, view) {
    var step = 0.5;
    while (view.s * step < 28) step *= 2;
    while (view.s * step > 180) step /= 2;

    ctx.save();
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;

    /* 纵线：以世界原点为基准，向两侧铺满 */
    var originX = view.toX(0);
    var originY = view.toY(0);
    var px = view.s * step;
    var k;

    for (k = 0; originX + k * px < W + px; k++) {
      var xr = originX + k * px;
      if (xr >= -px) line(ctx, xr, 0, xr, H);
      if (k !== 0) {
        var xl = originX - k * px;
        if (xl <= W + px) line(ctx, xl, 0, xl, H);
      }
    }
    for (k = 0; originY + k * px < H + px; k++) {
      var yb = originY + k * px;
      if (yb >= -px) line(ctx, 0, yb, W, yb);
      if (k !== 0) {
        var yt = originY - k * px;
        if (yt <= H + px) line(ctx, 0, yt, W, yt);
      }
    }
    ctx.restore();
  }

  function line(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawGround(ctx, W, H, view) {
    var y = view.toY(0);
    if (y > H) return;
    ctx.save();
    ctx.strokeStyle = COLORS.groundEdge;
    ctx.lineWidth = 1.5;
    line(ctx, 0, y, W, y);

    ctx.fillStyle = "rgba(24,33,48,0.55)";
    ctx.fillRect(0, y, W, H - y);

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    for (var x = -20; x < W; x += 14) {
      line(ctx, x, y, x - 10, H);
    }
    ctx.restore();
  }

  function drawIncline(ctx, world, view) {
    var inc = world.incline;
    var x0 = 0, y0 = 0;
    var x1 = inc.length * Math.cos(inc.angle);
    var y1 = inc.length * Math.sin(inc.angle);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(view.toX(x0), view.toY(y0));
    ctx.lineTo(view.toX(x1), view.toY(y1));
    ctx.lineTo(view.toX(x1), view.toY(y0));
    ctx.closePath();
    ctx.fillStyle = COLORS.incline;
    ctx.fill();
    ctx.strokeStyle = "rgba(53,230,208,0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  function drawSpring(ctx, world, view, bodyPos, bodyHalf) {
    var ax = world.spring.anchorX;
    var x0 = view.toX(ax);
    var y0 = view.toY(0);
    var x1 = view.toX(bodyPos[0] - bodyHalf);
    var y1 = view.toY(0);

    ctx.save();
    /* 固定端 */
    ctx.strokeStyle = COLORS.groundEdge;
    ctx.lineWidth = 3;
    line(ctx, x0, y0 - 26, x0, y0 + 26);

    var coils = 9;
    var span = x1 - x0;
    var amp = 9;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (var i = 1; i <= coils; i++) {
      var t = i / coils;
      var px = x0 + span * t;
      var py = y0 + (i % 2 === 0 ? -amp : amp);
      if (i === coils) py = y0;
      ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "rgba(53,230,208,0.65)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  function drawCircleTrack(ctx, world, view) {
    var r = world.circle.r;
    ctx.save();
    ctx.beginPath();
    ctx.arc(view.toX(0), view.toY(0), r * view.s, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(53,230,208,0.35)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.setLineDash([4, 6]);
    line(ctx, view.toX(0), view.toY(0), view.toX(r), view.toY(0));
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawAxes(ctx, W, H, view) {
    var ox = view.toX(0), oy = view.toY(0);
    ctx.save();
    ctx.strokeStyle = COLORS.axis;
    ctx.lineWidth = 1;
    if (oy > 0 && oy < H) line(ctx, 0, oy, W, oy);
    if (ox > 0 && ox < W) line(ctx, ox, 0, ox, H);
    ctx.restore();
  }

  function drawFunction(ctx, inst, t, view) {
    var a = inst.domain[0], b = inst.domain[1];
    ctx.save();

    /* 曲线 */
    ctx.beginPath();
    var started = false;
    inst.curve.forEach(function (p) {
      if (!isFinite(p.y)) { started = false; return; }
      var px = view.toX(p.x), py = view.toY(p.y);
      if (!started) { ctx.moveTo(px, py); started = true; }
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = "#7c6bff";
    ctx.lineWidth = 2;
    ctx.stroke();

    /* 极值点 */
    inst.extrema.forEach(function (e) {
      if (e.kind === "end") return;
      var x = view.toX(e.x), y = view.toY(e.y);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = e.kind === "max" ? "#ffb454" : "#35e6d0";
      ctx.fill();
    });

    /* 当前点与切线 */
    var st = inst.stateAt(t);
    var pt = st.point;
    if (pt && isFinite(pt.y)) {
      var cx = view.toX(pt.x), cy = view.toY(pt.y);
      var dxWorld = (b - a) * 0.08;
      var x1 = pt.x - dxWorld, x2 = pt.x + dxWorld;
      var y1 = pt.y - pt.slope * dxWorld;
      var y2 = pt.y + pt.slope * dxWorld;
      ctx.beginPath();
      ctx.moveTo(view.toX(x1), view.toY(y1));
      ctx.lineTo(view.toX(x2), view.toY(y2));
      ctx.strokeStyle = "rgba(53,230,208,0.85)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#35e6d0";
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBody(ctx, b, view, label) {
    var x = view.toX(b.pos[0]), y = view.toY(b.pos[1]);
    var w = Math.max(6, b.size[0] * view.s);
    var h = Math.max(6, b.size[1] * view.s);

    ctx.save();
    ctx.translate(x, y);
    if (b.angle) ctx.rotate(-b.angle);

    if (b.shape === "circle") {
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(w, h) / 2, 0, Math.PI * 2);
    } else {
      ctx.beginPath();
      ctx.rect(-w / 2, -h / 2, w, h);
    }
    ctx.fillStyle = COLORS.bodyFill;
    ctx.fill();
    ctx.strokeStyle = COLORS.bodyStroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    if (label) {
      ctx.save();
      ctx.fillStyle = "rgba(139,151,168,0.95)";
      ctx.font = "11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, x, y - Math.max(h, w) / 2 - 8);
      ctx.restore();
    }
  }

  function drawVectors(ctx, st, view, opts) {
    if (!opts.vectors || !st.bodies.length) return;
    var b = st.bodies[0];
    var x = view.toX(b.pos[0]), y = view.toY(b.pos[1]);
    var vx = b.vel ? b.vel[0] : 0;
    var vy = b.vel ? b.vel[1] : 0;
    var ax = b.acc ? b.acc[0] : 0;
    var ay = b.acc ? b.acc[1] : 0;

    var vLen = Math.sqrt(vx * vx + vy * vy);
    if (vLen > 1e-6) {
      var k = Math.min(70, 18 + vLen * 3) / vLen;
      arrow(ctx, x, y, x + vx * k, y - vy * k, COLORS.vel, 2);
      ctx.save();
      ctx.fillStyle = COLORS.vel;
      ctx.font = "10px system-ui, sans-serif";
      ctx.fillText("v", x + vx * k + 4, y - vy * k - 4);
      ctx.restore();
    }

    var aLen = Math.sqrt(ax * ax + ay * ay);
    if (aLen > 1e-6) {
      var k2 = Math.min(60, 14 + aLen * 2.2) / aLen;
      arrow(ctx, x, y, x + ax * k2, y - ay * k2, COLORS.acc, 1.8);
      ctx.save();
      ctx.fillStyle = COLORS.acc;
      ctx.font = "10px system-ui, sans-serif";
      ctx.fillText("a", x + ax * k2 + 4, y - ay * k2 - 4);
      ctx.restore();
    }
  }

  function drawTrail(ctx, inst, t, view, opts) {
    if (!opts.trail) return;
    var N = 160;
    var pts = [];
    for (var i = 0; i <= N; i++) {
      var tt = (t * i) / N;
      var st;
      try { st = inst.stateAt(tt); } catch (e) { break; }
      if (st.bodies && st.bodies.length) pts.push(st.bodies[0].pos);
    }
    if (pts.length < 2) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(view.toX(pts[0][0]), view.toY(pts[0][1]));
    for (var k = 1; k < pts.length; k++) {
      ctx.lineTo(view.toX(pts[k][0]), view.toY(pts[k][1]));
    }
    ctx.strokeStyle = COLORS.trail;
    ctx.lineWidth = 2;
    ctx.stroke();

    var last = pts[pts.length - 1];
    ctx.beginPath();
    ctx.arc(view.toX(last[0]), view.toY(last[1]), 3, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.trailNow;
    ctx.fill();
    ctx.restore();
  }

  function drawScaleBar(ctx, W, H, view) {
    var targetPx = 90;
    var meters = targetPx / view.s;
    var pow = Math.pow(10, Math.floor(Math.log(meters) / Math.LN10));
    var nice = [1, 2, 5, 10].map(function (v) { return v * pow; });
    var best = nice[0];
    for (var i = 0; i < nice.length; i++) {
      if (Math.abs(nice[i] * view.s - targetPx) < Math.abs(best * view.s - targetPx)) best = nice[i];
    }
    var px = best * view.s;
    if (!isFinite(px) || px <= 0 || px > W * 0.5) return;

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1.2;
    var y = H - 18;
    line(ctx, 16, y, 16 + px, y);
    line(ctx, 16, y - 4, 16, y + 4);
    line(ctx, 16 + px, y - 4, 16 + px, y + 4);
    ctx.fillStyle = "rgba(139,151,168,0.95)";
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillText(best + " m", 16, y - 8);
    ctx.restore();
  }

  function render(canvas, inst, t, opts) {
    opts = opts || {};
    var dpr = window.devicePixelRatio || 1;
    var W = Math.round(canvas.clientWidth || 0);
    var H = Math.round(canvas.clientHeight || 0);
    if (!W || !H) {
      var rect = canvas.getBoundingClientRect();
      W = Math.round(rect.width);
      H = Math.round(rect.height);
    }
    W = Math.max(320, W);
    H = Math.max(220, H);

    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }

    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    /* 背景 */
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0b1119");
    g.addColorStop(1, COLORS.bg);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (!inst) return;

    inst._lastT = t;
    var world = inst.world;
    var pad = 46;
    var view = makeView(world.bounds, W, H, pad);

    drawGrid(ctx, W, H, view);
    if (world.ground) drawGround(ctx, W, H, view);
    if (world.incline) drawIncline(ctx, world, view);
    if (world.circle) drawCircleTrack(ctx, world, view);
    if (world.axes) drawAxes(ctx, W, H, view);

    if (inst.type === "function") {
      drawFunction(ctx, inst, t, view);
      drawScaleBar(ctx, W, H, view);
      return;
    }

    var st = inst.stateAt(t);
    drawTrail(ctx, inst, t, view, opts);

    if (world.spring && st.bodies.length) {
      drawSpring(ctx, world, view, st.bodies[0].pos, st.bodies[0].size[0] / 2);
    }

    st.bodies.forEach(function (b) {
      drawBody(ctx, b, view, b.label);
    });
    drawVectors(ctx, st, view, opts);

    drawScaleBar(ctx, W, H, view);
  }

  PM.Scene = { render: render, colors: COLORS };
})();

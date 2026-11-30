/* =========================================================
   chart.js —— 多曲线图（v-t / x-t / a-t / E-t / 关系图）
   数据在构建模型时已算好，这里只负责画，且尺寸只在变化时重设
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});

  function sizeOf(canvas) {
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    if (!w || !h) {
      var r = canvas.getBoundingClientRect();
      w = r.width; h = r.height;
    }
    return { w: Math.max(200, Math.round(w)), h: Math.max(80, Math.round(h)) };
  }

  function render(canvas, chart, currentX) {
    if (!canvas) return;

    var size = sizeOf(canvas);
    var dpr = window.devicePixelRatio || 1;
    var W = size.w, H = size.h;

    var pw = Math.round(W * dpr);
    var ph = Math.round(H * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    var padL = 48, padR = 14, padT = 22, padB = 22;

    if (!chart || !chart.series || !chart.series.length) {
      ctx.fillStyle = "#6b7686";
      ctx.font = "12px system-ui, sans-serif";
      ctx.fillText("暂无曲线", padL, H / 2);
      return;
    }

    var series = chart.series.filter(function (s) { return s.points && s.points.length > 1; });
    if (!series.length) {
      ctx.fillStyle = "#6b7686";
      ctx.font = "12px system-ui, sans-serif";
      ctx.fillText("暂无曲线", padL, H / 2);
      return;
    }

    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    series.forEach(function (s) {
      s.points.forEach(function (p) {
        if (!isFinite(p.x) || !isFinite(p.y)) return;
        if (p.x < x0) x0 = p.x;
        if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y;
        if (p.y > y1) y1 = p.y;
      });
    });

    if (!isFinite(x0) || !isFinite(y0)) return;
    if (x1 - x0 < 1e-9) { x0 -= 1; x1 += 1; }
    if (y1 - y0 < 1e-9) { y0 -= 1; y1 += 1; }

    var padY = (y1 - y0) * 0.1;
    y0 -= padY;
    y1 += padY;

    var plotW = W - padL - padR;
    var plotH = H - padT - padB;

    function sx(x) { return padL + ((x - x0) / (x1 - x0)) * plotW; }
    function sy(y) { return H - padB - ((y - y0) / (y1 - y0)) * plotH; }

    var fmt = PM.Fmt ? PM.Fmt.num : function (v) { return String(v); };

    /* 网格 */
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    for (var i = 0; i <= 4; i++) {
      var gy = padT + plotH * i / 4;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(W - padR, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, H - padB);
    ctx.lineTo(W - padR, H - padB);
    ctx.stroke();

    /* 刻度 */
    ctx.fillStyle = "#6b7686";
    ctx.font = "10px system-ui, sans-serif";
    ctx.textAlign = "right";
    for (var j = 0; j <= 4; j++) {
      var vy = y1 - ((y1 - y0) * j) / 4;
      var py = padT + (plotH * j) / 4;
      ctx.fillText(fmt(vy, 3), padL - 6, py + 3);
    }
    ctx.textAlign = "left";
    ctx.fillText(fmt(x0, 3), padL, H - 6);
    ctx.textAlign = "right";
    ctx.fillText(fmt(x1, 3), W - padR, H - 6);

    /* 轴标题 */
    ctx.textAlign = "left";
    ctx.fillStyle = "#8b97a8";
    ctx.fillText(chart.yLabel || "", 6, 12);
    ctx.textAlign = "right";
    ctx.fillText(chart.xLabel || "", W - padR, 12);
    ctx.restore();

    /* 曲线 */
    series.forEach(function (s) {
      ctx.save();
      ctx.beginPath();
      var started = false;
      s.points.forEach(function (p) {
        if (!isFinite(p.x) || !isFinite(p.y)) { started = false; return; }
        var px = sx(p.x), py = sy(p.y);
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = s.color || "#35e6d0";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    });

    /* 当前时刻游标 */
    if (typeof currentX === "number" && isFinite(currentX)) {
      var cx = sx(currentX);
      if (cx >= padL - 1 && cx <= W - padR + 1) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.22)";
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(cx, padT);
        ctx.lineTo(cx, H - padB);
        ctx.stroke();
        ctx.setLineDash([]);

        series.forEach(function (s) {
          var py = interpolate(s.points, currentX);
          if (py === null) return;
          ctx.beginPath();
          ctx.arc(cx, sy(py), 3.5, 0, Math.PI * 2);
          ctx.fillStyle = s.color || "#ffb454";
          ctx.fill();
        });
        ctx.restore();
      }
    }

    /* 图例 */
    if (series.length > 1) {
      var lx = padL + 2;
      ctx.save();
      ctx.font = "10px system-ui, sans-serif";
      ctx.textAlign = "left";
      series.forEach(function (s) {
        ctx.fillStyle = s.color || "#35e6d0";
        ctx.fillRect(lx, padT + 2, 8, 3);
        ctx.fillStyle = "#8b97a8";
        ctx.fillText(s.label || "", lx + 12, padT + 7);
        lx += 12 + ctx.measureText(s.label || "").width + 14;
      });
      ctx.restore();
    }
  }

  function interpolate(points, x) {
    if (!points || points.length < 2) return null;
    for (var i = 0; i < points.length - 1; i++) {
      var a = points[i], b = points[i + 1];
      if (a.x <= x && b.x >= x) {
        var t = (x - a.x) / ((b.x - a.x) || 1);
        return a.y + (b.y - a.y) * t;
      }
    }
    return null;
  }

  PM.Chart = { render: render };
})();

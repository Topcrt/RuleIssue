/* =========================================================
   samples.js —— 示例题（也是自测用例）
   expect 里是闭式解算出来的期望值，供 ?selftest=1 自动比对
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});

  PM.Samples = [
    {
      id: "uniform",
      tag: "匀变速",
      title: "刹车距离",
      text: "一辆汽车以 20 m/s 的速度行驶，司机发现前方障碍物后紧急刹车，加速度大小为 5 m/s²，求汽车从刹车到停止所经过的距离。",
      expect: { scenario: "uniform", targetKey: "displacement", value: 40, tol: 0.02 }
    },
    {
      id: "incline",
      tag: "斜面",
      title: "斜面下滑速度",
      text: "质量为 2 kg 的物块从倾角为 30° 的斜面顶端由静止开始下滑，斜面长 10 m，动摩擦因数为 0.2，求物块滑到底端时的速度。",
      expect: { scenario: "incline", targetKey: "speed", value: 8.003, tol: 0.01 }
    },
    {
      id: "projectile",
      tag: "抛体",
      title: "平抛水平距离",
      text: "小球以 20 m/s 的初速度从 10 m 高的平台水平抛出，不计空气阻力，求小球落地时飞行的水平距离。",
      expect: { scenario: "projectile", targetKey: "range", value: 28.571, tol: 0.01 }
    },
    {
      id: "spring",
      tag: "简谐",
      title: "弹簧振子周期",
      text: "质量为 0.5 kg 的物块连接在劲度系数为 200 N/m 的弹簧上，在光滑水平面上做简谐运动，振幅为 0.1 m，求振动周期。",
      expect: { scenario: "spring", targetKey: "period", value: 0.3142, tol: 0.01 }
    },
    {
      id: "circular",
      tag: "圆周",
      title: "向心加速度",
      text: "小球在光滑水平面上做匀速圆周运动，半径为 0.5 m，线速度为 2 m/s，求小球的向心加速度。",
      expect: { scenario: "circular", targetKey: "centripetal", value: 8, tol: 0.01 }
    },
    {
      id: "function",
      tag: "函数",
      title: "三次函数最值",
      text: "已知函数 f(x) = x^3 - 3x + 1，求它在区间 [-2, 2] 上的最大值和最小值。",
      expect: { scenario: "function", targetKey: "extremum", value: 3, minValue: -1, tol: 0.05 }
    }
  ];
})();

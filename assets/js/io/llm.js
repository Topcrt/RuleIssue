/* =========================================================
   llm.js —— 可选的 DeepSeek 解析增强
   没填 Key 就完全不联网；填了之后失败会自动回退本地规则
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});
  var STORE_KEY = "pm.deepseek.key";
  var STORE_ENDPOINT = "pm.llm.endpoint";

  var DEFAULT_ENDPOINT = "https://api.deepseek.com/chat/completions";

  function endpoint() {
    try { return localStorage.getItem(STORE_ENDPOINT) || DEFAULT_ENDPOINT; }
    catch (e) { return DEFAULT_ENDPOINT; }
  }

  function setEndpoint(url) {
    try {
      if (url) localStorage.setItem(STORE_ENDPOINT, url);
      else localStorage.removeItem(STORE_ENDPOINT);
    } catch (e) { /* ignore */ }
  }

  function getKey() {
    try { return localStorage.getItem(STORE_KEY) || ""; } catch (e) { return ""; }
  }

  function setKey(k) {
    try {
      if (k) localStorage.setItem(STORE_KEY, k);
      else localStorage.removeItem(STORE_KEY);
    } catch (e) { /* 隐身模式等情况下忽略 */ }
  }

  var SYSTEM = [
    "你是物理/数学题目解析器。只输出 JSON，不要输出任何解释。",
    "把题目解析成如下结构：",
    "{",
    '  "scenario": "uniform|incline|projectile|spring|circular|function",',
    '  "confidence": 0~1,',
    '  "params": { 数值参数 },',
    '  "target": { "key": "...", "label": "..." },',
    '  "assumptions": ["..."]',
    "}",
    "scenario 含义：uniform 匀变速直线或刹车；incline 斜面滑块；projectile 平抛斜抛；",
    "spring 弹簧振子；circular 匀速圆周；function 一元函数图像。",
    "params 使用 SI 单位：速度 m/s，加速度 m/s²，长度 m，质量 kg，角度用度，劲度系数 N/m。",
    "target.key 可选：range,time,speed,height,accel,centripetal,force,period,frequency,",
    "displacement,vmax,energy,extremum,intersection,derivative,prove。",
    "题目里没有给出的量不要编造，省略即可。"
  ].join("\n");

  function analyze(text, timeoutMs) {
    var key = getKey();
    if (!key) return Promise.resolve(null);

    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs || 9000) : null;

    var body = {
      model: "deepseek-chat",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: "题目：\n" + String(text).slice(0, 4000) }
      ]
    };

    return fetch(endpoint(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + key
      },
      body: JSON.stringify(body),
      signal: controller ? controller.signal : undefined
    })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        var content = data && data.choices && data.choices[0] &&
          data.choices[0].message && data.choices[0].message.content;
        if (!content) throw new Error("返回内容为空");
        var obj = JSON.parse(content);
        var spec = PM.Parse.fromLLM(obj, text);
        if (!spec) throw new Error("返回的题型不在支持范围内");
        return spec;
      })
      .catch(function () {
        /* 网络、CORS、超时、格式错误一律回退本地解析 */
        return null;
      })
      .then(function (result) {
        if (timer) clearTimeout(timer);
        return result;
      });
  }

  PM.LLM = {
    getKey: getKey,
    setKey: setKey,
    analyze: analyze,
    setEndpoint: setEndpoint,
    hasKey: function () { return !!getKey(); }
  };
})();

// 可选的本地代理：当浏览器直连 DeepSeek 被 CORS 拦住时使用。
// 用法：
//   set DEEPSEEK_API_KEY=sk-xxx        （PowerShell: $env:DEEPSEEK_API_KEY="sk-xxx"）
//   node tools/llm-proxy.mjs
// 然后在网页「设置」里保存 Key，并在浏览器控制台执行：
//   localStorage.setItem("pm.llm.endpoint", "http://127.0.0.1:8787/v1/chat")
// 刷新页面即可。

import http from "node:http";

const KEY = process.env.DEEPSEEK_API_KEY || "";
const PORT = Number(process.env.PORT || 8787);
const UPSTREAM = "https://api.deepseek.com/chat/completions";

if (!KEY) {
  console.error("缺少 DEEPSEEK_API_KEY 环境变量。");
  process.exit(1);
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type, authorization");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");

  if (req.method === "OPTIONS") {
    res.writeHead(204).end();
    return;
  }

  if (req.method !== "POST" || !req.url.startsWith("/v1/chat")) {
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
    return;
  }

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks).toString("utf8");

  try {
    const upstream = await fetch(UPSTREAM, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${KEY}`,
      },
      body,
    });
    const text = await upstream.text();
    res.writeHead(upstream.status, { "content-type": "application/json" });
    res.end(text);
  } catch (err) {
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: String(err && err.message) }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`LLM proxy on http://127.0.0.1:${PORT}/v1/chat`);
});

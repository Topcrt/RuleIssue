# 物理建模器
网址入口:https://topcrt.github.io/RuleIssue/

粘贴一道物理/数学题 → 自动抽取参数、题型与所求量 → 生成可运行的 2D 模型 → 时间轴任意时刻观察 → 右侧同步给出解题过程。

**完全本地运行**：双击 `index.html` 即可，不需要装环境、不需要起服务器。题目不会上传到任何地方。

## 快速开始

1. 双击 `index.html`。
2. 在顶部输入框粘贴题目，或点「导入 Word/PDF」。
3. 点「生成模型」。
4. 拖时间轴 / 点播放，观察模型；右侧看解答。
5. 不确定时点下方「示例题库」里的卡片。

## 功能

| 能力 | 说明 |
|------|------|
| 题目解析 | 本地规则：单位换算、参数角色识别、题型打分、目标量抽取、约束识别 |
| 六类场景 | 匀变速/刹车、斜面滑块、平抛斜抛、弹簧振子、匀速圆周、一元函数 |
| 模型演示 | Canvas 自绘几何体、轨迹、速度/加速度矢量、比例尺、关键事件标记 |
| 任意时刻 | 时间轴滑杆 + 数字输入 + 区间循环；数据条与 v-t / x-t 曲线同步 |
| 解答过程 | 已知 → 分析 → 列式 → 代入 → 结果 → 校验，数值与模型一致 |
| 装饰背景 | 深色网格 + 缓慢漂浮的公式与函数曲线 + 粒子，纯装饰不挡交互，遵守「减少动态效果」 |
| 文件导入 | `.docx`（zip + DecompressionStream）、`.pdf`（文本流尽力提取）、`.txt/.md` |
| AI 增强（可选） | 设置里填 DeepSeek Key 后优先用大模型解析，失败自动回退本地 |

## 目录结构

```
index.html
assets/css/site.css
assets/js/core/units.js      单位换算
assets/js/core/expr.js       安全表达式解析（不用 eval）
assets/js/core/format.js     数字与公式格式化
assets/js/parse/parse.js     题目 → ScenarioSpec
assets/js/sim/scenarios.js   六类场景的解析解、事件、作图描述、解答
assets/js/sim/scene.js       Canvas 渲染
assets/js/sim/chart.js       曲线图
assets/js/io/docx.js         Word 导入
assets/js/io/pdf.js          PDF 导入
assets/js/io/llm.js          可选的大模型解析
assets/js/app.js             界面与时间轴
assets/js/samples.js         示例题（兼自测用例）
assets/js/selftest.js        ?selftest=1 自测
assets/js/bg.js              装饰背景：漂浮的公式、函数曲线与粒子
tools/llm-proxy.mjs          可选：浏览器直连被 CORS 拦住时的本地代理
```

## 自测

打开 `index.html?selftest=1`，会跑一遍断言并显示通过/失败列表：

- 单位换算（36 km/h → 10 m/s 等）
- 表达式解析（sin²+cos²、2^-3、隐式乘法 3x、拒绝未知标识符）
- 六道示例题的题型识别、参数抽取
- 每道题的解析解与期望值比对
- 时间轴采样不抛错

## 新增一类场景

1. 在 `assets/js/parse/parse.js` 里加关键词条目和参数组装逻辑。
2. 在 `assets/js/sim/scenarios.js` 里写 `buildXxx(spec)`，返回：
   - `duration`、`events`
   - `stateAt(t)` → `{ bodies, data }`
   - `chart(mode)`、`solution()`
   - `world`（`bounds`、`ground/incline/spring/circle/axes`）
3. 在 `BUILDERS` 注册表里登记。
4. 在 `samples.js` 加一道样例题和期望值，自测页会自动覆盖。

## 已知限制

- 识别依赖关键词，绕得太远的表述会落到「请选择题型」。
- PDF 只提取文本层；扫描件、特殊子集字体会失败，此时直接粘贴文字。
- 证明题只识别、不推导；复杂多体系统不支持。
- 浏览器需支持 `DecompressionStream`（Chrome/Edge 103+、Safari 16.4+）才能读 docx/pdf。

## 可选：AI 解析

1. 点右上角「设置」，填入 DeepSeek API Key，保存。
2. 解析时会先请求 `api.deepseek.com`（8 秒超时），失败自动回退本地。
3. 若浏览器直连被 CORS 拒绝：

```powershell
$env:DEEPSEEK_API_KEY="sk-xxx"
node tools/llm-proxy.mjs
```

然后在浏览器控制台执行一次：

```js
localStorage.setItem("pm.llm.endpoint", "http://127.0.0.1:8787/v1/chat")
```

刷新页面即可。Key 只存在本机 `localStorage`，只发给配置的地址。

## 开发者页面

- `mindmap.html`：项目思维导图（可拖拽、可折叠）。支持拖动平移、滚轮缩放、拖动节点、单击折叠、搜索、导出 PNG；`?expand=1` 全展开，`?stats=1` 显示尺寸统计。
- `dev/preview.html`：并排渲染六个场景的模型与解答面板，改样式时快速看效果。
- `dev/debug.html`：打印每道示例题解析出来的参数 JSON，排查识别问题用。
- `index.html?sample=N`：直接载入第 N 道示例题（0 开始），方便分享与录屏。

## 本次迭代改了什么

- **所求量识别**：按「求 / 问 / 计算 / 证明 之后、问号之前」定位，右端优先、长词优先；支持一问多求，识别出的多个所求量会变成可点标签，点击即切换解答。
- **导入区**：输入框随内容自动伸缩（46–240 px），左侧新增一键清空。
- **按需运行**：函数类题目判定为静态，只画图与切线，隐藏播放/重置/速度；力学题保留播放。
- **数学图谱**：每个场景预计算 v-t / x-t / a-t / E-t / 关系图，关系图标注公式（如 v² = v₀² + 2ax、机械能守恒）。
- **稳定性**：数据条改为固定网格、只更新文字；图表预计算并限帧刷新；画布尺寸不再每帧重算；滚动条预留宽度。

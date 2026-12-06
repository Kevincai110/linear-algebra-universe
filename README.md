# 线性代数宇宙

把线性代数整门课画成一座可以被"走动"的星系：九个星系按因果顺序排列，每个星系里是恒星系，恒星系里是知识点（恒星），知识点上挂着定理、性质、定义（行星），连线表示"因为 A，所以需要 B"。目标不是把知识摆成树，而是让人看见**每一步为什么不得不出现**。

- 纯静态站点：`index.html` + `style.css` + `data.js` + `js/*.js`，没有构建步骤，没有依赖安装。
- 数学用 KaTeX 渲染（`vendor/katex/` 已内置，断网也能用）。
- 所有动画走 `requestAnimationFrame`；`prefers-reduced-motion` 或右上角「减少动画」会自动降级。

## 怎么打开

直接双击 `index.html` 就能用（`file://` 亦可，脚本都是普通 `<script>`，没有 ES module 与 fetch 限制）。

需要本地服务器时：

```bash
python -m http.server 8765 --bind 127.0.0.1
# 然后访问 http://127.0.0.1:8765/
```

改完 `js/*.js`、`style.css`、`data.js` 后记得 **Ctrl+Shift+R** 强刷，否则浏览器会用旧缓存。

## 内容规模

| 层级 | 数量 |
|---|---|
| 星系 | 9（G1 起源 → G9 谱与分解） |
| 恒星系 | 48 |
| 知识点（恒星） | 112 |
| 定理 · 性质 · 定义 · 推论 · 例 | 300 |
| 连线（星系 11 + 恒星系 39 + 知识点 65 + 虫洞 5） | 120 |

每个知识点固定四段：**它是什么 / 它怎么来的 / 为什么需要它（失败场景）/ 另一角度 ≥2 个视角**，外加 2–4 条可展开的定理（证明逐行淡入）与 2–4 条关联。

## 目录

```
README.md           本文件
index.html          页面骨架、帮助弹层、工具条
style.css           全部样式（含标注、面板、星图、思维导图）
data.js             全部内容（9 星系 / 112 知识点 / 300 定理 / 120 连线）
js/util.js          富文本与公式渲染、几何小工具
js/universe.js      顶层宇宙：九个星系的极坐标布局
js/canvas.js        星空尘埃与粒子汇聚（Canvas）
js/scenes.js        星图场景与镜头飞行（含 600–900ms easeInOutCubic 缩放）
js/edges.js         贝塞尔连线与流动光点
js/panel.js         知识点详情面板
js/anno.js          划词标注（荧光笔 / 字色 / 下划线 / 批注，存 localStorage）
js/minimap.js       右下角星图
js/mindmap.js       思维导图侧栏
js/search.js        搜索
js/main.js          路由、快捷键、启动动画、帮助
vendor/katex/       KaTeX 0.16.11（含字体）
content/            内容源文件 SPEC.md + g1..g9.json（改内容改这里）
tools/              合并与体检脚本
preview/            验收过程截图（可删）
preview/deck/       给演示 PPT 用的 2 倍分辨率截图
工具产物/           线性代数宇宙.pptx · 提交文案.md
```

## 改内容：只改 `content/`

`data.js` 是生成物，不要手工编辑。正文都放在 `content/gN.json` 里，每个文件对应一个星系：

```json
{
  "concepts": {
    "c2_4_1": {
      "tex": "x_j=\\dfrac{\\det A_j}{\\det A}",
      "glyph": "Aj/A",
      "what": "……", "origin": "……", "why": "……",
      "angles": ["代数视角：……", "几何视角：……"],
      "theorems": [{"id": "t2_4_1a", "type": "theorem", "title": "定理：克莱姆法则",
                    "statement": "……", "proof": ["……", "……"], "uses": ["c2_2_2"]}],
      "related": [{"target": "c2_2_2", "note": "法则的展开与求和直接建在行列式通式上。", "kind": "dependency"}]
    }
  },
  "edges": [{"from": "c2_4_1", "to": "c2_6_1", "label": "因为……，所以需要……"}]
}
```

字段含义、字数区间、富文本语法（`$…$`、`==荧光笔==`、`**强调**`、`{{概念id|文字}}`）、定理 schema 与准确性红线，都写在 [content/SPEC.md](content/SPEC.md)。

改完跑一次合并（会先全量校验，任何一条不合法就整批中止、不写文件）：

```bash
python tools/merge_content.py --check   # 只检查
python tools/merge_content.py           # 合并全部 content/g*.json 进 data.js
python tools/merge_content.py g7        # 只合并某个星系
```

## 验收脚本

```bash
python tools/validate_data.py    # 结构校验：引用完整、标记配对、四段齐全、id 唯一
python tools/qa_content.py       # 内容体检：缺段、过短、失败场景、视角前缀、定理标题
python tools/audit_content.py    # 另一套独立体检：字数、cue 词、重复句、$ 与花括号配对
python tools/check_katex.py      # 用浏览器里的 KaTeX 严格模式把每处 $…$ 渲染一遍（需先启动服务器）
```

`check_katex.py` 依赖 `tools/cdp.py`（用 Edge 的 DevTools 协议驱动无头浏览器），所以要先：

```bash
python -m http.server 8765 --bind 127.0.0.1
python tools/check_katex.py
```

生成演示 PPT 与自查（需要本机 PowerPoint 渲染器）：

```bash
python tools/build_deck.py    # 由 tools/shots_deck.py 的截图生成 12 页 PPT
python tools/check_deck.py    # 检查文本是否溢出文本框 / 超出画布
```

内容定稿时的实测结果：`qa_content` 0 硬伤 0 提示，`audit_content` 0 问题，KaTeX 4848 处公式 0 语法错。

## 交互一览

| 操作 | 效果 |
|---|---|
| 点击星系 / 恒星系 / 恒星 | 逐层下降（600–900ms 缓动，可 Esc 回退） |
| 悬停任一节点 | 与它相连的连线亮起，其余暗下去；连线悬停出一句话因果说明 |
| 左上角「✧ 线性代数宇宙」 | 打开思维导图（等同 `M`） |
| 右下角星图 | 可拖动、可收起；悬停小图上的点，大图对应节点同步亮起，点击直接飞过去 |
| `/` | 聚焦搜索，`↑` `↓` 选择，`Enter` 飞过去 |
| `Esc` | 依次关闭：帮助 → 搜索 → 批注 → 详情 → 思维导图 → 返回上一层 |
| 划词 | 浮出工具条：荧光笔（文字自动转深色）、字色、下划线、批注 |
| 证明里的下划线小字 | 跳转到对应知识点，详情顶部可「返回原处」 |

快捷调试参数：`?nofx=1` 关动画、`?diag=1` 打开诊断；深链接形如 `#g1/s1_2/c1_2_1/t1_2_1b`。

## 一些实现约定

- **分层独立场景**：每一层（宇宙 / 星系 / 恒星系）都是独立 `.scene`，静止时 `scale(1)`；镜头只是 CSS `transform`，所以缩放不会糊。
- **飞行期间两场景交叉淡入**：新区在 `opacity:0` 下建好，再按缓动错峰淡入；飞行中也调用 `scene.rot()`，避免落地时自转相位跳一下。
- **标注只存本机**：`localStorage` 键 `lauv.anno.<conceptId>`，换浏览器或清缓存就没了，也不会同步。
- **荧光笔自动选字色**：按底色亮度算对比度，亮底配 `#0d1526` 深字（对比度 ≥8:1），深底保留浅字。
- **「关联」与定理标题**用轻量渲染器 `U.mathOnly`：只解析 `$…$`，不生成链接与荧光笔（它们嵌在按钮里，不能套可点击元素）。

# -*- coding: utf-8 -*-
"""生成「线性代数宇宙」作品提交用演示 PPT（16:9，深色星空主题）。"""
import os

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt

ROOT = r"F:\_2Study\线代\线代网站"
SHOTS = os.path.join(ROOT, "preview", "deck")
OUT = os.path.join(ROOT, "线性代数宇宙.pptx")

W, H = 13.333, 7.5
BG = RGBColor(0x05, 0x07, 0x0F)
FG = RGBColor(0xE6, 0xEC, 0xFF)
DIM = RGBColor(0x8E, 0x9B, 0xC0)
CYAN = RGBColor(0x37, 0xE6, 0xFF)
PURPLE = RGBColor(0xA9, 0x8B, 0xFF)
GOLD = RGBColor(0xFF, 0xD1, 0x66)
FONT = "Microsoft YaHei"


# ---- 文本度量：按真实字体算换行，自动把文本框高度撑到够用 ----
from PIL import ImageFont
_FONTS = {}
_DPI = 96.0


def _font(size_pt, bold):
    px = max(6, int(round(size_pt * _DPI / 72.0)))
    key = (px, bold)
    if key not in _FONTS:
        path = r"C:\Windows\Fonts\msyhbd.ttc" if (bold and os.path.exists(r"C:\Windows\Fonts\msyhbd.ttc")) else r"C:\Windows\Fonts\msyh.ttc"
        _FONTS[key] = ImageFont.truetype(path, px)
    return _FONTS[key]


def _need_height(paras, width_in, line=1.25, space=10):
    """paras: [(text, size, bold)]，返回所需高度（英寸）。"""
    box_px = width_in * _DPI - 2
    total = 0.0
    for txt, size, bold in paras:
        f = _font(size, bold)
        lines, cur = 1, 0.0
        for ch in txt:
            if ch == "\n":
                lines += 1
                cur = 0.0
                continue
            w = f.getlength(ch)
            if cur + w > box_px and ch not in "，。、；：！？）」』":
                lines += 1
                cur = w
            else:
                cur += w
        total += lines * size * 1.2 * line * _DPI / 72.0 + space
    return total / _DPI


prs = Presentation()
prs.slide_width = Inches(W)
prs.slide_height = Inches(H)
BLANK = prs.slide_layouts[6]


def slide():
    s = prs.slides.add_slide(BLANK)
    bg = s.shapes.add_shape(1, 0, 0, Inches(W), Inches(H))  # 矩形铺底
    bg.line.fill.background()
    bg.fill.solid()
    bg.fill.fore_color.rgb = BG
    bg.shadow.inherit = False
    return s


def text(s, x, y, w, h, para, size=20, color=FG, bold=False, align=PP_ALIGN.LEFT,
         space=10, line=1.25, anchor=MSO_ANCHOR.TOP):
    box = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = 0
    tf.margin_top = tf.margin_bottom = 0
    items = para if isinstance(para, list) else [para]
    need = _need_height([(t, size, bold) for t in items], w, line, space) + 0.06
    box.height = Inches(max(h, need))
    for i, t in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.space_after = Pt(space)
        p.line_spacing = line
        r = p.add_run()
        r.text = t
        r.font.size = Pt(size)
        r.font.bold = bold
        r.font.color.rgb = color
        r.font.name = FONT
    return box


def bullets(s, x, y, w, h, items, size=19, color=FG, gap=14, marker="·", mcolor=CYAN):
    """带圆点标记的条目：每个条目一行文字，标记单独一段前置。"""
    box = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = 0
    tf.margin_top = tf.margin_bottom = 0
    need = _need_height([(marker + " " + it, size, False) for it in items], w, 1.3, gap) + 0.06
    box.height = Inches(max(h, need))
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.space_after = Pt(gap)
        p.line_spacing = 1.3
        m = p.add_run()
        m.text = marker + " "
        m.font.size = Pt(size)
        m.font.color.rgb = mcolor
        m.font.name = FONT
        r = p.add_run()
        r.text = item
        r.font.size = Pt(size)
        r.font.color.rgb = color
        r.font.name = FONT
    return box


def pic_cover(s, name, x, y, w, h, anchor="center", zoom=0.0):
    """等比铺满；anchor=left 时只从右侧裁，避免把左侧内容切掉；zoom 控制额外内缩。"""
    path = os.path.join(SHOTS, name)
    iw, ih = Image.open(path).size
    box_ar, img_ar = w / h, iw / ih
    pic = s.shapes.add_picture(path, Inches(x), Inches(y), Inches(w), Inches(h))
    l = r = t = b = 0.0
    if img_ar > box_ar:            # 图更宽：裁左右
        each = (1 - box_ar / img_ar) / 2
        if anchor == "left":
            l, r = 0.0, 2 * each
        else:
            l = r = each
    elif img_ar < box_ar:          # 图更高：裁上下
        each = (1 - img_ar / box_ar) / 2
        t = b = each
    if zoom:
        # 在已裁掉的边之外，再按剩余区域的比例各缩 zoom
        l += (1 - l - r) * zoom
        r += (1 - l - r) * zoom
        t += (1 - t - b) * zoom
        b += (1 - t - b) * zoom
    pic.crop_left, pic.crop_right, pic.crop_top, pic.crop_bottom = l, r, t, b
    return pic


def veil(s, x, y, w, h, alpha=0.55, color=BG):
    """alpha = 压暗程度（0.55 表示该区域被暗色盖住 55%）。"""
    from lxml import etree
    sh = s.shapes.add_shape(1, Inches(x), Inches(y), Inches(w), Inches(h))
    sh.line.fill.background()
    sh.fill.solid()
    sh.fill.fore_color.rgb = color
    sh.shadow.inherit = False
    srgb = sh.fill.fore_color._xFill.find(
        "{http://schemas.openxmlformats.org/drawingml/2006/main}srgbClr")
    a = etree.SubElement(srgb, "{http://schemas.openxmlformats.org/drawingml/2006/main}alpha")
    a.set("val", str(int(max(0.0, min(1.0, alpha)) * 100000)))
    return sh


def rule(s, x, y, w, color=CYAN, thick=0.028):
    sh = s.shapes.add_shape(1, Inches(x), Inches(y), Inches(w), Inches(thick))
    sh.line.fill.background()
    sh.fill.solid()
    sh.fill.fore_color.rgb = color
    sh.shadow.inherit = False
    return sh


def kicker(s, num, title, y=0.62):
    text(s, 0.9, y, 2.2, 0.4, "0" + str(num) if num < 10 else str(num), 15, CYAN, True)
    text(s, 1.55, y - 0.06, 9.5, 0.6, title, 30, FG, True)


def footer(s, n):
    text(s, 0.9, 6.92, 8, 0.3, "线性代数宇宙 · 数智马拉松参赛作品", 11, RGBColor(0x5C, 0x67, 0x88))
    text(s, 11.9, 6.92, 0.6, 0.3, str(n), 11, RGBColor(0x5C, 0x67, 0x88), align=PP_ALIGN.RIGHT)


# ---------------------------------------------------------------- 01 封面
s = slide()
pic_cover(s, "01-universe.png", 0, 0, W, H, zoom=0.10)
veil(s, 0, 0, W, H, 0.74)
veil(s, 0, 2.95, W, 4.55, 0.30)
text(s, 1.0, 3.28, 6.4, 0.4, "数智马拉松 · 作品提交", 15, CYAN, True)
text(s, 1.0, 3.78, 10.6, 1.2, "线性代数宇宙", 62, FG, True)
text(s, 1.0, 4.86, 10.6, 0.6, "把一门课的因果链，做成可以走进去的星系", 26, DIM)
rule(s, 1.02, 5.62, 3.4)
text(s, 1.0, 5.82, 11.2, 0.9,
     "9 个星系 · 48 个恒星系 · 112 个知识点 · 300 条定理与证明 · 120 条因果关系",
     17, RGBColor(0xB9, 0xC6, 0xE8))

# ---------------------------------------------------------------- 02 问题
s = slide()
kicker(s, 2, "问题：线代被学成一堆互不相干的公式")
text(s, 0.9, 1.55, 6.1, 0.5, "学生的真实困境", 20, CYAN, True)
bullets(s, 0.9, 2.1, 6.0, 3.6, [
    "能背出「行列式按行展开」，说不清为什么要有行列式；",
    "会用消元，却不知道它和行列式、秩、特征值是什么关系；",
    "考试题会做，遇到「模型该用哪个工具」就卡住。",
], 19)
text(s, 0.9, 5.35, 6.0, 1.3,
     "根因：教材按「定义 → 定理 → 例题」排列知识点，\n而知识的真实来源是一条因果链。",
     17, GOLD)
pic_cover(s, "04-concept.png", 7.35, 1.42, 5.25, 5.2)
veil(s, 7.35, 1.42, 5.25, 5.2, 0.35)
text(s, 7.35, 6.72, 5.4, 0.4, "知识点详情：四段式 + 可展开证明", 12, DIM)

# ---------------------------------------------------------------- 03 解法
s = slide()
kicker(s, 3, "解法：把知识画成一座可以走动的星系")
pic_cover(s, "02-galaxy.png", 0, 1.35, 7.55, 5.9)
veil(s, 0, 1.35, 7.55, 5.9, 0.22)
bullets(s, 8.0, 1.55, 4.6, 5.4, [
    "星系 = 章节，按因果顺序首尾相接",
    "恒星系 = 一组互相需要的方法",
    "恒星 = 知识点，行星 = 定理/定义",
    "连线 = 「因为 A，所以需要 B」",
    "虫洞 = 跨章节的隐藏依赖",
], 18, gap=16)
text(s, 8.0, 5.95, 4.6, 1.0, "每一层都可以点进去，\n镜头平滑推近，不跳转、不换页。", 14, DIM)

# ---------------------------------------------------------------- 04 内容规模
s = slide()
kicker(s, 4, "内容：112 个知识点，每个都写满四段", 0.62)
nums = [("9", "星系", "从解方程一路推到 SVD"), ("112", "知识点", "全部四段式，无占位"), ("300", "定理·定义", "逐行可展开的证明"), ("120", "因果连线", "每条都是完整因果句")]
for i, (n, label, desc) in enumerate(nums):
    x = 0.92 + i * 3.12
    text(s, x, 1.75, 2.9, 0.9, n, 46, CYAN, True)
    text(s, x, 2.72, 2.9, 0.4, label, 19, FG, True)
    text(s, x, 3.14, 2.85, 0.9, desc, 14, DIM)
rule(s, 0.94, 4.35, 11.5, RGBColor(0x27, 0x2F, 0x4A), 0.02)
text(s, 0.92, 4.6, 11.4, 0.4, "四段式的固定骨架", 18, PURPLE, True)
bullets(s, 0.92, 5.02, 11.4, 1.7, [
    "它是什么 → 它怎么来的（历史与动机）→ 为什么需要它（不用它的具体失败场景）",
    "另一角度怎么理解：至少两个真正不同的视角（代数 / 几何 / 计算 / 工程…）",
], 16, gap=8)
text(s, 0.92, 5.95, 11.4, 0.6, "「为什么需要它」一律写成失败场景，例如：不判定相容性，迭代法在无解时不报错，只会漂移出一个假解。", 14, GOLD)

# ---------------------------------------------------------------- 05 逐层进入
s = slide()
pic_cover(s, "03-system.png", 0, 0, W, H)
veil(s, 0, 0, W, 1.55, 0.72)
veil(s, 0, 5.55, W, 1.95, 0.72)
text(s, 0.9, 0.42, 11, 0.6, "三层下钻：宇宙 → 星系 → 恒星系 → 知识点", 30, FG, True)
text(s, 0.9, 5.85, 11.4, 1.2,
     "镜头 600–900ms easeInOutCubic 推近，两个场景交叉淡入；悬停任一节点，与它相连的连线亮起、其余暗下去。",
     17, FG)
text(s, 0.9, 6.55, 11.4, 0.5, "恒星系视图：每颗恒星是一个知识点，行星是它的定理", 13, DIM)

# ---------------------------------------------------------------- 06 四段详情
s = slide()
kicker(s, 6, "知识点页面：先讲清「为什么」，再讲「是什么」")
pic_cover(s, "04-concept.png", 7.5, 1.4, 5.1, 5.3)
veil(s, 7.5, 1.4, 5.1, 5.3, 0.3)
bullets(s, 0.9, 1.6, 6.2, 4.9, [
    "四段按因果顺序排：是什么 → 怎么来的 → 为什么需要 → 其他视角",
    "公式用 KaTeX 就地渲染，与正文同字号，不弹窗、不跳转",
    "关键词自动高亮，交叉引用可点击跳转并可「返回原处」",
    "整个面板居中展开，不打断当前星图",
], 17, gap=15)
text(s, 7.5, 6.78, 5.2, 0.4, "例：克莱姆法则（G2）· 公式与正文同字号", 12, DIM)

# ---------------------------------------------------------------- 07 证明
s = slide()
pic_cover(s, "05-proof.png", 0, 1.35, 7.4, 5.9)
veil(s, 0, 1.35, 7.4, 5.9, 0.2)
text(s, 8.0, 1.5, 4.5, 0.9, "证明不是贴上去的", 24, FG, True)
bullets(s, 8.0, 2.35, 4.5, 4.3, [
    "展开后逐行淡入，一行一个逻辑动作",
    "每行可独立标注、划线、写批注",
    "证明里引用的结论是可点的下划线小字",
    "「本证明用到」直接列出前置知识点",
], 16, gap=13)

# ---------------------------------------------------------------- 08 学习工具
s = slide()
kicker(s, 8, "阅读时的学习工具：标注、批注、跨章跳转")
pic_cover(s, "08-highlight.png", 0, 1.38, 7.2, 5.9)
veil(s, 0, 1.38, 7.2, 5.9, 0.2)
bullets(s, 7.75, 1.6, 4.8, 4.6, [
    "划词即出工具条：荧光笔 / 字色 / 下划线 / 批注",
    "荧光笔按底色亮度自动换深色字，亮底 8:1 以上对比度",
    "标注按知识点存在本机，刷新不丢",
    "批注以编号小圆点挂在原文上，可改可删可隐藏",
], 16, gap=14)
text(s, 7.75, 5.75, 4.8, 0.7, "（截图中的高亮与批注为真实交互结果）", 12, DIM)

# ---------------------------------------------------------------- 09 找得到
s = slide()
pic_cover(s, "07-mindmap.png", 0, 1.35, 8.0, 5.9, anchor="left")
veil(s, 0, 1.35, 8.0, 5.9, 0.18)
text(s, 8.35, 1.5, 4.4, 0.6, "三种「找得到」", 24, FG, True)
bullets(s, 8.35, 2.2, 4.3, 4.4, [
    "搜索：/ 聚焦，命中知识点并直接飞过去",
    "思维导图：把当前页的星系、恒星系、知识点与定理串成树",
    "小地图：右下角实时星图，悬停即在大图高亮",
    "面包屑与 Esc 逐层回退，不迷路",
], 15, gap=13)

# ---------------------------------------------------------------- 10 技术
s = slide()
kicker(s, 10, "技术：纯静态、零依赖、可离线")
bullets(s, 0.9, 1.6, 6.2, 4.6, [
    "HTML + CSS + 原生 JS，无构建、无框架、无 npm",
    "KaTeX 0.16.11 与字体全部本地化，断网可用",
    "每层独立场景 + CSS transform 镜头，缩放不糊",
    "全部动画走 requestAnimationFrame，支持「减少动画」",
    "布局为固定极坐标，随机数带种子，刷新不变形",
], 16, gap=14)
pic_cover(s, "10-mobile.png", 9.55, 1.5, 3.2, 5.0)
text(s, 7.35, 1.62, 2.1, 4.6,
     "手机竖屏\n同样可用：\n节点自动\n重排、字号\n不溢出。", 14, DIM)
text(s, 0.9, 6.3, 6.2, 0.5, "整站 18MB，其中 16MB 是验收截图，站点本身不到 1MB。", 12, DIM)

# ---------------------------------------------------------------- 11 质量
s = slide()
kicker(s, 11, "质量控制：把「看起来对」变成「检查过」")
bullets(s, 0.9, 1.6, 6.05, 4.8, [
    "KaTeX 严格模式逐条渲染 4848 处公式：0 语法错",
    "112 个知识点页面逐页打开：四段齐全、定理 ≥2、无残留",
    "四支自动体检脚本：结构 / 内容 / 独立复核 / 公式",
    "8 路并行审校 + 终审：改 80 个知识点、54 条定理",
], 16, gap=14)
text(s, 0.9, 5.9, 5.9, 1.0, "抓出的真错例：四阶对角线法则的反例自证失败、极大无关组判据缺前提、行随机矩阵与列向量迭代约定矛盾。", 13, GOLD)
# 右：数据卡
card = s.shapes.add_shape(1, Inches(7.15), Inches(1.62), Inches(5.3), Inches(4.6))
card.line.color.rgb = RGBColor(0x2A, 0x33, 0x52)
card.fill.solid()
card.fill.fore_color.rgb = RGBColor(0x0A, 0x0F, 0x1E)
card.shadow.inherit = False
text(s, 7.5, 1.95, 4.7, 0.4, "验收结果", 16, CYAN, True)
rows = [("122 · 112 页", "逐页渲染检查通过"), ("4848 / 0", "公式渲染数 / 语法错误数"), ("0 / 0", "结构硬伤 / 内容提示"), ("9 · 112 · 300 · 120", "星系 · 知识点 · 定理 · 连线")]
for i, (a, b) in enumerate(rows):
    y = 2.5 + i * 0.92
    text(s, 7.5, y, 4.7, 0.36, a, 20, FG, True)
    text(s, 7.5, y + 0.34, 4.7, 0.3, b, 11, DIM)

# ---------------------------------------------------------------- 12 操作演示
s = slide()
kicker(s, 12, "从双击到看完一条证明：一次完整走查", 0.42)
text(s, 0.9, 1.02, 11.6, 0.34,
     "下面六张图是同一次操作里连续拍下来的，全程没有刷新页面；镜头推近 + 场景交叉淡入，Esc 逐层返回。",
     12, RGBColor(0x8E, 0x9B, 0xC0))

STEPS = [
    ("01-universe.png", "1", "双击 index.html：宇宙总览",
     "9 个星系 + 5 条虫洞，连线标出因果方向"),
    ("02-galaxy.png", "2", "点进一个星系（例：G7 特征值）",
     "每个恒星系一条因果链，点进去继续下钻"),
    ("03-system.png", "3", "点进一个恒星系（特征多项式）",
     "恒星是知识点，绕它的小行星是定理"),
    ("04-concept.png", "4", "点开一个知识点",
     "四段：是什么 → 怎么来 → 为什么 → 其他视角", {"zoom": 0.14}),
    ("05-proof.png", "5", "点「展开证明」",
     "逐行淡入，每行都能划线、写批注", {"zoom": 0.14}),
    ("07-mindmap.png", "6", "按 / 搜索，或 M 打开思维导图",
     "任意跳转；Esc 逐层退回上一层", {"anchor": "left", "zoom": 0.03}),
]

CW, GAP = 3.68, 0.24
IMG_H = CW * 9 / 16
for i, step in enumerate(STEPS):
    img, num, title, desc = step[:4]
    opt = step[4] if len(step) > 4 else {}
    col, row = i % 3, i // 3
    x = 0.9 + col * (CW + GAP)
    y = 1.42 + row * (IMG_H + 0.92)
    pic_cover(s, img, x, y, CW, IMG_H, anchor=opt.get("anchor", "center"),
              zoom=opt.get("zoom", 0.0))
    # 编号圆点（放在图片下方的说明行里，不压住截图）
    dot = s.shapes.add_shape(9, Inches(x), Inches(y + IMG_H + 0.09), Inches(0.29), Inches(0.29))
    dot.line.fill.background()
    dot.fill.solid()
    dot.fill.fore_color.rgb = CYAN
    dot.shadow.inherit = False
    text(s, x, y + IMG_H + 0.12, 0.29, 0.26, num, 12, RGBColor(0x05, 0x07, 0x0F), True, align=PP_ALIGN.CENTER)
    # 说明
    text(s, x + 0.36, y + IMG_H + 0.1, CW - 0.36, 0.28, title, 11, FG, True)
    text(s, x, y + IMG_H + 0.36, CW, 0.26, desc, 9, RGBColor(0x9E, 0xAB, 0xCC), line=1.1)

prs.save(OUT)
print("saved", OUT, os.path.getsize(OUT) // 1024, "KB", len(prs.slides.__iter__.__self__._sldIdLst), "slides")

# -*- coding: utf-8 -*-
"""用真实字体度量模拟换行，检查每页文本是否溢出文本框 / 超出画布。"""
import os

from PIL import ImageFont
from pptx import Presentation
from pptx.util import Emu

PPTX = r"F:\_2Study\线代\线代网站\线性代数宇宙.pptx"
FONT_PATHS = [r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\msyhbd.ttc", r"C:\Windows\Fonts\simhei.ttf"]
DPI = 96.0

fonts = {}


def font(size_pt, bold=False):
    px = max(6, int(round(size_pt * DPI / 72.0)))
    key = (px, bold)
    if key not in fonts:
        path = FONT_PATHS[1] if (bold and os.path.exists(FONT_PATHS[1])) else FONT_PATHS[0]
        fonts[key] = ImageFont.truetype(path, px)
    return fonts[key]


def text_width(s, size_pt, bold=False):
    f = font(size_pt, bold)
    return f.getlength(s)


def wrap_lines(txt, size_pt, bold, width_px):
    """按字符逐个累加，模拟 CJK 换行。返回行数。"""
    lines, cur = 1, 0.0
    for ch in txt:
        w = text_width(ch, size_pt, bold)
        if ch == "\n":
            lines += 1
            cur = 0.0
            continue
        if cur + w > width_px and ch not in "，。、；：！？）」』":
            lines += 1
            cur = w
        else:
            cur += w
    return lines


def main():
    prs = Presentation(PPTX)
    SW, SH = prs.slide_width, prs.slide_height
    problems = []
    for idx, s in enumerate(prs.slides, 1):
        for sh in s.shapes:
            if sh.left is None:
                continue
            if sh.left < -Emu(1) or sh.top < -Emu(1) or sh.left + sh.width > SW + Emu(1) or sh.top + sh.height > SH + Emu(1):
                problems.append((idx, "越界", sh.shape_type, round(Emu(sh.left).inches, 2), round(Emu(sh.top).inches, 2)))
            if not sh.has_text_frame:
                continue
            tf = sh.text_frame
            box_w_px = Emu(sh.width).inches * DPI - 2
            box_h_px = Emu(sh.height).inches * DPI
            need = 0.0
            for p in tf.paragraphs:
                if not p.runs:
                    continue
                size = p.runs[0].font.size.pt if p.runs[0].font.size else 18
                bold = bool(p.runs[0].font.bold)
                txt = "".join(r.text for r in p.runs)
                n = wrap_lines(txt, size, bold, box_w_px)
                ls = p.line_spacing or 1.2
                need += n * size * 1.2 * ls * DPI / 72.0 * 1.0
                need += (p.space_after.pt if p.space_after else 0) * DPI / 72.0
            if need > box_h_px + 6:
                first = tf.paragraphs[0].runs[0].text[:18] if tf.paragraphs and tf.paragraphs[0].runs else ""
                problems.append((idx, "文本可能溢出", round(need - box_h_px), "px", first))
    print("幻灯片", len(prs.slides.__iter__.__self__._sldIdLst), "页")
    if not problems:
        print("没有发现溢出或越界")
    for p in problems:
        print(" - 第%d页 %s %s" % (p[0], p[1], p[2:]))


if __name__ == "__main__":
    main()

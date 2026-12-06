#!/usr/bin/env python3
"""内容质量体检（在 validate_data.py 之外）：只读 data.js，输出可疑项，不阻塞构建。

用法：python tools/qa_content.py [--strict]
退出码：0 = 没有硬伤；1 = 有硬伤（缺段/结构错/重复/定理 id 冲突等）
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data.js")

TITLE_PREFIX = ("定义：", "定理：", "性质：", "推论：", "例：", "反例：", "引理：", "命题：")
FAIL_CUE = ("就会", "就会坏", "无法", "算不动", "不能", "失效", "矛盾", "歧义", "丢失",
            "误差", "爆炸", "不可逆", "解不", "分不清", "错", "坏", "退化", "病态",
            "无穷", "不存在", "没有", "判不", "猜", "撞", "重复", "依赖", "不唯一",
            "一旦", "若不", "只知道", "只数", "缺了", "少了", "没人", "空转", "误判",
            "作废", "毫无意义", "失去依据", "白白", "看不出", "不区分", "不规定", "不分块",
            "如果", "白算", "按定义", "拿不到", "几十年")


def load():
    s = open(DATA, encoding="utf-8").read()
    return json.loads(s.split("/*__JSON_START__*/")[1].split("/*__JSON_END__*/")[0])


def main():
    strict = "--strict" in sys.argv
    d = load()
    cons = [c for g in d["galaxies"] for s in g["systems"] for c in s["concepts"]]
    stub = [c for c in cons if c.get("stub")]
    hard, soft = [], []

    if stub:
        hard.append("仍有 %d 个 stub：%s" % (len(stub), "、".join(c["id"] for c in stub[:6])))

    seen_what = {}
    th_ids = {}
    for c in cons:
        if c.get("stub"):
            continue
        cid = c["id"]
        what, origin, why = c.get("what", ""), c.get("origin", ""), c.get("why", "")
        angles = c.get("angles") or []
        if len(what) < 60:
            soft.append("%s what 偏短（%d 字）" % (cid, len(what)))
        if len(origin) < 90:
            soft.append("%s origin 偏短（%d 字）" % (cid, len(origin)))
        if len(why) < 70:
            soft.append("%s why 偏短（%d 字）" % (cid, len(why)))
        if not any(k in why for k in FAIL_CUE):
            soft.append("%s why 里看不出「不用会坏在哪」" % cid)
        if len(angles) < 2:
            hard.append("%s angles 少于 2 条" % cid)
        for i, a in enumerate(angles):
            if "视角" not in a[:12]:
                soft.append("%s angles[%d] 没有「××视角：」前缀" % (cid, i))
        if what in seen_what:
            soft.append("%s 与 %s 的 what 完全相同" % (cid, seen_what[what]))
        else:
            seen_what[what] = cid
        ths = c.get("theorems") or []
        if not 1 <= len(ths) <= 4:
            hard.append("%s 的 theorems 数量 %d（要求 1–4）" % (cid, len(ths)))
        for t in ths:
            tid = t.get("id", "")
            if not re.fullmatch(r"t\d+_\d+_\d+[a-d]?", tid):
                hard.append("%s 的定理 id 形态异常：%s" % (cid, tid))
            if tid in th_ids:
                hard.append("定理 id 重复：%s（%s 与 %s）" % (tid, th_ids[tid], cid))
            th_ids[tid] = cid
            if not str(t.get("title", "")).startswith(TITLE_PREFIX):
                soft.append("%s 的定理标题缺前缀：%s" % (cid, t.get("title", "")[:14]))
            lines = t.get("proof") or []
            if not 2 <= len(lines) <= 8:
                soft.append("%s 的 %s 证明 %d 行（建议 2–8 行）" % (cid, tid, len(lines)))
            if "\\" in str(t.get("statement", "")) and "$" not in str(t.get("statement", "")):
                soft.append("%s 的 %s 有裸 LaTeX 但没写 $…$" % (cid, tid))
        if not any(ch.isascii() is False for ch in (c.get("glyph") or "")) and not c.get("glyph"):
            soft.append("%s 缺 glyph" % cid)
        if len(c.get("glyph") or "") > 10:
            soft.append("%s 的 glyph 偏长：%s" % (cid, c.get("glyph")))
        if len(c.get("related") or []) < 2:
            soft.append("%s related 少于 2 条" % cid)

    # 每个恒星系至少一条知识点连线（level 2 场景才不是空环）
    for g in d["galaxies"]:
        for s in g["systems"]:
            ids = {c["id"] for c in s["concepts"]}
            if len(ids) < 2:
                continue          # 单知识点恒星系本来就没有“知识点之间”的连线
            n = sum(1 for e in d["edges"]
                    if e.get("type") == "concept" and e.get("from") in ids and e.get("to") in ids)
            if n == 0:
                hard.append("恒星系 %s（%s）没有任何知识点连线" % (s["id"], s["name"]))
            elif n < len(ids) - 1:
                soft.append("恒星系 %s 只有 %d 条连线（%d 个知识点）" % (s["id"], n, len(ids)))

    print("知识点 %d（完整 %d / 骨架 %d）· 定理 %d · 连线 %d" %
          (len(cons), len(cons) - len(stub), len(stub), len(th_ids), len(d["edges"])))
    print("硬伤 %d · 提示 %d" % (len(hard), len(soft)))
    for x in hard:
        print("  [硬]", x)
    if soft:
        for x in soft[:40]:
            print("  [软]", x)
        if len(soft) > 40:
            print("  … 另有 %d 条提示" % (len(soft) - 40))
    return 0 if not hard else 1


if __name__ == "__main__":
    sys.exit(main())

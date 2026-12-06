"""内容体检（独立于子代理）：字数、四段、失败场景线索、角度前缀、重复句、公式配对。"""
import json
import re
import sys
from collections import Counter

DATA = r"F:\_2Study\线代\线代网站\data.js"
CUE = re.compile(r"没有|不然|否则|会坏|无从|算不出|证明不了|说不清|不可复现|失效|错误|无法|只能|代价|问题在于|后果|"
                 r"一旦|若不|只知道|只数|缺了|少了|没人|空转|误判|作废|毫无意义|失去依据|白白|看不出|不区分|不规定|不分块|"
                 r"如果|白算|错|拿不到|几十年|算不完")
ANG = re.compile(r"^[^：:]{2,10}[：:]")
ws = re.compile(r"\s+")


def zh_len(s):
    s = re.sub(r"\$+", "", s or "")   # 保留公式内容，只去掉定界符
    s = re.sub(r"\{\{[^}]*\}\}", "词", s)
    s = re.sub(r"==|\*\*|__", "", s)
    return len(ws.sub("", s))


def main():
    raw = open(DATA, encoding="utf-8").read()
    d = json.loads(raw.split("/*__JSON_START__*/")[1].split("/*__JSON_END__*/")[0])
    issues = []
    seen_sent = {}
    n = 0
    for g in d["galaxies"]:
        for sy in g["systems"]:
            for c in sy["concepts"]:
                n += 1
                cid = c["id"]
                if c.get("stub"):
                    issues.append((cid, "仍是骨架"))
                    continue
                for k, lo, hi in (("what", 80, 160), ("origin", 120, 260), ("why", 100, 220)):
                    t = c.get(k) or ""
                    L = zh_len(t)
                    if not t.strip():
                        issues.append((cid, "%s 缺失" % k))
                    elif L < lo * 0.7:
                        issues.append((cid, "%s 过短 %d 字（下限 %d）" % (k, L, lo)))
                    elif L > hi * 1.5:
                        issues.append((cid, "%s 过长 %d 字（上限 %d）" % (k, L, hi)))
                why = c.get("why") or ""
                if not CUE.search(why):
                    issues.append((cid, "why 段没有失败场景线索"))
                angs = c.get("angles") or []
                if len(angs) < 2:
                    issues.append((cid, "角度只有 %d 条" % len(angs)))
                for i, a in enumerate(angs):
                    if zh_len(a) < 25:
                        issues.append((cid, "角度%d 过短 %d 字" % (i + 1, zh_len(a))))
                    if not ANG.search(a.strip()):
                        issues.append((cid, "角度%d 没有前缀（如「代数视角：」）" % (i + 1)))
                for k in ("what", "origin", "why"):
                    for s in re.split(r"[。；]", c.get(k) or ""):
                        s = ws.sub("", s)
                        if len(s) >= 18:
                            if s in seen_sent:
                                issues.append((cid, "与 %s 有重复句" % seen_sent[s]))
                            else:
                                seen_sent[s] = cid
                for t in c.get("theorems") or []:
                    if not (t.get("statement") or "").strip():
                        issues.append((t["id"], "陈述为空"))
                    if not (t.get("proof") or []):
                        issues.append((t["id"], "证明为空"))
                    if t.get("type") not in ("definition", "theorem", "property", "corollary", "example"):
                        issues.append((t["id"], "type 非法：" + str(t.get("type"))))
                # 公式配对（$ 数量、{} 配对）
                for k in ("what", "origin", "why"):
                    txt = c.get(k) or ""
                    if txt.count("$") % 2:
                        issues.append((cid, "%s 的 $ 未配对" % k))
                for t in c.get("theorems") or []:
                    txt = (t.get("statement") or "") + "".join(t.get("proof") or [])
                    if txt.count("$") % 2:
                        issues.append((t["id"], "$ 未配对"))
                    if txt.count("{") != txt.count("}"):
                        issues.append((t["id"], "花括号不配对"))
    print("检查知识点 %d 个，问题 %d 条" % (n, len(issues)))
    kind = Counter(i[1].split(" ")[0].split("过")[0] for i in issues)
    for k, v in kind.most_common():
        print("  %-28s %d" % (k, v))
    for cid, msg in issues:
        print("  - %-10s %s" % (cid, msg))
    return 0


if __name__ == "__main__":
    sys.exit(main())

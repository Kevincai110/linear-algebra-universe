"""生成每个星系的写作简报 content/brief.<gid>.md（只读 data.js，不改它）。"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data.js")
OUT = os.path.join(ROOT, "content")


def load():
    s = open(DATA, encoding="utf-8").read()
    return json.loads(s.split("/*__JSON_START__*/")[1].split("/*__JSON_END__*/")[0])


def main():
    d = load()
    os.makedirs(OUT, exist_ok=True)
    systems = {s["id"]: s for g in d["galaxies"] for s in g["systems"]}
    concepts = {c["id"]: c for g in d["galaxies"] for s in g["systems"] for c in s["concepts"]}
    con_sys = {c["id"]: s["id"] for s in systems.values() for c in s["concepts"]}

    for g in d["galaxies"]:
        if g["id"] == "g1":
            continue
        L = []
        L.append("# 写作简报 · %s（%s）" % (g["name"], g["id"]))
        L.append("")
        L.append("- 星系问题：%s" % g["question"])
        L.append("- 星系导语：%s" % g["intro"])
        L.append("- 本星系共 %d 个恒星系、%d 个知识点，全部待补全。" %
                 (len(g["systems"]), sum(len(s["concepts"]) for s in g["systems"])))
        L.append("")
        L.append("## 恒星系与知识点（名称与 id 已定，不要改动）")
        L.append("")
        for s in g["systems"]:
            L.append("### %s · %s（%s）" % (s["id"], s["name"], s["chainNote"]))
            for c in s["concepts"]:
                L.append("- `%s` **%s**" % (c["id"], c["name"]))
            L.append("")
        # 进/出本星系的连线（说明这条主线的因果位置）
        L.append("## 与本星系相连的因果边（已存在，写内容时不要与之矛盾）")
        L.append("")
        found = False
        for e in d["edges"]:
            if e["from"] == g["id"] or e["to"] == g["id"]:
                found = True
                L.append("- `%s → %s`：%s" % (e["from"], e["to"], e["label"]))
        if not found:
            L.append("（无）")
        L.append("")
        # 参考：G1 已完成的系统边，作为写法样例
        L.append("## 知识点之间连线的写法样例（G1 已有）")
        L.append("")
        for e in [x for x in d["edges"] if x["type"] == "concept"][:4]:
            L.append("- `%s → %s`：%s" % (e["from"], e["to"], e["label"]))
        L.append("")
        L.append("## 相邻知识点（可写进 related 或 {{}} 引用）")
        L.append("")
        for s in g["systems"]:
            ids = [c["id"] for c in s["concepts"]]
            for c in s["concepts"]:
                near = [i for i in ids if i != c["id"]]
                L.append("- `%s` %s ↔ %s" % (c["id"], c["name"], "、".join(near)))
        L.append("")
        path = os.path.join(OUT, "brief.%s.md" % g["id"])
        open(path, "w", encoding="utf-8", newline="\n").write("\n".join(L))
        print("写出", path)


if __name__ == "__main__":
    sys.exit(main())

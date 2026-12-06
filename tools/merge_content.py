#!/usr/bin/env python3
"""把 content/gN.json 合并进 data.js。

用法：
  python tools/merge_content.py            # 合并所有已存在的 content/g*.json
  python tools/merge_content.py g2 g3      # 只合并指定星系
  python tools/merge_content.py --check    # 只检查，不写文件

规则：
  - 只覆盖四段式/定理/关联等正文字段，id、name、stub 由脚本处理；
  - 知识点之间新增的连线 id 统一为 e_<from>__<to>，type=concept；
  - 任何结构问题（id 不存在、跨系统连线、定理 id 重复、label 缺因果）都会中止且不写文件。
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data.js")
CONTENT = os.path.join(ROOT, "content")
FIELDS = ("tex", "glyph", "what", "origin", "why", "angles", "theorems", "related")
CAUSAL = re.compile(r"因为|所以|才")


def load():
    src = open(DATA, encoding="utf-8").read()
    head, rest = src.split("/*__JSON_START__*/")
    body, tail = rest.split("/*__JSON_END__*/")
    return src, head, json.loads(body), tail


def dump(src, head, data, tail):
    body = json.dumps(data, ensure_ascii=False, indent=2)
    return head + "/*__JSON_START__*/" + "\n" + body + "\n" + "/*__JSON_END__*/" + tail


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    check_only = "--check" in sys.argv
    src, head, data, tail = load()

    sys_by_id = {s["id"]: s for g in data["galaxies"] for s in g["systems"]}
    con_by_id = {c["id"]: c for s in sys_by_id.values() for c in s["concepts"]}
    con_sys = {c["id"]: s["id"] for s in sys_by_id.values() for c in s["concepts"]}

    files = sorted(f for f in os.listdir(CONTENT) if re.fullmatch(r"g\d+\.json", f))
    if args:
        files = [f for f in files if f[:-5] in args]
    if not files:
        print("没有找到 content/g*.json")
        return 1

    errors, added_concepts, added_edges = [], 0, 0
    edge_by_id = {e["id"]: e for e in data["edges"]}
    theorem_ids = {t["id"] for c in con_by_id.values() for t in c.get("theorems") or []}

    for fn in files:
        gid = fn[:-5]
        try:
            payload = json.load(open(os.path.join(CONTENT, fn), encoding="utf-8"))
        except Exception as exc:
            errors.append("%s 不是合法 JSON：%s" % (fn, exc))
            continue
        cons = payload.get("concepts") or {}
        edges = payload.get("edges") or []
        if not cons:
            errors.append("%s 里没有 concepts" % fn)
            continue

        for cid, body in cons.items():
            if cid not in con_by_id:
                errors.append("%s 出现未知知识点 %s" % (fn, cid))
                continue
            if not cid.startswith("c" + gid[1:] + "_"):
                errors.append("%s 里的 %s 不属于该星系" % (fn, cid))
                continue
            for f in ("what", "origin", "why"):
                if not str(body.get(f, "")).strip():
                    errors.append("%s 缺少 %s" % (cid, f))
            if len(body.get("angles") or []) < 2:
                errors.append("%s 的 angles 少于 2 条" % cid)
            ths = body.get("theorems") or []
            if not 1 <= len(ths) <= 4:
                errors.append("%s 的 theorems 数量为 %d（要求 1–4）" % (cid, len(ths)))
            for t in ths:
                if t.get("type") not in ("definition", "theorem", "property", "corollary", "example"):
                    errors.append("%s 的定理 type 非法：%s" % (cid, t.get("type")))
                if not str(t.get("statement", "")).strip():
                    errors.append("%s 的定理 %s 缺 statement" % (cid, t.get("id")))
                if len(t.get("proof") or []) < 2:
                    errors.append("%s 的定理 %s 证明少于 2 行" % (cid, t.get("id")))
                tid = t.get("id", "")
                if tid in theorem_ids and tid not in {
                        x["id"] for x in (con_by_id[cid].get("theorems") or [])}:
                    errors.append("定理 id 重复：%s（%s）" % (tid, cid))
                theorem_ids.add(tid)
            for r in body.get("related") or []:
                tgt = r if isinstance(r, str) else r.get("target")
                if tgt not in con_by_id:
                    errors.append("%s 的 related 指向不存在的 %s" % (cid, tgt))
            # 结构校验通过后才落库
            old = con_by_id[cid]
            new = {"id": cid, "name": old["name"]}
            for f in FIELDS:
                if f in ("angles", "theorems", "related"):
                    new[f] = body.get(f) or []
                else:
                    new[f] = body.get(f, "") or ""
            old.clear()
            old.update(new)
            added_concepts += 1

        for e in edges:
            f, t = e.get("from"), e.get("to")
            if f not in con_by_id or t not in con_by_id:
                errors.append("%s 的连线端点不存在：%s → %s" % (fn, f, t))
                continue
            if con_sys[f] != con_sys[t]:
                errors.append("%s 的连线跨系统：%s → %s" % (fn, f, t))
                continue
            if not CAUSAL.search(e.get("label", "")):
                errors.append("%s 的连线 %s → %s 的 label 缺因果句式" % (fn, f, t))
                continue
            eid = "e_%s__%s" % (f, t)
            item = {"id": eid, "from": f, "to": t, "type": "concept",
                    "curvature": e.get("curvature", 0.12), "label": e["label"]}
            if eid in edge_by_id:
                edge_by_id[eid].update(item)
            else:
                data["edges"].append(item)
                edge_by_id[eid] = item
            added_edges += 1

    if errors:
        print("合并中止，发现 %d 个问题：" % len(errors))
        for e in errors[:40]:
            print(" -", e)
        return 1

    stub_left = sum(1 for c in con_by_id.values() if c.get("stub"))
    print("合并 %d 个文件：知识点 %d 个，连线 %d 条；剩余骨架 %d 个" %
          (len(files), added_concepts, added_edges, stub_left))
    if not check_only:
        open(DATA, "w", encoding="utf-8", newline="\n").write(dump(src, head, data, tail))
        print("已写入 data.js")
    return 0


if __name__ == "__main__":
    sys.exit(main())

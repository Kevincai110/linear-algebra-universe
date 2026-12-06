#!/usr/bin/env python3
"""数据层校验：JSON 合法性、引用完整性、富文本标记配对、结构完整性。

用法：python tools/validate_data.py [data.js]
退出码 0 = 全部通过；1 = 有问题（逐条打印）。
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDENT = re.compile(r'^[a-z0-9_]+$')
MARK_PAIRS = [('==', r'==[^=\n]+=='), ('**', r'\*\*[^*\n]+\*\*'), ('__', r'__[^_\n]+__')]


def load(path):
    src = open(path, encoding='utf-8').read()
    a = src.index('/*__JSON_START__*/') + len('/*__JSON_START__*/')
    b = src.index('/*__JSON_END__*/')
    return json.loads(src[a:b])


def check_marks(text, where, errors):
    for name, pat in MARK_PAIRS:
        opens = text.count(name)
        closed = len(re.findall(pat, text))
        if opens != closed * len(name):
            errors.append(f'{where}: 标记 {name} 未配对（出现 {opens} 次，成对 {closed} 组）')


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'data.js')
    data = load(path)
    errors = []

    galaxies = data.get('galaxies', [])
    systems = [s for g in galaxies for s in g.get('systems', [])]
    concepts = [c for s in systems for c in s.get('concepts', [])]
    theorems = [t for c in concepts for t in c.get('theorems', [])]
    edges = data.get('edges', [])

    print(f'星系 {len(galaxies)} · 恒星系 {len(systems)} · 知识点 {len(concepts)} · '
          f'定理/性质/定义 {len(theorems)} · 连线 {len(edges)}')
    print(f'其中完整内容 {sum(1 for c in concepts if not c.get("stub"))} 个，骨架 {sum(1 for c in concepts if c.get("stub"))} 个')

    ids = {g['id'] for g in galaxies} | {s['id'] for s in systems} | \
          {c['id'] for c in concepts} | {t['id'] for t in theorems}

    for g in galaxies:
        if not IDENT.match(g.get('id', '')):
            errors.append(f'星系 id 非法：{g.get("id")}')
        if not g.get('question'):
            errors.append(f'{g.get("id")} 缺少 question（星系主问题）')

    for c in concepts:
        if not c.get('name'):
            errors.append(f'{c.get("id")} 缺少 name')
        if not c.get('stub'):
            for field in ('what', 'origin', 'why'):
                if not str(c.get(field, '')).strip():
                    errors.append(f'{c["id"]} 四段式缺少 {field}')
            if len(c.get('angles') or []) < 2:
                errors.append(f'{c["id"]} 少于 2 个「另一角度」')

    for t in theorems:
        if t.get('type') not in ('definition', 'theorem', 'property', 'corollary', 'example'):
            errors.append(f'{t.get("id")} 的 type 不合法：{t.get("type")}（应为 definition/theorem/property/corollary/example）')
        for u in t.get('uses') or []:
            if u not in ids:
                errors.append(f'{t["id"]} uses 指向不存在的 {u}')
        for k in (t.get('refNotes') or {}):
            if k not in ids:
                errors.append(f'{t["id"]} refNotes 指向不存在的 {k}')

    for e in edges:
        for k in ('from', 'to'):
            if e.get(k) not in ids:
                errors.append(f'连线 {e.get("id")} 的 {k} 指向不存在的 {e.get(k)}')
        if not str(e.get('label', '')).strip():
            errors.append(f'连线 {e.get("id")} 缺因果说明')

    for c in concepts:
        for r in c.get('related') or []:
            target = r if isinstance(r, str) else r.get('target')
            if target not in ids:
                errors.append(f'{c["id"]} related 指向不存在的 {target}')
        for field in ('what', 'origin', 'why'):
            check_marks(str(c.get(field, '')), f'{c["id"]}.{field}', errors)
        for i, a in enumerate(c.get('angles') or []):
            check_marks(str(a), f'{c["id"]}.angles[{i}]', errors)

    if errors:
        print(f'\n发现 {len(errors)} 个问题：')
        for e in errors:
            print(' -', e)
        return 1
    print('\n校验通过：引用完整、标记配对、结构齐全。')
    return 0


if __name__ == '__main__':
    sys.exit(main())

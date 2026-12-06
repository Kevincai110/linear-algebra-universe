"""用浏览器里的 KaTeX 严格模式把所有 $…$ 渲染一遍，找语法错误。"""
import sys
import time

from cdp import Chrome

BASE = "http://127.0.0.1:8765/"

JS = r"""(()=>{
  const D=LA.data, out=[], re=/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let seen=0;
  const check=(txt, where)=>{
    re.lastIndex=0; let m;
    while((m=re.exec(txt))){
      const tex=m[1]!=null?m[1]:m[2]; seen++;
      try{ katex.renderToString(tex,{displayMode:m[1]!=null,throwOnError:true,strict:'ignore'}); }
      catch(e){ out.push(where+' :: '+tex.slice(0,90)+' :: '+String(e.message||e).slice(0,70)); }
    }
  };
  for(const g of D.galaxies)for(const s of g.systems)for(const c of s.concepts){
    for(const k of ['what','origin','why']) check(c[k]||'', c.id+'.'+k);
    (c.angles||[]).forEach((a,i)=>check(a, c.id+'.angles'+i));
    if(c.tex) check('$'+c.tex+'$', c.id+'.tex');
    for(const t of (c.theorems||[])){
      check(t.statement||'', t.id+'.statement');
      (t.proof||[]).forEach((l,i)=>check(l, t.id+'.proof'+i));
      if(t.title) check(t.title, t.id+'.title');
    }
  }
  for(const e of (D.edges||[])) check(e.label||'', e.id+'.label');
  return {seen, n: out.length, list: out.slice(0,40)};
})()"""


def main():
    c = Chrome(1440, 900)
    try:
        c.navigate(BASE, 1.0)
        for _ in range(40):
            if c.js("LA.katex && LA.katex.state === 'ready'"):
                break
            time.sleep(0.25)
        r = c.js(JS)
        print("公式 %d 处，语法错误 %d 处" % (r["seen"], r["n"]))
        for x in r["list"]:
            print("  -", x)
        return 0 if r["n"] == 0 else 1
    finally:
        c.close()


if __name__ == "__main__":
    sys.exit(main())

"""为作品提交 PPT 抓 2 倍分辨率的成品截图。"""
import time

from cdp import Chrome

BASE = "http://127.0.0.1:8765/"
OUT = "../preview/deck/"


def boot(c):
    c.navigate(BASE, 1.2)
    for _ in range(80):
        if c.js("(()=>{const l=document.getElementById('loading');return !!l&&l.classList.contains('done')&&!!document.querySelector('#stage .scene.is-live');})()"):
            c.wait(2.2)
            return
        time.sleep(0.25)


def main():
    c = Chrome(1440, 900)
    try:
        c.cmd("Emulation.setDeviceMetricsOverride", width=1440, height=900,
              deviceScaleFactor=2, mobile=False)
        boot(c)

        # 1 宇宙
        c.move(12, 720)
        c.wait(1.0)
        c.shot(OUT + "01-universe.png")

        # 2 星系 G9
        c.js("location.hash='#g9'")
        c.wait(2.0)
        c.move(720, 830)
        c.wait(0.8)
        c.shot(OUT + "02-galaxy.png")

        # 3 恒星系 s2_4
        c.js("location.hash='#g2/s2_4'")
        c.wait(2.0)
        c.move(720, 830)
        c.wait(0.8)
        c.shot(OUT + "03-system.png")

        # 4 知识点四段
        c.js("LA.panel.open('c2_4_1')")
        c.wait(1.4)
        c.js("(()=>{const b=document.querySelector('#panel .p-body');b.scrollTop=0;})()")
        c.move(12, 720)
        c.wait(0.6)
        c.shot(OUT + "04-concept.png")

        # 5 证明展开
        c.js("(()=>{const t=document.querySelector('#panel .thm');if(t)t.querySelector('.thm-toggle').click();})()")
        c.wait(1.2)
        c.js("(()=>{const b=document.querySelector('#panel .p-body');b.scrollTop=b.scrollHeight*0.55;})()")
        c.wait(0.6)
        c.shot(OUT + "05-proof.png")

        # 6 关联 + 公式
        c.js("LA.panel.open('c2_1_1')")
        c.wait(1.2)
        c.js("(()=>{const w=document.querySelector('.rel-wrap');if(w&&!w.classList.contains('rel-open'))w.querySelector('.related-toggle').click();})()")
        c.wait(0.9)
        c.js("(()=>{const b=document.querySelector('#panel .p-body');b.scrollTop=b.scrollHeight;})()")
        c.wait(0.6)
        c.shot(OUT + "06-related.png")

        # 7 思维导图
        c.js("location.hash='#g7/s7_2/c7_2_1'")
        c.wait(1.8)
        c.key("m", "KeyM", 77, 0.9)
        c.wait(1.0)
        c.shot(OUT + "07-mindmap.png")
        c.key("m", "KeyM", 77, 0.6)

        # 8 荧光笔
        c.js("localStorage.clear()")
        c.js("LA.panel.open('c1_3_1')")
        c.wait(1.2)
        lead = "#panel .p-body .sec:nth-of-type(1) p.lead"
        c.js("document.querySelector('%s').scrollIntoView({block:'center'})" % lead)
        c.move(12, 720)
        c.wait(0.4)
        ok = c.drag_text(lead)
        if ok and c.js("!document.getElementById('sel-toolbar').hidden"):
            c.click('#sel-toolbar .st-sw[data-k="hl"][data-c="#ffd166"]', 0.9)
        c.js("(()=>{const b=document.querySelector('#panel .p-body');b.scrollTop=0;})()")
        c.move(12, 720)
        c.wait(0.6)
        c.shot(OUT + "08-highlight.png")

        # 9 搜索
        c.js("localStorage.clear()")
        c.key("Escape", "Escape", 27, 0.7)
        c.key("/", "Slash", 191, 0.4)
        c.type_text("奇异值")
        c.wait(0.9)
        c.shot(OUT + "09-search.png")
        c.key("Escape", "Escape", 27, 0.5)

        # 10 移动端
        c.cmd("Emulation.setDeviceMetricsOverride", width=390, height=844,
              deviceScaleFactor=3, mobile=True)
        c.wait(1.2)
        c.js("location.hash='#g4'")
        c.wait(1.8)
        c.shot(OUT + "10-mobile.png")
        print("ok")
    finally:
        c.close()


if __name__ == "__main__":
    main()

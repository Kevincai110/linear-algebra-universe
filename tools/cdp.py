"""极简 Edge CDP 驱动：给 tools/check_katex.py 这类浏览器验收脚本用。

用法：先 `python -m http.server 8765 --bind 127.0.0.1`，再 `python tools/check_katex.py`。
需要一个可用的 Edge；路径在下方 EDGE 常量里改。
"""
import json, os, socket, subprocess, tempfile, time, urllib.request
import websocket

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


class Chrome:
    @staticmethod
    def _free_port():
        s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p

    def __init__(self, w=1440, h=900, port=None):
        port = port or self._free_port()
        self.w, self.h, self.port = w, h, port
        self.profile = tempfile.mkdtemp(prefix="cdp-")
        self.proc = subprocess.Popen([EDGE, "--headless=new", "--disable-gpu", "--no-first-run",
            "--no-default-browser-check", "--disable-extensions", "--remote-debugging-port=%d" % port,
            "--user-data-dir=" + self.profile, "--window-size=%d,%d" % (w, h), "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.ws = None
        for _ in range(80):
            try:
                data = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/json/list" % port, timeout=1).read())
                page = [t for t in data if t["type"] == "page"][0]
                self.ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=20, max_size=64*1024*1024)
                self.ws.settimeout(20)
                break
            except Exception:
                time.sleep(0.25)
        if not self.ws:
            raise RuntimeError("CDP 连接失败")
        self._id = 0; self._errs = []
        self.cmd("Page.enable"); self.cmd("Runtime.enable"); self.cmd("Log.enable")
        self.cmd("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=1, mobile=False)

    def cmd(self, method, **params):
        self._id += 1
        self.ws.send(json.dumps({"id": self._id, "method": method, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("method") == "Runtime.exceptionThrown":
                self._errs.append(str(msg["params"]["exceptionDetails"].get("text", "?"))[:200])
            if msg.get("method") == "Log.entryAdded":
                e = msg["params"]["entry"]
                if e.get("level") == "error":
                    self._errs.append(e.get("text", "?")[:200])
            if msg.get("id") == self._id:
                if "error" in msg:
                    raise RuntimeError(method + ": " + json.dumps(msg["error"]))
                return msg.get("result", {})

    def js(self, expr):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True, userGesture=True)
        if r.get("exceptionDetails"):
            raise RuntimeError(str(r["exceptionDetails"])[:300])
        return r["result"].get("value")

    def wait(self, s=0.5): time.sleep(s)
    def navigate(self, url, settle=0.8):
        self.cmd("Page.navigate", url=url); time.sleep(settle)
    def errors(self): return [e for e in self._errs if e]

    def move(self, x, y, buttons=0):
        self.cmd("Input.dispatchMouseEvent", type="mouseMoved", x=x, y=y, button="none" if not buttons else "left", buttons=buttons)
    def down(self, x, y):
        self.cmd("Input.dispatchMouseEvent", type="mousePressed", x=x, y=y, button="left", buttons=1, clickCount=1)
    def up(self, x, y):
        self.cmd("Input.dispatchMouseEvent", type="mouseReleased", x=x, y=y, button="left", buttons=0, clickCount=1)
    def click_at(self, x, y, wait=0.5):
        self.move(x, y); time.sleep(0.04); self.down(x, y); self.up(x, y); time.sleep(wait)

    def click(self, sel, wait=0.6, scroll=False):
        if scroll:
            self.js("(()=>{const e=document.querySelector(%s);if(e)e.scrollIntoView({block:'center'});})()" % json.dumps(sel))
            time.sleep(0.3)
        r = self.rect(sel)
        if not r:
            return False
        self.click_at(r["cx"], r["cy"], wait); return True

    def rect(self, sel):
        return self.js("""(()=>{const e=document.querySelector(%s);if(!e)return null;const r=e.getBoundingClientRect();
          if(!r.width&&!r.height)return null;
          return {x:r.x,y:r.y,w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2};})()""" % json.dumps(sel))

    def drag(self, x1, y1, x2, y2, steps=12, wait=0.4):
        self.move(x1, y1); time.sleep(0.03); self.down(x1, y1)
        for i in range(1, steps + 1):
            self.move(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps, buttons=1); time.sleep(0.015)
        self.cmd("Input.dispatchMouseEvent", type="mouseReleased", x=x2, y=y2, button="left", buttons=0, clickCount=1)
        time.sleep(wait)

    def drag_text(self, sel, chars=14, wait=0.4):
        box = self.js("""(()=>{const el=document.querySelector(%s);if(!el)return null;
          const r=document.createRange();r.selectNodeContents(el);
          const rects=[...r.getClientRects()].filter(b=>b.width>4);if(!rects.length)return null;
          const b=rects[0];return {x:b.x,y:b.y,h:b.height,w:b.width,len:r.toString().length};})()""" % json.dumps(sel))
        if not box:
            return False
        y = box["y"] + box["h"] / 2; x1 = box["x"] + 2
        per = box["w"] / max(1, box["len"])
        x2 = min(box["x"] + box["w"] - 2, x1 + per * chars)
        self.drag(x1, y, x2, y, steps=14, wait=wait); return True

    def key(self, key, code, keyCode, wait=0.3):
        self.cmd("Input.dispatchKeyEvent", type="keyDown", key=key, code=code, windowsVirtualKeyCode=keyCode, nativeVirtualKeyCode=keyCode)
        self.cmd("Input.dispatchKeyEvent", type="keyUp", key=key, code=code, windowsVirtualKeyCode=keyCode, nativeVirtualKeyCode=keyCode)
        time.sleep(wait)

    def type_text(self, txt, wait=0.15):
        self.cmd("Input.insertText", text=txt); time.sleep(wait)

    def shot(self, path):
        import base64
        r = self.cmd("Page.captureScreenshot", format="png", captureBeyondViewport=False)
        open(path, "wb").write(base64.b64decode(r["data"])); return path

    def set_size(self, w, h, mobile=False):
        self.w, self.h = w, h
        self.cmd("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=1, mobile=mobile)
        time.sleep(0.6)

    def close(self):
        try: self.ws.close()
        except Exception: pass
        try:
            self.proc.terminate(); self.proc.wait(timeout=6)
        except Exception: pass

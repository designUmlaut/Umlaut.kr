"""Capture every WÜRFEL screen at desktop and phone sizes via Chrome DevTools Protocol (stdlib only)."""
import base64, json, os, socket, subprocess, sys, time, urllib.request, struct, random

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PORT = 9333
SITE = "http://localhost:5501/app.html"
OUT = sys.argv[1]


class WS:
    def __init__(self, url):
        host, rest = url[len("ws://"):].split("/", 1)
        h, p = host.split(":")
        self.s = socket.create_connection((h, int(p)))
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.send((f"GET /{rest} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                     f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.s.recv(1)
        self.id = 0

    def _recv_exact(self, n):
        b = b""
        while len(b) < n:
            chunk = self.s.recv(n - len(b))
            if not chunk:
                raise EOFError
            b += chunk
        return b

    def send(self, obj):
        data = json.dumps(obj).encode()
        hdr = bytearray([0x81])
        n = len(data)
        if n < 126:
            hdr.append(0x80 | n)
        elif n < 65536:
            hdr.append(0x80 | 126); hdr += struct.pack(">H", n)
        else:
            hdr.append(0x80 | 127); hdr += struct.pack(">Q", n)
        mask = os.urandom(4)
        hdr += mask
        self.s.sendall(bytes(hdr) + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        msg = b""
        while True:
            b1, b2 = self._recv_exact(2)
            n = b2 & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._recv_exact(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._recv_exact(8))[0]
            msg += self._recv_exact(n)
            if b1 & 0x80:
                return json.loads(msg)

    def call(self, method, **params):
        self.id += 1
        my = self.id
        self.send({"id": my, "method": method, "params": params})
        while True:
            m = self.recv()
            if m.get("id") == my:
                if "error" in m:
                    raise RuntimeError(f"{method}: {m['error']}")
                return m.get("result", {})


def js(ws, expr):
    r = ws.call("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
    if r.get("exceptionDetails"):
        print("  JS error:", r["exceptionDetails"].get("exception", {}).get("description", r["exceptionDetails"]))
    return r.get("result", {}).get("value")


def key(ws, k):
    code = {"ArrowLeft": 37, "ArrowRight": 39, "ArrowUp": 38, "ArrowDown": 40}[k]
    for t in ("rawKeyDown", "keyUp"):
        ws.call("Input.dispatchKeyEvent", type=t, key=k, code=k, windowsVirtualKeyCode=code)


def click_sel(ws, sel):
    box = js(ws, f"(()=>{{const r=document.querySelector({json.dumps(sel)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
    x, y = box
    for t in ("mousePressed", "mouseReleased"):
        ws.call("Input.dispatchMouseEvent", type=t, x=x, y=y, button="left", clickCount=1)


DEVICES = {
    # name: (width, height, scale, mobile)
    "desktop": (1600, 1000, 1.8, False),
    "phone": (390, 844, 3, True),
}

# (file name, steps). Each screen starts from a fresh page load.
W = lambda s: ("wait", s)
SCREENS = [
    ("01_start", [W(4)]),
    ("02_W_writing", [W(3), ("click", '.face-button[data-face="1"]'), W(4), ("js", "document.body.classList.contains('is-writing')||openWriting()"), W(3)]),
    ("03_u_overlay", [W(3), ("click", '.face-button[data-face="2"]'), W(6)]),
    ("04_r_remember", [W(3), ("click", '.face-button[data-face="3"]'), W(6)]),
    ("05_f_find", [W(3), ("click", '.face-button[data-face="4"]'), W(6)]),
    ("06_e_experiment", [W(3), ("click", '.face-button[data-face="5"]'), W(7)]),
    ("07_l_lolling", [W(3), ("click", '.face-button[data-face="6"]'), W(7)]),
    ("08_shop_catalog", [W(3), ("click", "#shopButton"), W(3)]),
    ("09_shop_detail", [W(3), ("click", "#shopButton"), W(3), ("click", "#catalogLampe"), W(4)]),
]
DESKTOP_ONLY = [
    ("10_shop_panel", [W(3), ("click", "#shopButton"), W(3), ("click", "#catalogLampe"), W(4), ("key", "ArrowLeft"), W(7)]),
    ("11_shop_panel_wide", [W(3), ("click", "#shopButton"), W(3), ("click", "#catalogLampe"), W(4), ("key", "ArrowLeft"), W(7), ("key", "ArrowLeft"), W(7)]),
]
PHONE_ONLY = [
    ("10_shop_detail_scrolled", [W(3), ("click", "#shopButton"), W(3), ("click", "#catalogLampe"), W(3),
                                 ("js", "(()=>{const s=document.querySelector('.catalog-detail-info');s&&s.scrollIntoView({block:'start'});})()"), W(2)]),
]


def main():
    prof = os.path.join("/tmp", "wuerfel-capture-chrome-profile")
    proc = subprocess.Popen([CHROME, "--headless=new", f"--remote-debugging-port={PORT}", f"--user-data-dir={prof}",
                             "--no-first-run", "--hide-scrollbars", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                             "--force-color-profile=srgb", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json"))
                break
            except Exception:
                time.sleep(0.2)
        page = next(t for t in tabs if t["type"] == "page")
        ws = WS(page["webSocketDebuggerUrl"])
        ws.call("Page.enable"); ws.call("Runtime.enable")
        only = sys.argv[2:]  # optional filter
        for dev, (w, h, sc, mob) in DEVICES.items():
            os.makedirs(os.path.join(OUT, dev), exist_ok=True)
            ws.call("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=sc, mobile=mob)
            ws.call("Emulation.setTouchEmulationEnabled", enabled=mob, maxTouchPoints=5)
            if mob:
                ws.call("Emulation.setUserAgentOverride", userAgent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
            else:
                ws.call("Emulation.setUserAgentOverride", userAgent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36")
            for name, steps in SCREENS + (PHONE_ONLY if mob else DESKTOP_ONLY):
                if only and not any(o in name for o in only):
                    continue
                ws.call("Page.navigate", url=SITE + f"?cap={random.random()}")
                for kind, arg in steps:
                    if kind == "wait":
                        time.sleep(arg)
                    elif kind == "js":
                        js(ws, arg)
                    elif kind == "click":
                        click_sel(ws, arg)
                    elif kind == "key":
                        key(ws, arg)
                shot = ws.call("Page.captureScreenshot", format="png")
                path = os.path.join(OUT, dev, f"{name}.png")
                with open(path, "wb") as f:
                    f.write(base64.b64decode(shot["data"]))
                print("saved", path)
    finally:
        proc.terminate()


main()

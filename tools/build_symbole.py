"""App-Symbole und Vorschaubild für geteilte Links. Aufruf: python3 tools/build_symbole.py (braucht Playwright mit Chromium, sonst nichts)
Das Zeichen folgt den Regeln für Produktmarken in nordbriselabs/corporate-identity: runde Striche der Stärke 13 im Raster 120 x 120, Schaum und Gischt auf Tiefsee.
Es steht auch in index.html neben dem Namen. Das Vorschaubild zeigt eine echte Szene aus dem Spiel."""
import mimetypes, os, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / "assets"
ZEICHEN = '<g fill="none" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><path d="M46 70V22C74 30 90 48 94 70" stroke="#E8F4F3"/><path d="M30 96C38 84 48 84 56 94C64 104 74 104 82 92" stroke="#5FD3C9"/></g>'
symbol = lambda rund: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>Luv und Lee</title><rect width="512" height="512" rx="{rund}" fill="#0E2A47"/><g transform="translate(70 79) scale(3)">{ZEICHEN}</g></svg>'

# Szene: Kiter in Fahrt vor Fehmarn, im Seitenverhältnis des Bildteils. Der Zufall steht fest, damit das Bild bei jedem Lauf gleich aussieht
SZENE = """() => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; document.getElementById('hud').style.display = 'none';
  Object.assign(T.cfg, { sport: 'kite', spot: 'gold', wind: 25, light: 'abend', dir: null, start: 'wasser' }); T.play(); const r = T.R.render; T.R.render = () => {};
  for (let i = 0; i < 560; i++) { T.advance(1 / 60); if (i > 500 && i % 2) T.draw(1 / 30); } T.R.render = r; T.draw(0.02); T.draw(0.02); return document.getElementById('c').toDataURL('image/png'); }"""
SEITE = """<style>@font-face{font-family:SG;font-weight:300 700;src:url(http://game.test/assets/schrift/space-grotesk.woff2)}@font-face{font-family:JB;font-weight:400 800;src:url(http://game.test/assets/schrift/jetbrains-mono.woff2)}
body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;font-family:SG;color:#e8f4f3;background:#0e2a47}#b{position:absolute;right:0;top:0;height:630px;width:680px;object-fit:cover;object-position:50%}#f{position:absolute;left:0;top:0}
#t{position:absolute;left:76px;top:170px}#n{display:flex;align-items:center;font-size:92px;font-weight:600;letter-spacing:-.035em;white-space:pre;line-height:1}#n i{font:500 .885em JB;letter-spacing:-.04em;color:#5fd3c9}p{margin:34px 0 0;font-size:33px;line-height:1.3;font-weight:500;max-width:440px}small{position:absolute;left:78px;bottom:66px;font:500 21px JB;color:#9fb6c8}</style>
<img id="b" src="BILD"><svg id="f" width="640" height="630"><path fill="#0e2a47" d="KANTE"/></svg><svg viewBox="22 14 80 94" style="position:absolute;left:72px;top:62px;height:92px">ZEICHEN</svg><div id="t"><div id="n">luv <i>und</i> lee</div><p>Kiten, Wingfoilen, Windsurfen, SUP und Surfen auf echten Revieren</p></div><small>nordbriselabs ~ Kitefun e.V.</small>"""


def serve(r):
    f = ROOT / (r.request.url.split("#")[0].removeprefix("http://game.test/") or "index.html")
    r.fulfill(body=f.read_bytes(), content_type={".js": "text/javascript", ".woff2": "font/woff2", ".bin": "application/octet-stream"}.get(f.suffix, mimetypes.guess_type(f.name)[0] or "text/html"), headers={"Access-Control-Allow-Origin": "*"})


(OUT / "symbol.svg").write_text(symbol(118) + "\n", encoding="utf-8")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None, args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    for name, px, rund in (("symbol-180", 180, 0), ("symbol-192", 192, 118), ("symbol-512", 512, 118), ("symbol-voll-512", 512, 0)): # iOS rundet selbst, „voll“ schneidet Android in seine Form
        s = b.new_page(viewport={"width": px, "height": px}); s.set_content(f'<body style="margin:0">{symbol(rund)}</body>'); s.screenshot(path=OUT / f"{name}.png", omit_background=True); s.close()
    s = b.new_page(viewport={"width": 680, "height": 630}, device_scale_factor=1.5); s.route("**/*", serve); s.goto("http://game.test/#test"); s.wait_for_function("window.T", timeout=120_000); bild = s.evaluate(SZENE)
    kante = "M0 0H560" + "".join(f"C{560 + a} {y + 25} {560 + a} {y + 50} 560 {y + 75}" for y, a in zip(range(0, 630, 75), [22, -22] * 5)) + "V700H0Z"
    s.unroute("**/*"); s.close(); s = b.new_page(viewport={"width": 1200, "height": 630}); s.route("http://game.test/**", serve); s.set_content(SEITE.replace("BILD", bild).replace("KANTE", kante).replace("ZEICHEN", ZEICHEN)); s.evaluate("document.fonts.ready"); s.wait_for_timeout(300); s.screenshot(path=OUT / "teilen.jpg", type="jpeg", quality=84); b.close()
for f in sorted(OUT.glob("symbol*")) + [OUT / "teilen.jpg"]: print(f.name, f.stat().st_size, "Bytes")

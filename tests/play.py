"""Spielt alle Sportarten im Headless-Chromium durch und misst Tempo und Kite-Sprünge.

Einrichten:  npm install && pip install playwright && playwright install chromium
Starten:     python3 tests/play.py [Ordner für Screenshots]
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
THREE = ROOT / "node_modules/three/build"
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None

# Fährt einen Sport mit einfachem Autopiloten, meldet Höchsttempo und Einblendungen.
RIDE = """([sport, spot, wind, sec]) => {
  Object.assign(T.cfg, { sport, spot, wind, light: 'tag' }); T.play();
  let vmax = 0, last = '', bad = false; const log = [], cl = x => Math.max(-1, Math.min(1, x));
  for (let i = 0; i < sec * 60; i++) {
    const p = T.P; T.inp.ax = 0;
    if (sport === 'surf' && spot === 'meer') { T.inp.btn = !p.on; T.inp.ax = cl(-((p.on ? 1.05 + 0.25 * Math.sin(i / 50) : 0.1) - p.yaw) * 2.5); }
    else if (sport === 'surf') T.inp.ax = cl(-(Math.sin(i / 60) * 0.6 - p.yaw) * 2.5);
    else T.inp.btn = sport === 'sup';
    T.advance(1 / 60); vmax = Math.max(vmax, T.P.u * 3.6); bad ||= !Number.isFinite(T.P.x + T.P.y + T.P.z);
    if (T.msg() !== last) log.push(last = T.msg());
  }
  T.inp.btn = false; T.inp.ax = 0; for (let i = 0; i < 12; i++) T.draw(0.1);
  return { vmax: Math.round(vmax), bad, log, img: document.getElementById('c').toDataURL('image/jpeg', 0.9) };
}"""

# Hält die Sprungtaste eine Zeit lang und misst den Sprung.
JUMP = """([wind, hold]) => {
  Object.assign(T.cfg, { sport: 'kite', spot: 'see', wind }); T.play(); const run = n => { for (let i = 0; i < n; i++) T.advance(1 / 60); };
  run(700); T.keys.Space = 1; run(Math.round(hold * 60)); T.keys.Space = 0; run(1);
  let h = 0, t = 0; while (T.P.air && t < 20) { run(1); h = Math.max(h, T.P.maxh); t += 1 / 60; }
  return { h: +h.toFixed(1), t: +t.toFixed(1), msg: T.msg() };
}"""


def serve(route):
    url = route.request.url.split("#")[0]
    if "/three@" in url:
        f = THREE / url.rsplit("/", 1)[-1]
    elif url.startswith("http://game.test/"):
        f = ROOT / (url.removeprefix("http://game.test/") or "index.html")
    else:
        return route.abort()
    route.fulfill(body=f.read_bytes(), content_type="text/javascript" if f.suffix == ".js" else "text/html")


def main():
    import base64

    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        page = b.new_page(viewport={"width": 390, "height": 780}, has_touch=True, is_mobile=True)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", serve)
        page.goto("http://game.test/#test")
        page.wait_for_function("window.T", timeout=120_000)
        for sport in ("surf", "wind", "kite", "wing", "sup"):
            for spot in ("meer", "see"):
                r = page.evaluate(RIDE, [sport, spot, 18, 20])
                print(f"{sport:5} {spot:5} max. {r['vmax']:3} km/h  {' | '.join(r['log'])}")
                if r["bad"] or r["vmax"] < 3:
                    errors.append(f"{sport}/{spot}: ungültige Position oder kein Vortrieb")
                if OUT:
                    OUT.mkdir(parents=True, exist_ok=True)
                    (OUT / f"{sport}-{spot}.jpg").write_bytes(base64.b64decode(r["img"].split(",")[1]))
        for wind in (12, 18, 25, 33):
            for hold in (0.3, 0.8, 1.1):
                r = page.evaluate(JUMP, [wind, hold])
                print(f"Kite {wind} kn, {hold} s gehalten: {r['h']} m, {r['t']} s  {r['msg']}")
        b.close()
    print("Fehler:", *errors, sep="\n  ") if errors else print("Alles in Ordnung")
    return bool(errors)


if __name__ == "__main__":
    sys.exit(main())

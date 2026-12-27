"""Malt die kleinen Kartenbilder für die Revierauswahl nach assets/spots/karten.png (läuft im Browser wie die Tests)."""
import base64, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.argv = sys.argv[:1]
sys.path.insert(0, str(ROOT / "tests"))
import play  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

KARTEN = """() => { const N = 96, K = ['lauterbourg', 'plobsheim', 'epplesee', 'brouwersdam', 'maasvlakte', 'slufter', 'reschensee', 'ellenbogen', 'gold', 'kapstadt'], cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = N * K.length; cv.height = N;
  K.forEach((k, i) => { Object.assign(T.cfg, { sport: 'kite', spot: k, dir: null }); T.setup(); const M = T.chart(k), s = Math.min(M.side, 1900), [sx, sz] = M.zu(...T.SPOTS[k].start), at = (p, a, b) => Math.max(a, Math.min(p - s / 2, b - s)), x = at(sx, M.x0, M.x1), z = at(sz, M.z0, M.z1);
    c.save(); c.beginPath(); c.rect(i * N, 0, N, N); c.clip(); c.fillStyle = '#0c2a35'; c.fillRect(i * N, 0, N, N); c.drawImage(M.cv, i * N + (M.x0 - x) / s * N, (M.z0 - z) / s * N, (M.x1 - M.x0) / s * N, (M.z1 - M.z0) / s * N); c.restore(); });
  return cv.toDataURL('image/png').split(',')[1]; }"""

with sync_playwright() as p:
    b = play.browser(p); page = b.new_page(viewport={"width": 64, "height": 36})
    page.route("**/*", play.serve); page.goto("http://game.test/#test"); page.wait_for_function("window.T", timeout=120_000)
    d = base64.b64decode(page.evaluate(KARTEN)); (ROOT / "assets/spots/karten.png").write_bytes(d); print(len(d), "Bytes"); b.close()

"""Logos und Schriftzüge fürs Intro als Vektoren. Aufruf: python3 tools/build_intro.py [logo.jpg] (braucht Pillow, NumPy, SciPy, potracer, contourpy, fonttools und uharfbuzz)
Ohne Logodatei bleibt das Kitefun-Logo aus js/intro-bilder.js, wie es ist, und nur die Schriftzüge entstehen neu.
Das Kitefun-Logo wird nachgezeichnet, Schwarz und Rot je für sich. E-Mail, Webadresse, Buggy und Landboard bleiben weg.
Die Schriften (alle OFL) kommen einmal von Google Fonts und landen nur als Umrisse in js/intro-bilder.js."""
import io, json, pathlib, re, sys, urllib.request
import numpy as np
import potrace
import uharfbuzz as hb
from contourpy import contour_generator
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageFilter
from scipy.ndimage import binary_dilation, label

OUT = pathlib.Path(__file__).parent.parent / "js/intro-bilder.js"
K = 4  # so viel feiner als die Vorlage wird nachgezeichnet
zahl = lambda v: re.sub(r"^(-?)0\.", r"\1.", f"{v:.1f}".rstrip("0").rstrip(".")).replace("-0", "0") if abs(v) >= 0.05 else "0"
zeile = lambda s: re.sub(r" (?=-)", "", s)

# ---------- Kitefun ----------
if len(sys.argv) > 1: logo = Image.open(sys.argv[1]).convert("RGB"); a = np.asarray(logo).astype(float); r, g, b = a[..., 0], a[..., 1], a[..., 2]; rot = r - (g + b) / 2; FARBE = "#%02x%02x%02x" % tuple(int(v) for v in np.median(a[rot > 130], 0))


def feld_von(kasten, art):
    """Deckung 0 bis 1 der Teile, die ganz im Kasten (x0, y0, x1, y1) liegen, alles andere ist leer"""
    f = np.clip(rot / 146 if art == "rot" else np.where(rot > 60, 0, (255 - r) / 232), 0, 1); grob, _ = label(f > 0.5, np.ones((3, 3))); drin = lambda q: q[0].min() >= kasten[1] - 2 and q[0].max() <= kasten[3] + 2 and q[1].min() >= kasten[0] - 2 and q[1].max() <= kasten[2] + 2
    teile = [n for n in np.unique(grob[kasten[1]:kasten[3], kasten[0]:kasten[2]]) if n and drin(np.nonzero(grob == n))]; return np.where(binary_dilation(np.isin(grob, teile), iterations=2), f, 0)


kiste = lambda p: np.concatenate([np.min(p, 0), np.max(p, 0)])


def boegen(f, kasten, weich):
    """Glatte Umrisse aus potrace: Liste aus Kasten und Pfad, in Bildpunkten der Vorlage"""
    x0, y0 = kasten[0] - 4, kasten[1] - 4; m = Image.fromarray(np.pad((f * 255).astype(np.uint8), 8)).crop((x0 + 8, y0 + 8, kasten[2] + 12, kasten[3] + 12)); m = m.resize((m.width * K, m.height * K), Image.BICUBIC).filter(ImageFilter.GaussianBlur(weich)); xy = lambda q: (q.x / K + x0, q.y / K + y0); p = lambda q: "%s %s" % tuple(map(zahl, xy(q)))
    return [(kiste([xy(s.end_point) for s in c.segments]), "M" + p(c.start_point) + "".join(f"L{p(s.c)}L{p(s.end_point)}" if s.is_corner else f"C{p(s.c1)} {p(s.c2)} {p(s.end_point)}" for s in c.segments) + "Z") for c in potrace.Bitmap(np.asarray(m) < 128).trace(turdsize=20, alphamax=1.0, opttolerance=1.2)]


def spur(kasten, weich):
    return zeile("".join(d for _, d in boegen(feld_von(kasten, "schwarz"), kasten, weich)))


def vieleck(q):
    """Umriss nur aus geraden Kanten: Ausgleichsgeraden, die sich in scharfen Ecken schneiden. None, wenn Bögen darin stecken"""
    q = np.roll(q, -int(np.argmax(np.hypot(*(q - q.mean(0)).T))), 0); n = len(q); g = np.vstack([q, q[:1]])
    def abstand(p, a, b): u = b - a; return np.abs(u[0] * (p[:, 1] - a[1]) - u[1] * (p[:, 0] - a[0])) / (np.hypot(*u) or 1e-9)
    def teile(i, j): # Douglas-Peucker
        if j <= i + 1: return []
        e = abstand(g[i + 1:j], g[i], g[j]); k = i + 1 + int(e.argmax()); return [] if e.max() < 1.5 else teile(i, k) + [k] + teile(k, j)
    m = int(np.argmax(np.hypot(*(q - q[0]).T))); idx = [0, *teile(0, m), m, *teile(m, n), n]; kanten = []
    for a, e in zip(idx, idx[1:]):
        s = g[a:e + 1]; w = np.hypot(*(s - s[0]).T)
        if w[-1] < 5: continue
        s = s[(w > 2) & (w < w[-1] - 2)]; c = s.mean(0); v = np.linalg.svd(s - c)[2][0]; kanten.append((c, v))
    if len(kanten) < 3: return None
    eck = []
    for i, (c, v) in enumerate(kanten):
        c2, v2 = kanten[(i + 1) % len(kanten)]; k = v[0] * v2[1] - v[1] * v2[0]
        if abs(k) < 0.42: return None
        eck.append(c + ((c2 - c)[0] * v2[1] - (c2 - c)[1] * v2[0]) / k * v)
    eck = np.array(eck); fern = max(min(abstand(p[None], a, b)[0] + max(0, np.hypot(*(p - (a + b) / 2)) - np.hypot(*(b - a)) / 2 - 1) for a, b in zip(eck, np.roll(eck, -1, 0))) for p in q); return eck if fern < 1.2 else None


def buchstabe(kasten, art):
    """Schrift: eckige Umrisse als Vieleck, runde (U, R, O) aus potrace"""
    f = feld_von(kasten, art); rund = boegen(f, kasten, 0.8); d = []
    for q in contour_generator(z=np.pad(f, 1)).lines(0.5):
        q = q[:-1] - 0.5; e = vieleck(q) if min(np.ptp(q, 0)) > 5 else ()
        if e is None: d.append(min(rund, key=lambda r: np.abs(r[0] - kiste(q)).sum())[1])
        elif len(e): d.append("M" + "L".join(f"{zahl(x)} {zahl(y)}" for x, y in e) + "Z")
    return zeile("".join(d))


def strich(kasten):
    """Gerader Strich (Leine) als [x1, y1, x2, y2, Breite], aus Schwerpunkt und Hauptachse des größten Teils im Kasten"""
    n, _ = label((rot < 60) & (r < 139), np.ones((3, 3))); f = n[kasten[1]:kasten[3], kasten[0]:kasten[2]]; k = np.bincount(f[f > 0]).argmax(); y, x = np.nonzero(n == k); q = np.stack([x + 0.5, y + 0.5]); m = q.mean(1); e, v = np.linalg.eigh(np.cov(q)); h, b = np.sqrt(12 * e[::-1]); u = v[:, 1] * (1 if v[0, 1] > 0 else -1) * (h - b) / 2
    return [round(float(t), 1) for t in (*(m - u), *(m + u), b)]


rote = [(4, 52, 135, 212), (154, 52, 192, 211), (208, 52, 324, 211), (340, 52, 454, 211), (475, 52, 589, 211), (606, 52, 733, 214), (762, 52, 884, 212)]
KITEFUN = json.loads(re.search(r"KITEFUN = (\{.*\});", OUT.read_text(encoding="utf-8"))[1]) if len(sys.argv) < 2 else {"rot": FARBE, "buchstaben": [[k[0], k[2], buchstabe(k, "rot")] for k in rote], "international": buchstabe((5, 248, 883, 339), "schwarz"), "strich": strich((5, 345, 884, 358)), "kite": spur((923, 0, 1280, 375), 1.1), "leinen": [strich((904, 105, 964, 126)), strich((897, 140, 993, 175))],
    "kiter": spur((0, 452, 206, 683), 1.4), "hand": [strich(k) for k in [(149, 378, 300, 484), (149, 462, 223, 499), (296, 376, 404, 432), (154, 480, 462, 521), (744, 377, 957, 420)]]}


# ---------- Schriften ----------
def schrift(name, wght):
    kopf = {"User-Agent": "python"}; css = urllib.request.urlopen(urllib.request.Request(f"https://fonts.googleapis.com/css2?family={name.replace(' ', '+')}:wght@{wght}", headers=kopf)).read().decode()
    return urllib.request.urlopen(re.search(r"https://[^)]+", css)[0]).read()


def satz(daten, text, gr, x=0.0, eng=0.0):
    """Buchstaben mit Kerning, Grundlinie bei 0. gr: Schriftgröße, eng: Laufweite in em. Liefert [[links, rechts, Pfad], ...] und das Ende"""
    f = TTFont(io.BytesIO(daten)); font = hb.Font(hb.Face(daten)); buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(font, buf, {"liga": False, "calt": False}); k = gr / f["head"].unitsPerEm; gl = f.getGlyphSet(); o = []
    for i, q in zip(buf.glyph_infos, buf.glyph_positions):
        pen = SVGPathPen(gl, zahl); gl[f.getGlyphName(i.codepoint)].draw(TransformPen(pen, (k, 0, 0, -k, x + q.x_offset * k, 0))); w = q.x_advance * k + eng * gr; o.append([round(x, 1), round(x + w, 1), pen.getCommands()]); x += w
    return o, x


grotesk, mono = schrift("Space Grotesk", 600), schrift("JetBrains Mono", 500)
eins, x = satz(grotesk, "nordbrise", 100, 0, -0.035); zwei, ende = satz(mono, "labs", 88.5, x, -0.04)
wort = lambda t: (lambda o: [round(o[1], 1), "".join(q[2] for q in o[0])])(satz(grotesk, t, 100, 0, -0.02))
# Schriftzug des Spiels nach der CI: klein geschrieben, das "und" in der Festbreitenschrift und der Akzentfarbe. Laufweiten wie .marke in index.html, dort landet er im Menü
TITEL, x = {"woerter": []}, 0
for teil, art, gr, eng in (("luv", grotesk, 100, -0.035), (" ", grotesk, 100, -0.035), ("und", mono, 88.5, -0.04), (" ", grotesk, 100, -0.035), ("lee", grotesk, 100, -0.035)):
    o, e = satz(art, teil, gr, x, eng)
    if teil != " ": TITEL["woerter"].append([round(x, 1), round(e, 1), "".join(q[2] for q in o), int(art is mono)])
    x = e
TITEL["breit"] = round(x, 1)
OUT.write_text("// Erzeugt von tools/build_intro.py: Umrisse der Logos und Schriftzüge fürs Intro\n"
    f"export const NORD = {json.dumps({'breit': round(ende, 1), 'nordbrise': eins, 'labs': zwei}, ensure_ascii=False)};\n"
    f"export const KITEFUN = {json.dumps(KITEFUN)};\nexport const TITEL = {json.dumps(TITEL)};\n"
    f"export const TEXT = {json.dumps({'und': wort('und'), 'verein': wort('Kitefun e.V.'), 'zeigen': wort('präsentieren')}, ensure_ascii=False)};\n", encoding="utf-8")
print(OUT, OUT.stat().st_size, "Bytes")

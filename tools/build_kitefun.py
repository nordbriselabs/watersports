"""Fahne und Schild von Kitefun aus dem Vereinslogo. Aufruf: python3 tools/build_kitefun.py logo.jpg (braucht Pillow, NumPy und SciPy)
Die Fahne ordnet die Teile des Logos so an wie die echte am Clubhaus: Kiter unten, Schrift nach oben laufend, Kite oben."""
import pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import label

OUT = pathlib.Path(__file__).parent.parent / "assets"
GRUND, WEISS, ROT = (62, 66, 73), (240, 241, 240), (214, 62, 46)
logo = Image.open(sys.argv[1]).convert("RGB")
K = 3  # erst groß rechnen, dann glatt verkleinern


def teil(box, dunkel, innen=None):
    """Ausschnitt mit neuer Farbe für alles Schwarze. innen: Farbe für weiße Linien innerhalb der Form. Rot bleibt."""
    a = np.asarray(logo.crop(box).resize(((box[2] - box[0]) * K, (box[3] - box[1]) * K), Image.LANCZOS)).astype(float); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    rot = np.clip((r - (g + b) / 2 - 25) / 90, 0, 1); schwarz = np.clip((185 - r) / 120, 0, 1); alpha = np.maximum(rot, schwarz); rgb = np.empty(a.shape); rgb[:] = dunkel; rgb[rot > schwarz] = ROT
    if innen:
        n, _ = label(alpha < 0.5); rand = set(np.unique(np.concatenate([n[0], n[-1], n[:, 0], n[:, -1]]))) - {0}; drin = (n > 0) & ~np.isin(n, list(rand))
        rgb = rgb * alpha[..., None] + np.array(innen) * (1 - alpha[..., None]); rgb = np.where((alpha > 0.02)[..., None] | drin[..., None], rgb, 0); alpha = np.where(drin, 1, alpha)
    return Image.fromarray(np.dstack([rgb, alpha * 255]).clip(0, 255).astype(np.uint8), "RGBA")


W, H = 1700, 400
f = Image.new("RGB", (W * K, H * K), GRUND)


def setze(t, x, y, h):
    t = t.resize((round(t.width * h * K / t.height), h * K), Image.LANCZOS); f.paste(t, (round(x * K), round(y * K)), t)


setze(teil((0, 448, 208, 683), WEISS), 70, 62, 290)
setze(teil((0, 45, 888, 362), WEISS), 370, 34, 300)
setze(teil((895, 0, 1280, 378), ROT, WEISS), 1252, 26, 345)
d = ImageDraw.Draw(f); d.text((790 * K, 366 * K), "www.kitefun.de", font=ImageFont.truetype("LiberationSans-Bold.ttf", 34 * K), fill=WEISS, anchor="mm")
f.resize((W, H), Image.LANCZOS).transpose(Image.ROTATE_90).quantize(64, dither=Image.Dither.NONE).save(OUT / "kitefun-fahne.png", optimize=True)
s = Image.new("RGB", (1024, 560), (250, 250, 249)); l = logo.resize((984, round(984 * logo.height / logo.width)), Image.LANCZOS); s.paste(l, (20, 18)); s.save(OUT / "kitefun-schild.jpg", quality=86)

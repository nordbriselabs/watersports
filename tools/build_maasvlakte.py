#!/usr/bin/env python3
"""Baut die Reviere maasvlakte (Sandspitze mit Brandung, dahinter Flachwasser) und slufter (Bucht mit Flachwasser) nach assets/spots/*.

Aufruf: python3 tools/build_maasvlakte.py <Ordner mit z<Stufe>_<x>_<y>.jpg> [Revier ...] [--schau]     (braucht numpy, scipy, pillow)

Die Luftbilder sind Bildschirmfotos des PDOK-Viewers (https://app.pdok.nl/viewer, Hintergrund „Luchtfoto“, Beeldmateriaal.nl, CC BY 4.0), 1600 x 992
Punkte, verkleinert auf 1394 x 864. Der Dateiname nennt Zoomstufe und Bildmitte in niederländischen Koordinaten (RD, EPSG:28992).
Ufer, Sandbänke, Straßen, Hallen und Windräder sind daraus abgelesen. Höhen gibt es hier nicht als Daten: Belegt ist nur die Krone des Ringdeichs
der Slufter (NAP +24 m), Strand, Dünen und Wassertiefen sind geschätzt. Heller Grund liegt flach, wie in tools/build_spots.py, dort steht auch das Dateiformat.
Wer Zugang zu den Diensten von PDOK hat, kann beide später wie den Brouwersdam aus Luftbild und Laserhöhen bauen.
"""
import math, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_closing, binary_dilation, binary_opening, distance_transform_edt as edt, gaussian_filter as gf, label, map_coordinates

NF, N, M, AN, AF, FEIN, FERN, EIN = 256, 512, 200, 400, 200, 512, 16000, 0.02
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "spots"
W = D = 4400
# mitte: Nullpunkt in RD. dreh: Drehung der Karte in Grad, fein: Mitte des feinen Ausschnitts
SPOTS = {"maasvlakte": dict(mitte=(58562, 437215), dreh=-104, fein=(-20, 110)), "slufter": dict(mitte=(60500, 437300), dreh=0, fein=(-180, -233))}
CX, CY, PX = 697, 461.8, 1600 / 1394
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def grid(w, d, n, cx=0, cz=0):
    x = (np.arange(n) + 0.5) / n * w - w / 2 + cx; z = (np.arange(n) + 0.5) / n * d - d / 2 + cz
    return np.meshgrid(x, z)


def zufall(i, s): x = np.sin(np.asarray(i, float) * 12.9898 + s * 78.233) * 43758.5453; return x - np.floor(x)


def rausch(X, Z, l):
    """Weiches Rauschen 0 bis 1 mit Wellenlänge l"""
    def eins(x, z):
        i, j = np.floor(x), np.floor(z); u, v = x - i, z - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); h = lambda a, b: zufall(a * 57.31 + b * 113.97, 1.7)
        return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
    return 0.65 * eins(X / l, Z / l) + 0.35 * eins(X / l * 2.3 + 9.1, Z / l * 2.3 + 4.7)


def linie(p, X, Y):
    d = np.full(X.shape, 1e9)
    for (a, b), (c, e) in zip(p, p[1:]): u, w = c - a, e - b; t = np.clip(((X - a) * u + (Y - b) * w) / (u * u + w * w), 0, 1); d = np.minimum(d, np.hypot(X - a - t * u, Y - b - t * w))
    return d


def rd(bild, p):
    """Punkte eines Bildschirmfotos (Name ohne .jpg) nach RD"""
    z, x, y = bild[1:].split("_"); m = 3440.64 / 2 ** int(z) * PX; return [(float(x) + (u - CX) * m, float(y) - (v - CY) * m) for u, v in p]


class Fotos:
    def __init__(self, ordner):
        self.F = []
        for p in sorted(ordner.glob("z*_*_*.jpg"), key=lambda p: int(p.stem[1:].split("_")[0])):
            z, x, y = p.stem[1:].split("_"); a = np.asarray(Image.open(p).convert("RGB"), np.float32); g = np.ones(a.shape[:2], bool)
            g[:62] = g[:136, :482] = g[56:262, 1338:] = g[822:, :144] = g[832:, 484:726] = g[822:, 1338:] = g[-3:] = g[:, :3] = g[:, -3:] = False; leer = binary_dilation(binary_opening(a.min(-1) > 250, iterations=4), iterations=7); g &= ~leer  # weiß: hier endet das Luftbild
            self.F.append((3440.64 / 2 ** int(z) * PX, float(x), float(y), a, edt(g)))

    def farbe(self, X, Y, ab=0):
        """RGB an den Stellen X, Y (RD). Feinere Bilder liegen über groben, am Rand gemischt. nan: kein Bild"""
        out = np.full(X.shape + (3,), np.nan, np.float32); px = abs(X[0, 1] - X[0, 0]) + abs(Y[0, 1] - Y[0, 0])
        for m, x, y, a, g in self.F:
            if m < ab: continue
            q = [CY - (Y - y) / m, CX + (X - x) / m]; t = map_coordinates(g, q, order=1, mode="constant") ; i = t > 1
            if not i.any(): continue
            s = max(0, px / m * 0.4); b = np.stack([map_coordinates(gf(a[..., k], s) if s > 0.5 else a[..., k], [v[i] for v in q], order=1) for k in range(3)], -1); w = ss(1, 24, t[i])[:, None]; alt = out[i]; out[i] = np.where(np.isfinite(alt), alt * (1 - w) + b * w, b)
        return out


# ---------- Aus den Fotos abgelesen ----------
# Meer: Die Linie läuft über den trockenen Strand, seewärts davon ist alles Wasser, was nicht hell ist
STRANDLINIE = rd("z8_59400_441500", [(700, 222), (640, 244), (590, 300), (563, 370), (560, 440)]) + rd("z10_57400_440200", [(640, 75), (700, 220), (765, 385), (815, 510)]) + rd("z11_58300_439050", [(500, 190), (568, 340), (625, 520), (690, 720)]) \
    + rd("z11_58300_437800", [(700, 100), (735, 260), (775, 380), (830, 520), (1010, 545), (1110, 590), (1200, 655), (1330, 700)]) + rd("z11_60700_437800", [(60, 690), (190, 690), (290, 645), (440, 592), (600, 541), (740, 490), (850, 455), (980, 441), (1160, 455), (1290, 420), (1345, 385)]) \
    + rd("z10_62000_438500", [(770, 548), (830, 566), (900, 605), (960, 660), (1000, 715), (1020, 770), (1035, 815)]) + rd("z10_62000_436000", [(1015, 175), (985, 235), (955, 262), (950, 370), (840, 505), (740, 640), (640, 790)]) + rd("z8_59400_432500", [(905, 262), (846, 345), (850, 380), (940, 522), (1003, 640), (1003, 670)])
SUED = rd("z8_59400_432500", [(890, 780), (800, 650), (790, 615), (640, 670), (500, 655), (380, 730), (150, 830), (0, 900)])
MEER = STRANDLINIE + SUED + [(30000, 426000), (30000, 460000), (66000, 460000)] + rd("z8_59400_441500", [(1340, 60), (1140, 245), (1075, 262), (1100, 300), (1240, 345), (1270, 350), (1075, 385), (1050, 330), (1000, 300), (880, 232), (820, 238)])
SEE = [rd("z10_62000_438500", [(130, 255), (195, 262), (270, 300), (330, 325), (352, 360), (345, 415), (275, 440), (285, 500), (325, 545), (355, 575), (340, 610), (230, 655), (100, 700), (30, 705), (-60, 690), (-105, 640), (-125, 560), (-100, 480), (-20, 370), (40, 290)]),  # Slufter
       rd("z8_59400_441500", [(918, 660), (960, 640), (1030, 625), (1090, 622), (1140, 640), (1140, 664), (1090, 668), (1050, 662), (1028, 690), (1022, 712), (990, 722), (950, 705), (925, 680)]), rd("z8_59400_441500", [(1175, 625), (1250, 650), (1330, 625), (1394, 640), (1394, 690), (1340, 655), (1260, 690), (1180, 690)])]
GRUEN = rd("z11_60700_437800", [(0, 640), (190, 645), (420, 565), (600, 500), (770, 440), (960, 370), (1160, 300), (1345, 225), (1345, 385), (1230, 425), (1130, 435), (900, 435), (780, 455), (650, 520), (520, 565), (330, 630), (170, 690), (0, 655)])  # Sanddorn zwischen Straße und Strand
DEICH = rd("z11_58300_437800", [(1130, 130), (1075, 220), (1052, 320), (1062, 400), (1110, 480), (1190, 555), (1290, 605), (1394, 618)]) + rd("z11_60700_437800", [(80, 602), (170, 592), (330, 530), (480, 482), (610, 428), (690, 370), (715, 330), (712, 200)]) + rd("z11_60700_439050", [(712, 760), (705, 620), (680, 520), (600, 455), (470, 400), (330, 355), (240, 330), (180, 345), (130, 410), (20, 580)]) + rd("z11_58300_439050", [(1250, 605), (1160, 760), (1100, 830)])
DEICH += DEICH[:1]
DUENE = rd("z10_57400_440200", [(690, 60), (735, 200), (790, 340)]) + rd("z11_58300_439050", [(560, 200), (600, 340), (640, 500), (690, 660), (720, 760)]) + rd("z11_58300_437800", [(735, 160), (775, 270), (830, 350), (920, 410), (1010, 440), (1070, 520), (1150, 610), (1290, 680), (1394, 705)])  # Dünenzug hinter dem Strand
HALDE = rd("z11_60700_437800", [(780, 165), (1025, 150), (1075, 285), (780, 398)])
BOULEVARD = rd("z11_58300_439050", [(610, 255), (625, 330), (700, 520), (745, 640), (800, 790)]) + rd("z11_58300_437800", [(790, 190), (835, 300), (860, 335), (910, 335), (965, 322), (1010, 350), (1040, 430), (1080, 510), (1150, 585), (1230, 628), (1330, 640)])
NOORDZEE = rd("z11_60700_437800", [(80, 634), (190, 628), (400, 556), (600, 482), (770, 422), (1000, 335), (1200, 255), (1345, 195)])
N15 = rd("z10_57400_440200", [(690, 60), (740, 250), (800, 430), (850, 560), (920, 615), (1030, 633), (1250, 632), (1390, 650)]) + rd("z10_62000_438500", [(180, 205), (300, 250), (430, 300), (600, 375), (700, 440), (770, 465), (900, 440), (1080, 370), (1200, 320), (1394, 285)])
WITTE = rd("z11_58300_439050", [(985, 850), (1080, 720), (1200, 560), (1340, 350), (1380, 260)])
HALLEN = [("z11_58300_439050", 13, q) for q in ([(627, 290), (680, 268), (732, 412), (680, 432)], [(683, 440), (742, 427), (786, 552), (732, 570)], [(770, 308), (832, 292), (910, 508), (850, 528)], [(1135, 272), (1192, 312), (1015, 580), (955, 550)], [(1250, 277), (1328, 322), (1275, 400), (1198, 345)], [(1198, 352), (1275, 400), (1205, 505), (1130, 455)],
          [(1108, 475), (1190, 530), (1110, 628), (1035, 580)], [(1018, 598), (1097, 655), (1063, 704), (992, 652)], [(873, 580), (900, 572), (920, 620), (890, 630)], [(835, 710), (850, 705), (875, 770), (858, 777)])] \
    + [("z11_60700_439050", 13, q) for q in ([(772, 40), (835, 40), (945, 315), (870, 340)], [(892, 50), (952, 40), (1030, 240), (965, 265)], [(978, 305), (1085, 270), (1115, 370), (1015, 405)], [(655, 100), (700, 80), (722, 130), (672, 155)], [(583, 70), (640, 45), (660, 85), (605, 112)])] \
    + [("z11_58300_440300", 11, q) for q in ([(885, 632), (930, 612), (1090, 745), (1055, 780)], [(840, 740), (905, 680), (975, 730), (925, 795)], [(720, 340), (755, 365), (870, 200), (835, 180)])] + [("z11_58300_439050", 6, [(610, 345), (620, 338), (626, 352), (614, 358)]), ("z11_58300_439050", 14, [(575, 225), (590, 222), (596, 245), (580, 250)]), ("z13_58401_438361", 4, [(580, 130), (612, 120), (620, 145), (588, 155)]), ("z13_58401_438361", 4, [(612, 92), (632, 86), (645, 130), (625, 137)])]
RAEDER = dict(strand=rd("z11_58300_440300", [(197, 127), (275, 360), (357, 565), (440, 793)]) + rd("z10_57400_440200", [(640, 155)])[:0], slufter=[(59434, 438966), (59183, 438629), (58975, 438279), (58961, 437919), (59250, 437562), (59661, 437494), (60081, 437625), (60498, 437774), (60758, 438135), (60758, 438575), (60721, 438947), (60243, 439188), (59665, 439307), (61111, 437942)])


class Bau:
    def __init__(self, key, F):
        self.key, self.S, self.F = key, SPOTS[key], F; a = math.radians(self.S["dreh"]); self.c, self.s = math.cos(a), math.sin(a); self.ox, self.oy = self.S["mitte"]

    def zu(self, X, Z): return self.ox + X * self.c - Z * self.s, self.oy - (X * self.s + Z * self.c)  # Spiel -> RD
    def ab(self, x, y): e, so = x - self.ox, self.oy - y; return e * self.c + so * self.s, -e * self.s + so * self.c  # RD -> Spiel

    def in_(self, poly, w, d, n, cx=0, cz=0):
        im = Image.new("L", (n, n)); ImageDraw.Draw(im).polygon([(((x - cx) / w + 0.5) * n, ((z - cz) / d + 0.5) * n) for x, z in (self.ab(*p) for p in poly)], fill=1); return np.asarray(im) > 0

    def wasser(self, w, d, n, cx=0, cz=0):
        """Wassermaske: Meer (ohne trockenen Sand) und Seen, getrennt"""
        r = w / n; X, Y = self.zu(*grid(w, d, n, cx, cz)); b = self.F.farbe(X, Y); sg = max(0.5, 1.6 / r); nan = ~np.isfinite(b[..., 0]); hell = gf(np.where(nan, 60, b.mean(-1)), sg); meer = self.in_(MEER, w, d, n, cx, cz)
        sand = (hell > (172 if w < FERN else 165)) & (binary_dilation(nan, iterations=max(1, round(30 / r))) == 0); m = meer & (~sand | nan); l, k = label(m); s = np.bincount(l.ravel()) * r * r; m = (s[l] > 6000) & m; l, k = label(~m); s = np.bincount(l.ravel()) * r * r; m |= (s[l] < 700) & (l > 0)
        see = np.zeros_like(m)
        for p in SEE: see |= self.in_(p, w, d, n, cx, cz)
        v = np.nan_to_num(b, nan=0); blau = (gf(v[..., 2] - v[..., 0], sg * 2) > 12) & (gf(v.mean(-1), sg * 2) < 78) & ((Y > 439250) | (X > 62000) & (Y > 438650) & (X < 63400)) & ~meer; k = max(1, round(9 / r)); blau = binary_opening(blau, iterations=k); blau = binary_closing(np.pad(blau, 3 * k, mode="edge"), iterations=3 * k)[3 * k:-3 * k, 3 * k:-3 * k]; l, _ = label(blau); z = np.bincount(l.ravel()) * r * r; see |= (z[l] > 40000) & blau  # Hafenbecken: blaugrün und dunkel
        return m, see & ~m

    def abstand(self, X, Z):
        """Abstand zum Meeresufer (Wasser negativ) an beliebigen Stellen, aus einem Raster von 2,4 m über den Nahbereich"""
        if not hasattr(self, "_sd"):
            n = 2200; g = W * 1.2; self._g = g; m, s = self.wasser(g, g, n); r = g / n; self._sd = gf(np.where(m, -edt(m), edt(~m)) * r, 1.1); self._see = gf(np.where(s, -edt(s), edt(~s)) * r, 1.5)
            X0, Y0 = self.zu(*grid(g, g, n)); b = self.F.farbe(X0, Y0); rot = b[..., 0]; ok = m & np.isfinite(rot); v = gf(np.where(ok, rot, 0), 9 / r) / np.maximum(gf(ok.astype(np.float32), 9 / r), 0.01); self._rot = np.where(gf(ok.astype(np.float32), 9 / r) > 0.02, v, 40)
        n = self._sd.shape[0]; q = [(Z / self._g + 0.5) * n - 0.5, (X / self._g + 0.5) * n - 0.5]; return [map_coordinates(a, q, order=1, mode="nearest") for a in (self._sd, self._see, self._rot)]

    def hoehe(self, X, Z):
        sd, see, rot = self.abstand(X, Z); x, y = self.zu(X, Z); a, t = np.maximum(sd, 0), np.maximum(-sd, 0); n1, n2 = rausch(x, y, 140), rausch(x, y, 38)
        H = np.minimum(0.055 * np.minimum(a, 14) + 0.02 * np.clip(a - 14, 0, 90), 2.4) + (0.5 * (n1 - 0.5) + 0.35 * (n2 - 0.5)) * ss(12, 50, a)  # trockener Strand, ganz flach
        dl = linie(STRANDLINIE, x, y); land = ~self.punkt_meer(x, y); platz = 5 + 0.3 * n1; H = np.where(land, H + (platz - H) * ss(15, 70, dl), H)
        du = linie(DUENE, x, y); H = np.maximum(H, np.where(a > 3, (8.5 + 5 * (n1 - 0.5) + 3 * (n2 - 0.5)) * np.exp(-((du / 27) ** 2)) + 0.8 * ss(60, 20, du), -99))
        de = linie(DEICH, x, y); H = np.maximum(H, np.interp(de, [0, 9, 62, 80], [24, 24, 6, 0]) * ss(2, 60, np.maximum(a, 0)))
        hx, hy = zip(*HALDE); m = self.innen(HALDE, x, y); H = np.where(m, np.maximum(H, 5 + np.minimum(linie(HALDE + HALDE[:1], x, y) / 3, 33)), H)
        H = np.where(self.innen(GRUEN, x, y), np.maximum(H, 3 + 2.4 * n2), H)
        for p, br in ((BOULEVARD, 5), (NOORDZEE, 5), (N15, 14)): f = ss(br + 12, br + 2, linie(p, x, y)); H = H * (1 - f) + 5.2 * f
        voorne = ss(61900, 62500, x) * ss(437400, 436900, y); H = np.where(land, H + voorne * (3.5 * n1 + 3 * (n2 - 0.4)), H)
        # Wasser: heller Grund liegt flach. In der Bucht stehtief bis über die Sandbänke, vor dem Strand eine Rinne und eine Sandbank für die Brandung
        sand = np.interp(rot, [42, 55, 70, 85, 105, 130], [6, 4, 2.6, 1.7, 1.2, 0.95]); bucht = -np.minimum(sand, 0.03 * t + 0.000012 * t * t + 0.02)
        offen = -(0.022 * t + 0.3 * np.exp(-((t - 80) / 24) ** 2) - 0.4 * np.exp(-((t - 132) / 28) ** 2)); g = ss(58560, 58860, x) * ss(437900, 437600, y) if self.key == "maasvlakte" else ss(58350, 58700, x)
        bett = offen * (1 - g) + bucht * g; H = np.where(sd > 0, np.maximum(H, 0.02), np.minimum(bett, -0.02)); sperre = ss(6, -6, see); return np.maximum(np.where(see < 6, H * (1 - sperre) - 5 * sperre, H), -16)

    def innen(self, poly, x, y):
        i = np.zeros(x.shape, bool); p = np.array(poly)
        for (a, b), (c, d) in zip(p, np.roll(p, -1, 0)):
            if b != d: i ^= ((b > y) != (d > y)) & (x < (c - a) * (y - b) / (d - b) + a)
        return i

    def punkt_meer(self, x, y): return self.innen(MEER, x, y)

    def bild(self, w, n, cx=0, cz=0):
        X, Z = grid(w, w, n, cx, cz); x, y = self.zu(X, Z); b = self.F.farbe(x, y); m, s = self.wasser(w, w, n, cx, cz); r = w / n; wa = m | s | ~np.isfinite(b[..., 0]); tabu = edt(~wa) * r < max(2.5, 0.4 * r)
        if (~tabu).any(): i = edt(tabu, return_distances=False, return_indices=True); f = np.nan_to_num(b[tuple(i)], nan=150); f = np.stack([gf(f[..., k], max(1, 3 / r)) for k in range(3)], -1); b = np.where(tabu[..., None], f, b)
        b = np.nan_to_num(b, nan=150)
        if w < 1000: korn = rausch(X, Z, 1.7)[..., None] - 0.5; b = b * (1 + 0.05 * korn)
        return np.clip(b, 0, 255)

    def landart(self, w, n):
        X, Z = grid(w, w, n); x, y = self.zu(X, Z); b = np.nan_to_num(self.F.farbe(x, y), nan=60); m, s = self.wasser(w, w, n); lum = gf(b.mean(-1), 0.8); art = np.zeros((n, n), np.uint8); art[lum > 160] = 2
        gruen = self.innen(GRUEN, x, y); voorne = (x > 61750) & (y < 438200) & ~self.punkt_meer(x, y); art[gruen & (lum < 125)] = 5; art[voorne & (lum < 92)] = 1; art[voorne & (lum >= 92) & (lum < 120)] = 5; fern = (y < 437800) & (x > 63200); art[fern & (art == 1) & (b[..., 1] > b[..., 0] + 3)] = 0; art[m | s] = 4; return art

    def hallen(self, bn):
        out = []
        for f, h, q in HALLEN:
            p = np.array([self.ab(*k) for k in rd(f, q)]); m = p.mean(0); a, b = (p[1] - p[0] + p[2] - p[3]) / 2, (p[2] - p[1] + p[3] - p[0]) / 2; A, B = np.hypot(*a), np.hypot(*b)
            if A > B: A, B, a, b = B, A, b, a
            if max(abs(m)) > W / 2 - 20: continue
            i, j = int((m[1] / D + 0.5) * bn.shape[0]), int((m[0] / W + 0.5) * bn.shape[1]); c = np.median(bn[max(0, i - 6):i + 7, max(0, j - 6):j + 7].reshape(-1, 3), 0).astype(int); out.append([m[0], m[1], A * 10, B * 10, math.atan2(b[0], b[1]) * 1000, h * 10, (c[0] >> 3) << 10 | (c[1] >> 3) << 5 | c[2] >> 3])
        return out

    def bau(self, schau):
        S = self.S; fx, fz = S["fein"]; q = lambda a: np.clip(np.round(np.asarray(a, float)), -32768, 32767).astype("<i2").tobytes()
        Hf = self.hoehe(*grid(FEIN, FEIN, NF * 2, fx, fz)).reshape(NF, 2, NF, 2).mean((1, 3)); Hn = self.hoehe(*grid(W, D, N * 2)).reshape(N, 2, N, 2).mean((1, 3)); m, s = self.wasser(FERN, FERN, M * 2); x, y = self.zu(*grid(FERN, FERN, M * 2)); U = np.where(m | s, -6.0, np.where(self.punkt_meer(x, y), 1.5, 5)); U = np.where(~np.isfinite(self.F.farbe(x, y)[..., 0]) & (y > 446500), -6, U).reshape(M, 2, M, 2).mean((1, 3))
        bn, bf, bu = self.bild(W, 2048), self.bild(FEIN, 1024, fx, fz), self.bild(FERN, 640); an, af = self.landart(W, AN), self.landart(FERN, AF); haus = self.hallen(bn); weg = []
        for p, b in ((BOULEVARD, 70), (NOORDZEE, 70), (N15, 120), (WITTE, 70)):
            c = [self.ab(*k) for k in p]; lauf = []
            for k in c + [None]:
                if k is not None and max(abs(k[0]), abs(k[1])) < W / 2 - 40: lauf.append(k)
                else:
                    if len(lauf) > 1: weg += [b, len(lauf)] + [round(v) for q_ in lauf for v in q_]
                    lauf = []
        (OUT / f"{self.key}.bin").write_bytes(np.array([len(haus), len(weg)], "<i4").tobytes() + q(Hf / EIN) + q(Hn / EIN) + q(U / EIN) + an.tobytes() + af.tobytes() + q(haus) + q(weg))
        for n, b, g in (("", bn, 80), ("_fein", bf, 82), ("_fern", bu, 82)): Image.fromarray(b.astype(np.uint8)).save(OUT / f"{self.key}{n}.jpg", quality=g, optimize=True, progressive=True)
        print(f"{self.key}: nah {Hn.min():.1f} bis {Hn.max():.1f} m, fein {Hf.min():.1f} bis {Hf.max():.1f} m, {len(haus)} Hallen, Straßenliste {len(weg)}", {p.name: p.stat().st_size // 1024 for p in sorted(OUT.glob(self.key + "*"))})
        for k, v in RAEDER.items(): print("  Windräder", k, [[round(c) for c in self.ab(*p)] for p in v])
        if schau:
            f = lambda H: np.stack([np.interp(H, [-6, -3, -1.5, -0.8, 0, 0.01, 2.5, 5, 12, 24], c) for c in ((10, 20, 60, 120, 190, 245, 225, 120, 150, 110), (30, 60, 120, 180, 220, 230, 205, 150, 120, 80), (70, 110, 170, 210, 225, 180, 140, 90, 90, 60))], -1).astype(np.uint8)
            A = np.array([(170, 190, 110), (25, 80, 30), (235, 225, 190), (190, 70, 50), (40, 130, 190), (90, 130, 60)], np.uint8)[an]; v = Image.new("RGB", (1560, 1040))
            for i, (im, w, cx, cz) in enumerate([(bn, W, 0, 0), (f(Hn), W, 0, 0), (A, W, 0, 0), (bf, FEIN, fx, fz), (f(Hf), FEIN, fx, fz), (bu, FERN, 0, 0)]):
                ox, oy = i % 3 * 520, i // 3 * 520; v.paste(Image.fromarray(np.asarray(im).astype(np.uint8)).resize((516, 516)), (ox, oy)); z = ImageDraw.Draw(v); st = 4000 if w == FERN else 500 if w > 1000 else 100
                for k in range(-30, 31):
                    a, b = ((k * st - cx) / w + 0.5) * 516, ((k * st - cz) / w + 0.5) * 516
                    if 0 < a < 516: z.line((ox + a, oy, ox + a, oy + (516 if k == 0 else 9)), fill=(255, 40, 40)); z.text((ox + a + 2, oy), str(k * st), fill=(255, 0, 255))
                    if 0 < b < 516: z.line((ox, oy + b, ox + (516 if k == 0 else 9), oy + b), fill=(255, 40, 40)); z.text((ox + 2, oy + b), str(k * st), fill=(255, 0, 255))
            v.save(schau / f"schau_{self.key}.png")


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if x != "--schau"]; o = pathlib.Path(a[0]); F = Fotos(o)
    for k in a[1:] or SPOTS: Bau(k, F).bau(o if "--schau" in sys.argv else None)

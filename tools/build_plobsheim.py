#!/usr/bin/env python3
"""Baut das Revier Plobsheim (assets/spots/plobsheim*) aus Kartenbildern von OpenStreetMap.

Aufruf: python3 tools/build_plobsheim.py <Ordner mit z13n.jpg, z13s.jpg, z15n.jpg, z15s.jpg, z17.jpg> [--schau]   (braucht numpy, scipy, pillow, opencv)

Anders als bei tools/build_spots.py gibt es hier weder Luftbild noch Laserhöhen. Ufer, Kanal, Wald, Orte und Straßen stammen aus der Karte
(© OpenStreetMap-Mitwirkende, ODbL). Die Bodenfarben sind gemalt und die Höhen geschätzt: Der Querschnitt des Damms folgt der Karte (Breiten)
und Beschreibungen des Spots (Betonböschung, rund 2 m Wasser vor dem Ufer).

Die Kartenbilder sind Bildschirmfotos von openstreetmap.org mit 1600 x 992 Punkten, verkleinert auf 1394 x 864, Kartenmitte in KARTEN.
Das Dateiformat steht in tools/build_spots.py.
"""
import math, pathlib, sys
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf, label, map_coordinates

NF, N, M, AN, AF, FEIN, FERN = 256, 512, 200, 400, 200, 512, 16000
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "spots"
LA, LO, W, D, FX, FZ, EIN = 48.4698, 7.7497, 4900, 4900, 0, -160, 0.02  # Nullpunkt: Dammkrone an der Treppe bei Langensand
KARTEN = {"z17": (17, 48.47115), "z15n": (15, 48.48), "z15s": (15, 48.46), "z13n": (13, 48.5068), "z13s": (13, 48.4328)}
CX, CY, PX = 697, 456, 1600 / 1394
# Landarten der Karte: Farbe und Nummer. 1 Wald, 2 Acker, 3 Gras, 4 Ort, 5 Gewerbe, 6 Haus, 7 Straße, 8 Wasser, 9 Brache, 10 Gebüsch, 11 Vereinsgelände
FARBEN = [((173, 209, 158), 1), ((238, 240, 213), 2), ((205, 235, 176), 3), ((174, 223, 163), 1), ((222, 246, 192), 3), ((136, 224, 190), 3), ((224, 223, 223), 4), ((235, 219, 232), 5), ((217, 208, 201), 6), ((255, 255, 255), 7), ((247, 250, 191), 7),
          ((170, 211, 223), 8), ((242, 239, 233), 9), ((200, 215, 171), 10), ((223, 252, 226), 11)]
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rng = np.random.default_rng(67115)


def grid(w, d, n, cx=0, cz=0):
    x = (np.arange(n) + 0.5) / n * w - w / 2 + cx; z = (np.arange(n) + 0.5) / n * d - d / 2 + cz
    return np.meshgrid(x, z)


class Karte:
    """Ein Bildschirmfoto als Landarten. Schrift, Linien und Knöpfe bekommen die Art des nächsten sauberen Punkts"""
    def __init__(self, ordner, name):
        zoom, la = KARTEN[name]; im = np.asarray(Image.open(ordner / f"{name}.jpg").convert("RGB"), np.float32); self.m = 156543.034 * math.cos(math.radians(LA)) / 2 ** zoom * PX; self.z0 = (LA - la) * 111320
        d = np.stack([np.abs(im - np.array(c, np.float32)).max(-1) for c, _ in FARBEN], -1); k = np.array([a for _, a in FARBEN], np.uint8)[d.argmin(-1)]; gut = d.min(-1) < 7
        gut[:50] = gut[:93, :306] = gut[50:358, 1357:] = gut[828:, :92] = gut[848:, 1010:] = False; self.haus = (k == 6) & gut
        if zoom < 17: k[self.haus] = 4
        gut &= k != 7; gut = cv2.erode(gut.astype(np.uint8), np.ones((2, 2), np.uint8)) > 0
        i = edt(~gut, return_distances=False, return_indices=True); k = k[tuple(i)]
        b = np.stack([cv2.blur((k == a).astype(np.float32), (5, 5) if zoom < 17 else (7, 7)) for a in range(12)], -1); self.k = b.argmax(-1).astype(np.uint8); self.im = im

    def px(self, X, Z): return (X / self.m + CX), ((Z - self.z0) / self.m + CY)
    def xz(self, u, v): return (u - CX) * self.m, (v - CY) * self.m + self.z0
    def drin(self, X, Z): u, v = self.px(X, Z); return (u > 4) & (u < 1390) & (v > 52) & (v < 860)

    def art(self, X, Z, was=None):
        u, v = self.px(X, Z); a = self.k if was is None else np.isin(self.k, was).astype(np.float32)
        return map_coordinates(a, [v, u], order=0 if was is None else 1, mode="nearest")


class Plobsheim:
    def __init__(self, ordner):
        self.K = {n: Karte(ordner, n) for n in KARTEN}; n = 2450; X, Z = grid(W, D, n); self.r = W / n  # 2 m
        art = np.where(Z < 0, self.K["z15n"].art(X, Z), self.K["z15s"].art(X, Z)); wa = np.where(Z < 0, self.K["z15n"].art(X, Z, [8]), self.K["z15s"].art(X, Z, [8]))
        q = self.K["z17"]; u, v = q.px(X, Z); t = np.minimum.reduce([u - 4, 1350 - u, v - 95, 845 - v]) * q.m; g = ss(0, 40, t); wa = wa * (1 - g) + q.art(X, Z, [8]) * g; art = np.where(g > 0.5, q.art(X, Z), art)
        wa = gf(wa, 1.3) > 0.5; f = lambda p, br: linie(p, X[::4, ::4], Z[::4, ::4]).repeat(4, 0).repeat(4, 1)[:n, :n] < br  # die schmalen Dämme gehen im groben Kartenbild unter
        wa &= ~(f(KRONE, 9) & (g < 0.5)) & ~f(RHEINDAMM, 13); self.art = art
        offen = cv2.morphologyEx(wa.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))) > 0; b = self.teil(label(offen)[0], 600, 300)  # Gräben, die ins Becken münden, gehören nicht dazu
        l, m = label(~b); b |= np.bincount(l.ravel())[l] * self.r ** 2 < 4000; self.becken = b  # Schrift und Zeichen im Wasser sind keine Inseln
        rest = wa & ~self.becken; l, m = label(rest); size = np.bincount(l.ravel()); weit = edt(rest) * self.r; tief = np.zeros(m + 1); np.maximum.at(tief, l.ravel(), weit.ravel())
        self.nass = rest & (size[l] * self.r ** 2 > 3000); self.fluss = self.nass & (tief[l] > 30)
        # Gegenkanal: das schmale Wasser gleich hinter dem Damm
        s = edt(~self.becken) * self.r; west = X < np.interp(Z, [-2450, -1200, -500, 0, 1300, 2000, 2450], [1500, 700, 130, 60, 60, -200, -400]); self.kanal = rest & (s < 75) & (s > 12) & west; self.nass &= ~self.kanal; self.fluss &= ~self.kanal
        self.sd = {k: gf(np.where(a, -edt(a), edt(~a)) * self.r, 2.2 if k == "becken" else 1.2) for k, a in dict(becken=self.becken, kanal=self.kanal, nass=self.nass, fluss=self.fluss).items()}
        self.base = gf((art == 11).astype(float), 6)

    def teil(self, l, x, z): n = l.shape[0]; return l == l[int((z / D + 0.5) * n), int((x / W + 0.5) * n)]

    def an(self, a, X, Z, order=1): n = a.shape[0]; return map_coordinates(a.astype(np.float32), [(Z / D + 0.5) * n - 0.5, (X / W + 0.5) * n - 0.5], order=order, mode="nearest")

    # ---------- Höhen ----------
    def hoehe(self, X, Z, breit=0.0):
        """Meter über dem Wasserspiegel. breit: Dammkrone im groben Raster verbreitern, sonst fällt sie zwischen die Punkte"""
        b, k, na = (self.an(self.sd[i], X, Z) for i in ("becken", "kanal", "nass")); u = np.interp(rausch(X, Z, 170), [0, 1], [-0.35, 0.35])
        land = 1.6 + u + 0.5 * ss(60, 400, b); fuss = 0.85 + 0.12 * u
        damm = np.interp(b, [0, 7, 11.5 + breit, 18.5 + breit, 27 + breit], [0, 3.2, 3.2, 0.95, 0.85]); H = np.where(b < 27 + breit, damm, fuss * (1 - ss(40, 75, b)) + land * ss(40, 75, b))
        g = ss(0.15, 0.6, self.an(self.base, X, Z)) * ss(400, 380, b); H = H * (1 - g) + np.minimum(0.09 * b, 1.5) * g  # Vereinsgelände: flache Wiese bis ans Wasser
        H = np.minimum(H, np.where(k < 4, 0.1 + 0.42 * k, 99)); H = np.minimum(H, np.where(na < 5, 0.1 + 0.42 * na, 99)); H = np.where((k < 0) | (na < 0), np.maximum(np.minimum(k, na) * 0.45, -1.3), H)
        t = np.maximum(-b, 0); bett = -(0.45 * np.minimum(t, 4.4) + 0.006 * np.clip(t - 4.4, 0, 100)); H = np.where(b < 0, np.minimum(bett * (1 - g) - 0.05 * t * g, -0.02), H)
        return np.where(self.an(self.sd["fluss"], X, Z) < -6, -6, H)

    # ---------- Farben ----------
    def bild(self, X, Z, fein=False):
        px = abs(X[0, 1] - X[0, 0]); art = self.an(self.art, X + 5 * (rausch(X, Z, 14) - 0.5), Z + 5 * (rausch(Z, X, 14) - 0.5), 0).astype(int); n1, n2, n3 = rausch(X, Z, 260), rausch(X, Z, 37), rausch(X, Z, max(3.2, 2.2 * px)); korn = rng.normal(0, 1, X.shape)
        korn = gf(korn, 0.6); B = self.boden(X, Z, art, n1, n2, n3); b, k, na = (self.an(self.sd[i], X, Z) for i in ("becken", "kanal", "nass"))
        def drauf(m, c, s=0): nonlocal B; m = np.clip(m, 0, 1)[..., None]; B = B * (1 - m) + (np.array(c, float) + (s * (n2 - 0.5) + s * 0.6 * (n3 - 0.5))[..., None]) * m
        w = np.where(ss(0.15, 0.6, self.an(self.base, X, Z)) > 0.5, 0, 1); weich = max(0.4, px * 0.5); auf = lambda a, c: ss(a - weich, a + weich, b) * ss(c + weich, c - weich, b) * w
        drauf(auf(11, 60) * (k > 0), (112, 124, 72), 34)  # Wiese am Damm
        drauf(ss(7.2 + weich, 7.2 - weich, b) * np.where(b < 0, 1, w), (158, 156, 148), 16)  # Betonböschung
        if fein:
            nass = ss(1.6, 0.3, b); drauf((b < 7.2) * nass, (92, 97, 84), 14)  # nasser, veralgter Streifen
        drauf(auf(7.2, 11.2), (164, 154, 133), 14); drauf(auf(8.6, 9.7) * (n3 > 0.35) * fein, (128, 131, 86), 16)  # Weg auf der Krone mit Grasnarbe
        drauf(auf(19.8, 22.2) * (k > 2), (158, 148, 124), 16)  # Weg am Fuß
        drauf((k < 2.5) * (b > 0) * 1.0, (84, 100, 62), 26); drauf((k < 0) * 1.0, (62, 82, 70), 8); drauf((na < 0) * 1.0, (64, 86, 74), 8); drauf(((na > 0) & (na < 5)) * 0.6, (70, 88, 56), 20)
        for p, br, c in ((M910, 7, (124, 124, 122)), (M912, 7, (124, 124, 122))): drauf(ss(br / 2 + weich, br / 2 - weich, linie(p, X, Z)), c, 5)
        return np.clip(B * (1 + 0.035 * korn[..., None]), 0, 255)

    def boden(self, X, Z, art, n1, n2, n3):
        B = np.zeros(X.shape + (3,)); alle = lambda c, s: np.array(c, float) + ((n2 - 0.5) * s + (n3 - 0.5) * s * 0.8)[..., None]
        wald = np.array((62, 80, 50), float) * (0.62 + 0.76 * n3 + 0.22 * (n2 - 0.5))[..., None]; gras = alle((116, 128, 78), 40)
        a = 0.35; u, v = X * math.cos(a) - Z * math.sin(a), X * math.sin(a) + Z * math.cos(a); u, v = u + 90 * (rausch(X, Z, 700) - 0.5), v + 90 * (rausch(Z, X, 700) - 0.5)  # schmale Äcker im Ried
        j = np.floor(v / 330).astype(int); br = 38 + 46 * zufall(j, 3); i = np.floor(u / br + 9 * zufall(j, 7)).astype(int); q = zufall(i * 131 + j, 11)
        T = np.array([(134, 136, 84), (158, 146, 104), (98, 118, 66), (142, 124, 94), (116, 132, 74), (172, 160, 116), (106, 120, 72)], float); acker = T[(q * 7).astype(int) % 7] * (0.93 + 0.14 * zufall(i, 5) + 0.10 * (n3 - 0.5) + 0.05 * np.sin(u * 1.1))[..., None]
        ort = np.where((n3 > 0.56)[..., None], alle((150, 122, 104), 40), alle((112, 118, 88), 46)); gewerbe = alle((156, 154, 150), 44); brache = alle((132, 134, 96), 34); busch = alle((88, 104, 62), 44)
        for k, c in {0: brache, 1: wald, 2: acker, 3: gras, 4: ort, 5: gewerbe, 6: gewerbe, 7: brache, 8: gras, 9: brache, 10: busch, 11: alle((120, 136, 80), 26)}.items(): B[art == k] = c[art == k]
        return B

    def umland(self, n):
        X, Z = grid(FERN, FERN, n); a = np.where(Z < 0, self.K["z13n"].art(X, Z), self.K["z13s"].art(X, Z)); w = np.where(Z < 0, self.K["z13n"].art(X, Z, [8]), self.K["z13s"].art(X, Z, [8])); return X, Z, a, w

    def haeuser(self, bild):
        out = []
        for name in ("z15n", "z15s"):
            K = self.K[name]; m = cv2.morphologyEx(K.haus.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((2, 2), np.uint8)); n, l, s, c = cv2.connectedComponentsWithStats(m, connectivity=4)
            for i in range(1, n):
                if s[i, 4] < 4: continue
                p = np.argwhere(l == i)[:, ::-1].astype(np.float32); (u, v), (b, t), a = cv2.minAreaRect(p); x, z = K.xz(u, v); b, t = (b + 0.8) * K.m, (t + 0.8) * K.m
                if (z < 0) != (name == "z15n") or max(abs(x), abs(z)) > 2420: continue
                a = math.radians(a); 
                if b > t: b, t, a = t, b, a + math.pi / 2
                b, t = min(b, 60), min(t, 110)
                if b * t < 45 or self.an(self.sd["becken"], np.array([x]), np.array([z]))[0] < 45: continue
                f = [(150, 92, 70), (134, 84, 66), (160, 108, 84), (112, 92, 84), (142, 98, 78)][int(rng.integers(5))] if b * t < 700 else (168, 168, 164); out.append([x, z, b * 10, t * 10, -a * 1000, (8 if b * t > 700 else 6) * 10, (f[0] >> 3) << 10 | (f[1] >> 3) << 5 | f[2] >> 3])
        out.sort(key=lambda q: -q[2] * q[3]); return out[:2600]

    def landart(self):
        X, Z = grid(W, D, AN); a = self.an(self.art, X, Z, 0).astype(int); t = np.array([0, 1, 0, 0, 3, 3, 3, 0, 0, 0, 5, 0], np.uint8)[a]; b = self.an(self.sd["becken"], X, Z); t[(b < 45) & (b > 0)] = 0
        t[(b < 0) | (self.an(self.sd["kanal"], X, Z) < 0) | (self.an(self.sd["nass"], X, Z) < 0)] = 4; return t

    def bau(self, schau=None):
        q = lambda a: np.clip(np.round(np.asarray(a, float)), -32768, 32767).astype("<i2").tobytes()
        F = 4; Hf = self.hoehe(*grid(FEIN, FEIN, NF * F, FX, FZ)).reshape(NF, F, NF, F).mean((1, 3)); Hn = self.hoehe(*grid(W, D, N * F), breit=5.0).reshape(N, F, N, F).mean((1, 3))
        X, Z, a, w = self.umland(M); U = np.where(gf(w, 0.4) > 0.5, -6, 2.2 + 1.2 * rausch(X, Z, 1500)); bn, bf = self.bild(*grid(W, D, 2048)), self.bild(*grid(FEIN, FEIN, 1024, FX, FZ), True)
        X, Z, a, _ = self.umland(640); bu = self.boden(X, Z, a, rausch(X, Z, 900), rausch(X, Z, 300), rausch(X, Z, 60)); _, _, a, _ = self.umland(AF); af = np.array([0, 1, 0, 0, 3, 3, 3, 0, 4, 0, 5, 0], np.uint8)[a]
        an, haus = self.landart(), self.haeuser(bn); weg = []
        for p, b in ((M910, 70), (M912, 70), (M911, 70), (M468, 80)): weg += [b, len(p)] + [c for x in p for c in x]
        (OUT / "plobsheim.bin").write_bytes(np.array([len(haus), len(weg)], "<i4").tobytes() + q(Hf / EIN) + q(Hn / EIN) + q(U / EIN) + an.tobytes() + af.tobytes() + q(haus) + q(weg))
        for n, b, g in (("", bn, 80), ("_fein", bf, 82), ("_fern", bu, 82)): Image.fromarray(b.astype(np.uint8)).save(OUT / f"plobsheim{n}.jpg", quality=g, optimize=True, progressive=True)
        print(f"nah {Hn.min():.1f} bis {Hn.max():.1f} m, fein {Hf.min():.1f} bis {Hf.max():.1f} m, Wald {100 * (an == 1).mean():.0f} %, {len(haus)} Häuser", {p.name: p.stat().st_size // 1024 for p in sorted(OUT.glob("plobsheim*"))})
        if schau:
            f = lambda H: np.stack([np.interp(H, [-3, 0, 0.01, 1, 3.3], [c, d, e, g, h]) for c, d, e, g, h in ((20, 120, 240, 150, 120), (50, 180, 225, 185, 90), (110, 210, 170, 100, 60))], -1).astype(np.uint8)
            Image.fromarray(np.vstack([np.hstack([cv2.resize(i.astype(np.uint8), (800, 800), interpolation=cv2.INTER_AREA) for i in r]) for r in ((bn, f(Hn)), (bf, f(Hf)))])).save(schau)


def zufall(i, s): x = np.sin(np.asarray(i, float) * 12.9898 + s * 78.233) * 43758.5453; return x - np.floor(x)

def rausch(X, Z, l):
    """Weiches Rauschen 0 bis 1 mit Wellenlänge l, zwei Oktaven"""
    def eins(x, z):
        i, j = np.floor(x), np.floor(z); u, v = x - i, z - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); h = lambda a, b: zufall(a * 57.31 + b * 113.97, 1.7)
        return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
    return 0.65 * eins(X / l, Z / l) + 0.35 * eins(X / l * 2.3 + 9.1, Z / l * 2.3 + 4.7)

def linie(p, X, Z):
    d = np.full(X.shape, 1e9)
    for (a, b), (c, e) in zip(p, p[1:]): u, w = c - a, e - b; t = np.clip(((X - a) * u + (Z - b) * w) / (u * u + w * w), 0, 1); d = np.minimum(d, np.hypot(X - a - t * u, Z - b - t * w))
    return d

def punkte(name, p): zoom, la = KARTEN[name]; m = 156543.034 * math.cos(math.radians(LA)) / 2 ** zoom * PX; return [(round((u - CX) * m), round((v - CY) * m + (LA - la) * 111320)) for u, v in p]


# Straßen, in den Kartenbildern abgelesen
M910 = punkte("z15n", [(1090, 60), (970, 190), (910, 256), (850, 333), (782, 456), (714, 520), (704, 580), (698, 640)]) + punkte("z17", [(686, 100), (676, 300), (665, 400), (658, 550), (654, 640), (645, 850)]) + punkte("z15s", [(681, 330), (675, 450), (668, 540), (648, 590), (610, 680), (577, 755), (532, 760)])
M912 = punkte("z17", [(670, 312), (640, 296), (420, 176), (250, 92)]) + punkte("z15n", [(560, 625), (540, 636), (500, 645), (484, 690), (482, 725), (502, 752), (470, 800), (400, 836)])
M911 = punkte("z15n", [(290, 188), (380, 150), (522, 74), (536, 124), (680, 150), (765, 202), (860, 203), (970, 190)])
M468 = punkte("z15n", [(297, 60), (287, 250), (290, 450), (300, 600), (304, 680), (240, 716), (178, 755)]) + punkte("z15s", [(165, 178), (105, 310), (66, 420), (62, 540), (30, 625)])

KRONE = punkte("z15n", [(1112, 56), (985, 200), (900, 312), (820, 440), (790, 492), (722, 524), (713, 600), (707, 680), (699, 860)]) + punkte("z15s", [(697, 56), (690, 250), (684, 400), (677, 520), (655, 618), (612, 700), (584, 752), (575, 775)])
RHEINDAMM = punkte("z15n", [(1013, 358), (1012, 500), (1010, 680), (1004, 860)]) + punkte("z15s", [(1013, 52), (1003, 190), (990, 380), (970, 530), (943, 660), (900, 780), (876, 864)])

if __name__ == "__main__":
    o = pathlib.Path(sys.argv[1]); Plobsheim(o).bau(o / "schau.jpg" if "--schau" in sys.argv else None)

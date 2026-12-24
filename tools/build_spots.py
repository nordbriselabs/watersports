#!/usr/bin/env python3
"""Baut die Geländedateien assets/spots/*.bin aus freien Höhendaten.

Quelle: Terrain Tiles auf AWS (Mapzen/Tilezen, https://registry.opendata.aws/terrain-tiles/), Format "Terrarium".
Aufruf: python3 tools/build_spots.py <Ordner für die Kacheln> [Vorschau.png]

Echt sind Küstenlinie, Dünen und Berge. Die Kacheln haben am Meer aber nur etwa 30 m Auflösung und kennen keine
brauchbaren Wassertiefen. Strandneigung und Tiefe am Spot entstehen deshalb aus dem Abstand zur Wasserlinie (Feld "bett").
Jede Datei: Nahbereich N x N, dann Umland M x M, beides int16, Einheit siehe Feld "einheit" (Meter).
"""
import math, pathlib, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, distance_transform_edt, gaussian_filter, grey_opening, label, map_coordinates, minimum_filter1d

N, M = 320, 160
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "spots"
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# mitte: Breite, Länge des Nullpunkts. dreh: Osten zeigt nach dreh (Grad, gegen Norden positiv) in Spielkoordinaten.
# nah/fern: Kanten in m (x, z). null: Wasserspiegel in den Daten. z = Süden, wenn dreh 0 ist.
SPOTS = {
    "brouwersdam": dict(mitte=(51.7582, 3.8401), dreh=-33.8, nah=(2600, 2600), fern=16000, null=0.0, einheit=0.02, see=[(0, -1500), (-300, 900)]),
    "reschensee": dict(mitte=(46.8080, 10.5320), dreh=0, nah=(3000, 4600), fern=15000, null=1498.0, einheit=0.05),
    "ellenbogen": dict(mitte=(55.0458, 8.4360), dreh=0, nah=(3200, 3200), fern=16000, null=0.0, einheit=0.02, see=[(1000, 900), (0, -3000)]),
    "gold": dict(mitte=(54.4205, 11.0905), dreh=0, nah=(2800, 2800), fern=16000, null=0.0, einheit=0.02, see=[(-600, 0), (1000, 2500)]),
}


def tile(cache, z, x, y):
    p = cache / f"{z}_{x}_{y}.png"
    if not p.exists():
        p.write_bytes(urllib.request.urlopen(f"https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png", timeout=30).read())
    a = np.asarray(Image.open(p).convert("RGB")).astype(float)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def sample(cache, S, z, X, Z):
    """Höhe an Spielkoordinaten X, Z (m)."""
    la, lo = S["mitte"]; a = math.radians(S["dreh"]); c, s = math.cos(a), math.sin(a)
    east, south = X * c - Z * s, X * s + Z * c
    lon, lat = lo + east / (111320 * math.cos(math.radians(la))), la - south / 111320
    n = 2 ** z * 256; px, py = (lon + 180) / 360 * n - 0.5, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - 0.5
    x0, x1, y0, y1 = int(px.min() // 256), int(px.max() // 256 + 1), int(py.min() // 256), int(py.max() // 256 + 1)
    T = [(z, x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    with ThreadPoolExecutor(8) as ex: got = list(ex.map(lambda t: tile(cache, *t), T))
    A = np.vstack([np.hstack(got[r * (x1 - x0 + 1):(r + 1) * (x1 - x0 + 1)]) for r in range(y1 - y0 + 1)])
    A[A < -500] = -5  # Lücken in den Daten
    return map_coordinates(A, [py - y0 * 256, px - x0 * 256], order=1, mode="nearest")


def lokal(S, lat, lon):
    la, lo = S["mitte"]; a = math.radians(S["dreh"]); c, s = math.cos(a), math.sin(a)
    e, so = (lon - lo) * 111320 * math.cos(math.radians(la)), (la - lat) * 111320
    return e * c + so * s, -e * s + so * c


def grid(w, d, n):
    x = (np.arange(n) + 0.5) / n * w - w / 2; z = (np.arange(n) + 0.5) / n * d - d / 2
    return np.meshgrid(x, z)


def nahbereich(key, S, cache):
    w, d = S["nah"]; F = 2; X, Z = grid(w, d, N * F); step = w / (N * F), d / (N * F)
    h = sample(cache, S, 14, X, Z) - S["null"]; px = lambda m: (m / step[1], m / step[0])
    dist = lambda m: distance_transform_edt(m, sampling=(step[1], step[0]))
    if key == "reschensee":
        land = gaussian_filter((h > 0).astype(float), px(14)) > 0.5
    elif key == "brouwersdam":  # Treppenstufen an der Seeseite stammen aus dem groben Tiefenraster: glätten
        rau = (h > 0.25).astype(float); fein = gaussian_filter(rau, px(14)); grob = gaussian_filter(rau, px(75))
        see = Z < 170 + 0.0 * X; land = np.where(see & (np.abs(X) < 1500), grob, fein) > 0.5
    elif key == "ellenbogen":
        nord = Z < -330 + 0.12 * X; rau = (h > 0.25).astype(float); land = np.where(nord, gaussian_filter(rau, px(70)), gaussian_filter(rau, px(28))) > 0.5
        l, _ = label(land); land = l == np.bincount(l[l > 0]).argmax()  # nur die Insel, keine Artefakte davor
        # Im Königshafen behaupten die Daten festes Land. Tatsächlich ist dort Watt mit der Insel Uthörn (780 x 240 m)
        ux, uz = lokal(S, 55 + 2 / 60 + 10 / 3600, 8 + 25 / 60 + 50 / 3600)
        kx, kz = lokal(S, 55 + 2 / 60 + 24 / 3600, 8 + 24 / 60 + 52 / 3600)
        bay = ((X - kx + 150) / 1330) ** 2 + ((Z - kz) / 790) ** 2 < 1; bay |= (X > kx) & (X < kx + 1500) & (Z > kz - 690) & (Z < kz + 620)
        ko = lokal(S, 55.0486, 8.42)[1]; bay &= Z > ko + 45 - 40 * np.sin(X / 700); land &= ~bay
        a = math.radians(-12); u, v = (X - ux) * math.cos(a) + (Z - uz) * math.sin(a), -(X - ux) * math.sin(a) + (Z - uz) * math.cos(a)
        insel = (u / 390) ** 2 + (v / 115) ** 2 < 1; land = gaussian_filter((land | insel).astype(float), px(22)) > 0.5
        h = np.where(insel, 2.6, h)
    else:  # Gold: Hinter dem Deich liegt Land unter dem Meeresspiegel, Wasser ist nur westlich der ersten Landkante
        first = gaussian_filter(grey_opening(minimum_filter1d(np.where((h > 0.15).any(1), (h > 0.15).argmax(1), N * F).astype(float), 41), 151), 6); land = np.arange(N * F)[None] >= first[:, None] + 6
        land = gaussian_filter(land.astype(float), px(26)) > 0.5; h = np.maximum(h, 0.9 + 0.25 * np.sin(X / 90) * np.sin(Z / 70))
    sd = np.where(land, dist(land), -dist(~land)); sd = gaussian_filter(sd, px(7)); t, a = -sd, np.maximum(sd, 0)
    if key == "brouwersdam":  # breiter, flacher Strand zur See, eine Sandbank davor. Am Grevelingenmeer steiler
        mole = Z > 170
        bett = -np.where(mole, 0.05 * t, 0.021 * t + 0.0000065 * t * t - 0.45 * np.exp(-((t - 95) / 26) ** 2)); ufer = np.where(mole, 0.11 * a, 0.032 * a); innen = ss(np.where(mole, 14, 55), np.where(mole, 45, 130), a)
    elif key == "reschensee": bett = np.minimum(-0.085 * t, 0); bett = np.maximum(bett, np.minimum(h, -0.4) * ss(0, 30, t) - 0.3); ufer = 0.12 * a; innen = ss(6, 40, a)
    elif key == "ellenbogen":  # Süden: Stehrevier bei Hochwasser. Norden und Westen: steiler Strand, Strömung
        sued = ss(-60, 60, Z - np.interp(X, [-1600, -600, 600, 1600], [-150, -250, -200, 60])); bett = -(sued * (0.012 * np.minimum(t, 75) + 0.0016 * np.maximum(t - 75, 0) + 0.004 * np.maximum(t - 420, 0)) + (1 - sued) * 0.045 * t); ufer = 0.05 * a; innen = ss(16, 60, a)
    else: bett = -(0.011 * np.minimum(t, 70) + 0.0016 * np.maximum(t - 70, 0) + 0.006 * np.maximum(t - 330, 0)); ufer = 0.06 * a; innen = ss(12, 40, a)
    H = np.where(sd > 0, ufer * (1 - innen) + np.maximum(gaussian_filter(h, px(9)), 0.5) * innen, bett)
    if key == "gold": H = np.where(sd > 0, H + 2.3 * np.exp(-((a - 42) / 9) ** 2), H)  # Deich
    H = np.maximum(H, -18)
    return H.reshape(N, F, N, F).mean((1, 3)), land


def main():
    cache = pathlib.Path(sys.argv[1]); cache.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True); views = []
    for key, S in SPOTS.items():
        H, land = nahbereich(key, S, cache); X, Z = grid(S["fern"], S["fern"], M)
        W = sample(cache, S, 12, X, Z) - S["null"]; W = gaussian_filter(W, 0.6)
        if key != "reschensee":  # Koog und Polder liegen unter null und sind trotzdem Land: Wasser ist nur, was am Saatpunkt hängt
            fx, fz = grid(S["fern"], S["fern"], M * 5); f = sample(cache, S, 13, fx, fz); l, _ = label(~binary_closing(f > 0.2, iterations=2)); k = [l[int((z / S["fern"] + 0.5) * M * 5), int((x / S["fern"] + 0.5) * M * 5)] for x, z in S["see"]]
            sea = np.isin(l, [q for q in k if q]).astype(float).reshape(M, 5, M, 5).mean((1, 3)); W = np.where(sea > 0.5, np.minimum(W, -2 - 6 * sea), np.maximum(W, 1.2)); print("  Saat", k)
        q = lambda a: np.clip(np.round(a / S["einheit"]), -32768, 32767).astype("<i2")
        (OUT / f"{key}.bin").write_bytes(q(H).tobytes() + q(W).tobytes())
        print(f"{key:12} nah {H.min():.1f} bis {H.max():.1f} m, Umland {W.min():.1f} bis {W.max():.1f} m, Wasser {100 - land.mean() * 100:.0f} %")
        views += [H, W]
    if len(sys.argv) > 2:
        im = Image.new("RGB", (1600, 800))
        for i, H in enumerate(views):
            c = np.zeros(H.shape + (3,), np.uint8); c[...] = (20, 50, 110)
            for t, co in ((-8, (35, 75, 135)), (-4, (50, 100, 160)), (-2, (80, 135, 185)), (-1.2, (105, 160, 200)), (-0.7, (150, 200, 220)), (0, (240, 225, 170)), (1.5, (205, 200, 130)), (3, (160, 185, 100)), (6, (110, 150, 70)), (12, (90, 120, 70)), (100, (150, 140, 130))): c[H > t] = co
            c[len(c) // 2] = c[:, len(c) // 2] = (255, 60, 60); im.paste(Image.fromarray(c).resize((400, 400)), (i // 2 * 400, i % 2 * 400))
        im.save(sys.argv[2])


if __name__ == "__main__": main()

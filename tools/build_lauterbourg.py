#!/usr/bin/env python3
"""Baut den Baggersee von Lauterbourg (Bassin des Mouettes, Elsass) aus freien Daten.

Aufruf: pip install numpy pillow scipy rasterio pyarrow shapely, dann python3 tools/build_lauterbourg.py <Ordner> [Vorschau.png]
Quellen: Höhen aus Terrain Tiles (wie build_spots.py), Ufer, Wald und Bodenfarben aus Sentinel-2 vom 11.08.2025
(https://registry.opendata.aws/sentinel-2-l2a-cogs/), Gebäude aus Overture Maps (https://overturemaps.org, darin OpenStreetMap, ODbL).
Wassertiefen sind frei nicht zu bekommen, das Ufer fällt deshalb wie bei Kiesgruben üblich steil ab, nur am Badestrand flach.

lauterbourg.bin: Nahbereich 320 x 320 und Umland 160 x 160 (int16, 2 cm), Landarten 200 x 200 (uint8), Gebäude (int16 x 6).
lauterbourg.jpg: Bodenfarben, links der Nahbereich, rechts das Umland.
"""
import json, math, os, pathlib, sys
import numpy as np
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
import rasterio, shapely
from PIL import Image, ImageDraw
from rasterio.warp import transform
from scipy.ndimage import distance_transform_edt, gaussian_filter, label, map_coordinates, median_filter, uniform_filter

ARG = sys.argv[1:]
from build_spots import M, N, OUT, grid, sample, ss  # noqa: E402

CACHE = pathlib.Path(ARG[0]); CACHE.mkdir(parents=True, exist_ok=True)
S = dict(mitte=(48.963, 8.168), dreh=0); NAH, FERN, EINHEIT, ART = 4000, 16000, 0.02, 200
SAT = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/U/MV/2025/8/S2B_32UMV_20250811_0_L2A/"
OVERTURE = "overturemaps-us-west-2/release/2026-12-16.0/"
KX = 111320 * math.cos(math.radians(S["mitte"][0])); KZ = 111320
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")


def sat(name, w, n):
    """Kanal an n x n Punkten über w Metern, z zeigt nach Süden."""
    p = CACHE / f"{name}_{w}_{n}.npy"
    if p.exists(): return np.load(p)
    X, Z = grid(w, w, n)
    with rasterio.open(SAT + name + ".tif") as r:
        x, y = transform("EPSG:4326", r.crs, (S["mitte"][1] + X / KX).ravel(), (S["mitte"][0] - Z / KZ).ravel()); x, y = np.array(x), np.array(y)
        k = max(1, round(w / n / 10)); win = rasterio.windows.from_bounds(max(x.min() - 60, r.bounds.left), max(y.min() - 60, r.bounds.bottom), min(x.max() + 60, r.bounds.right), min(y.max() + 60, r.bounds.top), r.transform).round_offsets().round_lengths()
        a = r.read(window=win, out_shape=(r.count, int(win.height) // k, int(win.width) // k), resampling=rasterio.enums.Resampling.average).astype(float)
        T = r.window_transform(win); c, l = (x - T.c) / 10 / k - 0.5, (T.f - y) / 10 / k - 0.5
        a = np.array([map_coordinates(b, [l, c], order=1, mode="nearest").reshape(n, n) for b in a])
    np.save(p, a); return a


def karte(thema, typ, spalten):
    p = CACHE / f"{typ}.json"
    if not p.exists():
        g = 2.3e3; b = (S["mitte"][1] - g / KX, S["mitte"][1] + g / KX, S["mitte"][0] - g / KZ, S["mitte"][0] + g / KZ); f = lambda *a: pc.field(*a)
        d = ds.dataset(f"{OVERTURE}theme={thema}/type={typ}/", filesystem=fs.S3FileSystem(anonymous=True, region="us-west-2"), format="parquet")
        t = d.to_table(columns=spalten + ["geometry"], filter=(f("bbox", "xmin") < b[1]) & (f("bbox", "xmax") > b[0]) & (f("bbox", "ymin") < b[3]) & (f("bbox", "ymax") > b[2])).to_pylist()
        for r in t: r["geometry"] = shapely.from_wkb(r["geometry"]).wkt
        p.write_text(json.dumps(t, default=str))
    out = json.loads(p.read_text())
    for r in out: r["g"] = shapely.transform(shapely.from_wkt(r["geometry"]), lambda q: np.c_[(q[:, 0] - S["mitte"][1]) * KX, (S["mitte"][0] - q[:, 1]) * KZ])
    return out


def wasser(w, n):
    g, nir = sat("B03", w, n)[0], sat("B08", w, n)[0]
    return (g - nir) / (g + nir + 1)


def main():
    F = 2; X, Z = grid(NAH, NAH, N * F); step = NAH / (N * F)
    h = sample(CACHE, S, 14, X, Z); ndwi = gaussian_filter(wasser(NAH, N * F), 0.8); w = ndwi > 0.05
    l, _ = label(w); size = np.bincount(l.ravel()); w = (size[l] > 9000 / step ** 2) & w  # keine Pfützen und Schatten
    see = l == l[int((-400 / NAH + 0.5) * N * F), int((60 / NAH + 0.5) * N * F)]; null = float(np.median(h[see])); h = h - null
    print(f"Wasserspiegel {null:.1f} m, See {see.sum() * step ** 2 / 1e4:.0f} ha")
    land = ~w; sd = np.where(land, distance_transform_edt(land), -distance_transform_edt(w)) * step; sd = gaussian_filter(sd, 0.9); a, t = np.maximum(sd, 0), np.maximum(-sd, 0)
    strand = np.exp(-(((X - 20) / 330) ** 2 + ((Z + 740) / 190) ** 2) ** 2)  # Badestrand im Norden: flach, sonst Kiesgrubenkante
    bett = -(strand * 0.055 * t + (1 - strand) * (0.10 * np.minimum(t, 10) + 0.32 * np.maximum(t - 10, 0))); innen = ss(8, 45, a)
    H = np.where(sd > 0, (0.05 * strand + 0.14 * (1 - strand)) * a * (1 - innen) + np.clip(gaussian_filter(h, 2), 1.3, 60) * innen, np.maximum(bett, -16))
    H = np.where(w & ~see, 0.35, H)  # Hafen, Rhein und Nachbarsee liegen als flache Fläche da, befahrbar ist nur der See
    fx, fz = grid(FERN, FERN, M); U = gaussian_filter(sample(CACHE, S, 12, fx, fz) - null, 0.6); U = np.where(gaussian_filter(wasser(FERN, M * 2), 0.5).reshape(M, 2, M, 2).mean((1, 3)) > 0.12, 0.35, np.maximum(U, 1.6))

    # Landarten: 0 offen, 1 Wald, 2 Kies und Sand, 3 bebaut, 4 Wasser
    rgb = sat("TCI", NAH, ART); nir, red = sat("B08", NAH, ART)[0], sat("B04", NAH, ART)[0]; ndvi = (nir - red) / (nir + red + 1); hell = rgb.mean(0)
    im = Image.new("L", (ART, ART)); d = ImageDraw.Draw(im); px = lambda q: [((x / NAH + 0.5) * ART, (z / NAH + 0.5) * ART) for x, z in q]
    for r in karte("base", "land", ["subtype", "class"]):
        if r["subtype"] == "forest" or r["class"] in ("wood", "forest", "scrub"):
            for g in getattr(r["g"], "geoms", [r["g"]]):
                if g.geom_type == "Polygon": d.polygon(px(g.exterior.coords), fill=1); [d.polygon(px(i.coords), fill=0) for i in g.interiors]
    wald = np.asarray(im) > 0; art = np.zeros((ART, ART), np.uint8); k = lambda b: map_coordinates(b.astype(float), np.mgrid[0:ART, 0:ART] * N * F / ART + 1, order=1); ufer = k(distance_transform_edt(~see) * step) < 48; rau = np.sqrt(np.maximum(uniform_filter(nir ** 2, 5) - uniform_filter(nir, 5) ** 2, 0))
    dunkel = (ndvi > 0.6) & (ufer & (hell < 60) | (hell < 39) & ((rau > 200) | (nir < 3600)))  # Wald ist im Nahinfrarot rau, Maisfelder sind glatt
    art[median_filter(((wald & (ndvi > 0.5)) | dunkel).astype(np.uint8), 3) > 0] = 1
    art[(ndvi < 0.22) & (hell > 105)] = 2;
    art[k(w) > 0.5] = 4; haus = []
    for r in karte("buildings", "building", ["class", "height"]):
        g = r["g"]; A = g.area
        if A < 28: continue
        q = np.array(shapely.oriented_envelope(g).exterior.coords)[:3]; e, f = q[1] - q[0], q[2] - q[1]; b, t2 = np.hypot(*e), np.hypot(*f); c = (q[0] + q[2]) / 2
        if b > t2: b, t2, e, f = t2, b, f, e  # First entlang der langen Seite
        if abs(c[0]) > 2000 or abs(c[1]) > 2000: continue
        ho = r["height"] and float(r["height"]) or (9 if A > 1500 else 6 if A > 70 else 2.8); kl = min(1, A / max(b * t2, 1)) ** 0.5
        haus.append([c[0], c[1], b * kl * 10, t2 * kl * 10, math.atan2(f[0], f[1]) * 1000, ho * 10]); i, j = int((c[1] / NAH + 0.5) * ART), int((c[0] / NAH + 0.5) * ART); art[i, j] = 3 if art[i, j] != 4 else 4
    q16 = lambda v: np.clip(np.round(v), -32768, 32767).astype("<i2").tobytes()
    (OUT / "lauterbourg.bin").write_bytes(q16(H.reshape(N, F, N, F).mean((1, 3)) / EINHEIT) + q16(U / EINHEIT) + art.tobytes() + q16(np.array(haus)))
    farbe = np.hstack([sat("TCI", NAH, 400).transpose(1, 2, 0), sat("TCI", FERN, 400).transpose(1, 2, 0)]); Image.fromarray(np.clip(farbe, 0, 255).astype(np.uint8)).save(OUT / "lauterbourg.jpg", quality=86)
    print(f"{len(haus)} Gebäude, Wald {100 * (art == 1).mean():.0f} %, Höhen {H.min():.1f} bis {H.max():.1f} m, Umland {U.min():.1f} bis {U.max():.1f} m", {p.name: p.stat().st_size for p in OUT.glob("lauter*")})
    if len(ARG) > 1:
        c = np.array([(120, 150, 70), (25, 70, 30), (235, 225, 190), (190, 70, 50), (40, 130, 190)], np.uint8)[art]; v = Image.new("RGB", (1600, 800)); v.paste(Image.fromarray(c).resize((800, 800), 0), (0, 0))
        e = np.clip(H * 9 + 110, 0, 255).astype(np.uint8); v.paste(Image.fromarray(e).resize((800, 800)).convert("RGB"), (800, 0)); d = ImageDraw.Draw(v); [d.line((o + 400 + s * 100, 0, o + 400 + s * 100, 800) if q else (o, 400 + s * 100, o + 800, 400 + s * 100), fill=(255, 60, 60) if s == 0 else (90, 90, 90)) for o in (0, 800) for s in range(-3, 4) for q in (0, 1)]; v.save(ARG[1])


main()

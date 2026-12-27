#!/usr/bin/env python3
"""Baut die Reviere assets/spots/* aus Luftbildern, Höhendaten und Karten.

Aufruf: pip install numpy pillow scipy rasterio pyarrow shapely, dann
        python3 tools/build_spots.py <Ordner für Rohdaten> [Revier ...] [--schau]     (--schau schreibt Vorschaubilder in den Ordner)

Quellen
  Luftbilder:  Lauterbourg IGN BD ORTHO, Brouwersdam und Maasvlakte PDOK/Beeldmateriaal, Reschensee Provinz Bozen, Epplesee LGL-BW,
               Sylt, Fehmarn und Kapstadt sowie das Umland überall Copernicus Sentinel-2 (10 m)
  Höhen:       Lauterbourg IGN RGE ALTI, Brouwersdam und Maasvlakte AHN, Epplesee LGL-BW DGM1, sonst und im Umland Terrain Tiles (Mapzen/Tilezen)
  Karte:       Overture Maps (darin OpenStreetMap, ODbL): Ufer, Wald, Gebäude, Straßen
Wassertiefen sind frei kaum zu bekommen. Sie entstehen aus dem Abstand zum Ufer und am Meer aus der Helligkeit des Bildes:
Heller Grund liegt flach. Echte Peilungen sind das nicht.

<Revier>.bin (little endian): Int32 Zahl der Gebäude, Int32 Länge der Straßenliste, dann Höhen als int16 (Einheit "einheit"):
fein 256 x 256 (512 m um den Startplatz), nah 512 x 512, fern 200 x 200, danach Landarten uint8 nah 400 x 400 und fern 200 x 200,
Gebäude int16 x 7 (x, z, Breite, Tiefe, Winkel, Höhe, Dachfarbe), Straßen int16 (Breite in dm, Punktzahl, x, z, x, z ...).
Bilder: <Revier>.jpg Nahbereich, <Revier>_fein.jpg Startplatz, <Revier>_fern.jpg Umland.
"""
import io, json, math, os, pathlib, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_closing, binary_opening, distance_transform_edt, gaussian_filter, label, map_coordinates, median_filter, uniform_filter

os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR"); Image.MAX_IMAGE_PIXELS = None
NF, N, M, AN, AF, FEIN, FERN = 256, 512, 200, 400, 200, 512, 16000
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "spots"
S2 = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
OVERTURE = "overturemaps-us-west-2/release/2026-12-16.0/"
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# mitte: Breite, Länge des Nullpunkts. dreh: Drehung der Karte in Grad (z zeigt nach Süden, wenn sie 0 ist).
# nah: Kanten in m (x, z). versatz: Mitte des Nahbereichs, wenn er nicht um den Nullpunkt liegt. fein: Mitte des feinen Ausschnitts. null: Wasserspiegel in den Höhendaten (None: aus dem Bild).
SPOTS = {
    "lauterbourg": dict(mitte=(48.963, 8.168), dreh=0, nah=(4000, 4000), fein=(470, -190), null=None, einheit=0.02, szene="32/U/MV/2025/8/S2B_32UMV_20250811_0_L2A/",
                        wms=("https://data.geopf.fr/wms-r/wms", "HR.ORTHOIMAGERY.ORTHOPHOTOS", "EPSG:4326")),
    "epplesee": dict(mitte=(48.965, 8.324), dreh=0, nah=(3000, 3000), fein=(330, -130), null=108.32, einheit=0.02, szene="32/U/MV/2025/8/S2B_32UMV_20250811_0_L2A/",
                     wms=("https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C", "IMAGES_DOP_20_RGB", "EPSG:4326")),
    "brouwersdam": dict(mitte=(51.76467, 3.84616), dreh=-42.6, nah=(3600, 3600), fein=(-330, 110), null=0.15, einheit=0.02, szene="31/U/ET/2024/8/S2B_31UET_20240812_0_L2A/",
                        wms=("https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0", "Actueel_ortho25", "EPSG:4326")),
    "reschensee": dict(mitte=(46.8080, 10.5320), dreh=0, nah=(3000, 4600), fein=(370, -230), null=1498.0, einheit=0.05, szene="32/T/PS/2025/9/S2C_32TPS_20250919_0_L2A/",
                       wms=("https://geoservices.buergernetz.bz.it/mapproxy/ows", "p_bz-Orthoimagery:Aerial-2023-RGB", "CRS:84")),
    "ellenbogen": dict(mitte=(55.0458, 8.4360), dreh=0, nah=(5000, 5000), fein=(120, -200), null=0.0, einheit=0.02, szene="32/U/MG/2025/6/S2A_32UMG_20250612_1_L2A/", wms=None),
    "gold": dict(mitte=(54.4205, 11.0905), dreh=0, nah=(4400, 4400), fein=(330, -200), null=0.0, einheit=0.02, szene="32/U/PF/2024/9/S2B_32UPF_20240905_0_L2A/", wms=None),
    # Kite Beach zwischen Table View und Bloubergstrand. Der Strand liegt bei z = 0, das Meer bei -z, x zeigt am Strand entlang nach Nordnordwest
    "kapstadt": dict(mitte=(-33.8283, 18.47911), dreh=-113, nah=(5200, 5600), fein=(0, -40), null=0.0, einheit=0.04, szene="34/H/BH/2026/1/S2B_34HBH_20260129_0_L2A/", wms=None),
    # Maasvlaktestrand: Der Wellenstrand liegt bei z = 0, die Nordsee bei -z, x zeigt am Strand entlang nach Nordnordwest. Die Slufterbucht liegt hinter der Sandspitze bei +z, deshalb ist der Nahbereich verschoben (versatz)
    "maasvlakte": dict(mitte=(51.92207, 3.98199), dreh=-104.7, nah=(4800, 4800), versatz=(-300, 1200), fein=(-250, 0), null=0.5, einheit=0.02, szene="31/U/ET/2024/8/S2B_31UET_20240812_0_L2A/",
                       wms=("https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0", "Actueel_ortho25", "EPSG:4326")),
}


def zu(m, i): return binary_closing(np.pad(m, i, mode="edge"), iterations=i)[i:-i, i:-i]  # Ränder nicht anfressen
def auf(m, i): return binary_opening(np.pad(m, i, mode="edge"), iterations=i)[i:-i, i:-i]


class Revier:
    def __init__(self, key, ordner):
        self.key, self.S, self.C = key, SPOTS[key], ordner / key; self.C.mkdir(parents=True, exist_ok=True)
        self.la, self.lo = self.S["mitte"]; self.vx, self.vz = self.S.get("versatz", (0, 0)); self.KX, self.KZ = 111320 * math.cos(math.radians(self.la)), 111320
        a = math.radians(self.S["dreh"]); self.c, self.s = math.cos(a), math.sin(a)

    # ---------- Koordinaten: Spiel (x, z) <-> Osten/Süden <-> Länge/Breite ----------
    def es(self, x, z): return x * self.c - z * self.s, x * self.s + z * self.c
    def xz(self, e, so): return e * self.c + so * self.s, -e * self.s + so * self.c
    def geo(self, x, z): e, so = self.es(x, z); return self.lo + e / self.KX, self.la - so / self.KZ

    def merk(self, name, f):
        p = self.C / f"{name}.npy"
        if not p.exists(): np.save(p, f())
        return np.load(p)

    # ---------- Rohdaten ----------
    def luftbild(self, w, d, cx, cz, n):
        """RGB an n x n Punkten über w x d Metern um cx, cz. Holt ein nach Norden zeigendes Bild und dreht es."""
        def los():
            url, lage, crs = self.S["wms"]; X, Z = grid(w, d, n, cx, cz); E, So = self.es(X, Z); r = max(0.2, min(w, d) / n)
            e0, e1, s0, s1 = E.min() - 5 * r, E.max() + 5 * r, So.min() - 5 * r, So.max() + 5 * r; W, H = math.ceil((e1 - e0) / r), math.ceil((s1 - s0) / r); im = np.zeros((H, W, 3), np.float32); T = 1200
            def hol(t):
                i, j = t; pw, ph = min(T, W - i), min(T, H - j); b = (self.lo + (e0 + i * r) / self.KX, self.la - (s0 + (j + ph) * r) / self.KZ, self.lo + (e0 + (i + pw) * r) / self.KX, self.la - (s0 + j * r) / self.KZ)
                if crs == "EPSG:4326": b = (b[1], b[0], b[3], b[2])
                u = url + "?" + urllib.parse.urlencode(dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=lage, STYLES="", CRS=crs, BBOX=",".join(f"{v:.8f}" for v in b), WIDTH=pw, HEIGHT=ph, FORMAT="image/jpeg"))
                return t, np.asarray(Image.open(io.BytesIO(lade(u))).convert("RGB"), np.float32)
            with ThreadPoolExecutor(4) as ex:
                for (i, j), b in ex.map(hol, [(i, j) for j in range(0, H, T) for i in range(0, W, T)]): im[j:j + b.shape[0], i:i + b.shape[1]] = b
            q = [(So - s0) / r - 0.5, (E - e0) / r - 0.5]; return np.stack([map_coordinates(im[..., k], q, order=1, mode="nearest") for k in range(3)], -1).astype(np.uint8)
        return self.merk(f"luft_{w}_{d}_{cx}_{cz}_{n}", los).astype(np.float32)

    def sentinel(self, band, w, d, cx, cz, n):
        import rasterio
        from rasterio.warp import transform
        def los():
            X, Z = grid(w, d, n, cx, cz); lon, lat = self.geo(X, Z)
            with rasterio.open(S2 + self.S["szene"] + band + ".tif") as r:
                x, y = map(np.array, transform("EPSG:4326", r.crs, lon.ravel(), lat.ravel())); k = max(1, int(w / n / 10)); g = 60
                win = rasterio.windows.from_bounds(max(x.min() - g, r.bounds.left), max(y.min() - g, r.bounds.bottom), min(x.max() + g, r.bounds.right), min(y.max() + g, r.bounds.top), r.transform).round_offsets().round_lengths()
                a = r.read(window=win, out_shape=(r.count, int(win.height) // k, int(win.width) // k), resampling=rasterio.enums.Resampling.average).astype(np.float32); T = r.window_transform(win)
                return np.array([map_coordinates(b, [(T.f - y) / 10 / k - 0.5, (x - T.c) / 10 / k - 0.5], order=1 if k > 1 else 3, mode="nearest").reshape(n, n) for b in a], np.float32)
        return self.merk(f"s2_{band}_{w}_{d}_{cx}_{cz}_{n}", los)

    def kacheln(self, z, X, Z):
        lon, lat = self.geo(X, Z); n = 2 ** z * 256; px, py = (lon + 180) / 360 * n - 0.5, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - 0.5
        x0, x1, y0, y1 = int(px.min() // 256), int(px.max() // 256 + 1), int(py.min() // 256), int(py.max() // 256 + 1); D = self.C.parent / "kacheln"; D.mkdir(exist_ok=True)
        def hol(t):
            p = D / f"{z}_{t[0]}_{t[1]}.png"
            if not p.exists(): p.write_bytes(lade(f"https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{t[0]}/{t[1]}.png"))
            a = np.asarray(Image.open(p).convert("RGB")).astype(float); return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        with ThreadPoolExecutor(8) as ex: got = list(ex.map(hol, [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]))
        A = np.vstack([np.hstack(got[r * (x1 - x0 + 1):(r + 1) * (x1 - x0 + 1)]) for r in range(y1 - y0 + 1)]); A[A < -500] = -5
        return map_coordinates(A, [py - y0 * 256, px - x0 * 256], order=1, mode="nearest")

    def laser(self, w, d, cx, cz, n):
        """Geländehöhe aus den Laserdaten der Vermessung. Wasser und Lücken sind nan."""
        def los():
            X, Z = grid(w, d, n, cx, cz); E, So = self.es(X, Z); r = max(0.5, min(w, d) / n); e0, e1, s0, s1 = E.min() - 9, E.max() + 9, So.min() - 9, So.max() + 9
            if self.key == "lauterbourg":
                W, H = math.ceil((e1 - e0) / r), math.ceil((s1 - s0) / r); im = np.full((H, W), np.nan, np.float32); T = 1000
                def hol(t):
                    i, j = t; pw, ph = min(T, W - i), min(T, H - j); b = (self.la - (s0 + (j + ph) * r) / self.KZ, self.lo + (e0 + i * r) / self.KX, self.la - (s0 + j * r) / self.KZ, self.lo + (e0 + (i + pw) * r) / self.KX)
                    return t, np.frombuffer(lade("https://data.geopf.fr/wms-r/wms?" + urllib.parse.urlencode(dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS="ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES", STYLES="", CRS="EPSG:4326", BBOX=",".join(f"{v:.8f}" for v in b), WIDTH=pw, HEIGHT=ph, FORMAT="image/x-bil;bits=32"))), "<f4").reshape(ph, pw)
                with ThreadPoolExecutor(4) as ex:
                    for (i, j), b in ex.map(hol, [(i, j) for j in range(0, H, T) for i in range(0, W, T)]): im[j:j + b.shape[0], i:i + b.shape[1]] = b
                im[im < -50] = np.nan; q = [(So - s0) / r - 0.5, (E - e0) / r - 0.5]
            elif self.key == "epplesee":  # DGM1 in Kacheln von 2 km, darin Textdateien von 1 km mit Rechtswert, Hochwert, Höhe
                import pyarrow.csv as csv, zipfile
                from rasterio.warp import transform
                x, y = map(np.array, transform("EPSG:4326", "EPSG:25832", self.lo + np.ravel(E) / self.KX, self.la - np.ravel(So) / self.KZ)); x0, y1 = math.floor(x.min()) - 5, math.ceil(y.max()) + 5; W, H = math.ceil(x.max()) + 5 - x0, y1 - math.floor(y.min()) + 5; im = np.full((H, W), np.nan, np.float32); D = self.C.parent / "dgm1"; D.mkdir(exist_ok=True)
                for kx in range((x0 // 1000 - 1) // 2 * 2 + 1, (x0 + W) // 1000 + 1, 2):
                    for ky in range((y1 - H) // 1000 // 2 * 2, y1 // 1000 + 1, 2):
                        p = D / f"dgm1_32_{kx}_{ky}_2_bw.zip"
                        if not p.exists(): p.write_bytes(lade("https://opengeodata.lgl-bw.de/data/dgm/" + p.name))
                        with zipfile.ZipFile(p) as z:
                            for k in z.namelist():
                                if not k.endswith(".xyz"): continue
                                t = csv.read_csv(io.BytesIO(z.read(k)), read_options=csv.ReadOptions(column_names=["x", "y", "h"]), parse_options=csv.ParseOptions(delimiter=" ")); a, b, c = (t[i].to_numpy().astype(float) for i in "xyh"); i, j = np.floor(y1 - b).astype(int), np.floor(a - x0).astype(int); ok = (i >= 0) & (i < H) & (j >= 0) & (j < W); im[i[ok], j[ok]] = c[ok]
                q = [(y1 - y - 0.5).reshape(X.shape), (x - x0 - 0.5).reshape(X.shape)]
            else:
                import rasterio
                from rasterio.warp import transform
                f = lambda e, so: map(np.array, transform("EPSG:4326", "EPSG:28992", (self.lo + np.ravel(e) / self.KX), (self.la - np.ravel(so) / self.KZ))); x, y = f(E, So); a, b, c, e = x.min() - 9, x.max() + 9, y.min() - 9, y.max() + 9; W, H = round((b - a) / r), round((e - c) / r)
                u = f"https://service.pdok.nl/rws/ahn/wcs/v1_0?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=dtm_05m&FORMAT=image/tiff&SUBSET=x({a:.1f},{b:.1f})&SUBSET=y({c:.1f},{e:.1f})&SCALESIZE=x({W}),y({H})"
                with rasterio.MemoryFile(lade(u)) as m, m.open() as t: im = t.read(1).astype(np.float32)
                im[np.abs(im) > 1000] = np.nan; q = [((e - y) / (e - c) * im.shape[0] - 0.5).reshape(X.shape), ((x - a) / (b - a) * im.shape[1] - 0.5).reshape(X.shape)]
            ok = np.isfinite(im).astype(np.float32); v = map_coordinates(np.nan_to_num(im), q, order=1); g = map_coordinates(ok, q, order=1); return np.where(g > 0.5, v / np.maximum(g, 0.01), np.nan)
        return self.merk(f"laser_{w}_{d}_{cx}_{cz}_{n}", los)

    def karte(self, typ):
        import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely
        thema, spalten = dict(water=("base", ["subtype", "class"]), land=("base", ["subtype", "class"]), infrastructure=("base", ["subtype", "class"]), segment=("transportation", ["subtype", "class"]), building=("buildings", ["class", "height", "num_floors"]))[typ]; p = self.C / f"{typ}.json"
        if not p.exists():
            g = max(self.S["nah"]) * 0.75 + max(abs(self.vx), abs(self.vz)); b = (self.lo - g / self.KX, self.lo + g / self.KX, self.la - g / self.KZ, self.la + g / self.KZ); f = lambda *a: pc.field(*a)
            d = ds.dataset(f"{OVERTURE}theme={thema}/type={typ}/", filesystem=fs.S3FileSystem(anonymous=True, region="us-west-2"), format="parquet")
            t = d.to_table(columns=spalten + ["geometry"], filter=(f("bbox", "xmin") < b[1]) & (f("bbox", "xmax") > b[0]) & (f("bbox", "ymin") < b[3]) & (f("bbox", "ymax") > b[2])).to_pylist()
            for r in t: r["geometry"] = shapely.from_wkb(r["geometry"]).wkt
            p.write_text(json.dumps(t, default=str))
        out = json.loads(p.read_text())
        def um(q): e, so = (q[:, 0] - self.lo) * self.KX, (self.la - q[:, 1]) * self.KZ; return np.c_[self.xz(e, so)]
        for r in out: r["g"] = shapely.transform(shapely.from_wkt(r["geometry"]), um)
        return out

    def flaeche(self, polys, w, d, cx, cz, n):
        im = Image.new("L", (n, n)); z = ImageDraw.Draw(im); px = lambda q: [(((x - cx) / w + 0.5) * n, ((y - cz) / d + 0.5) * n) for x, y in q]
        for g in polys:
            for t in getattr(g, "geoms", [g]):
                if t.geom_type == "Polygon": z.polygon(px(t.exterior.coords), fill=1); [z.polygon(px(i.coords), fill=0) for i in t.interiors]
        return np.asarray(im) > 0

    # ---------- Land und Wasser, Höhen ----------
    def ufer(self, w, d, cx, cz, n):
        """Wassermaske an n x n Punkten"""
        r = w / n; k = self.key
        if k == "lauterbourg" or k == "reschensee":
            b = self.luftbild(w, d, cx, cz, n); b = np.stack([gaussian_filter(b[..., i], 2 / r) for i in range(3)], -1); R, G, B = b[..., 0], b[..., 1], b[..., 2]
            m = (B > R + (26 if k == "lauterbourg" else 12)) & (G > R + (20 if k == "lauterbourg" else 14)) & (B > 0.86 * G); m &= k != "reschensee" or self.kacheln(14, *grid(w, d, n, cx, cz)) < self.S["null"] + 5; m = auf(zu(m, max(1, round(3 / r))), max(1, round(2 / r))); l, _ = label(m); return (np.bincount(l.ravel())[l] * r * d / n > 4000) & m  # Schatten im Bergwald sind keine Seen
        if k == "epplesee":  # Der Laser misst den Wasserspiegel auf wenige cm genau, die Karte grenzt den See grob ein
            P = [q["g"] for q in self.karte("water") if q["g"].geom_type.endswith("Polygon")]; see = max(P, key=lambda g: g.area if g.bounds[0] < 0 < g.bounds[2] and g.bounds[1] < 0 < g.bounds[3] else 0); h = self.laser(w, d, cx, cz, n)
            m = self.flaeche([see.buffer(40)], w, d, cx, cz, n) & (np.nan_to_num(h, nan=self.S["null"]) < self.S["null"] + 0.14); m |= self.flaeche([see], w, d, cx, cz, n) & (grid(w, d, n, cx, cz)[0] < -170)  # im Westen hat der Bagger seit dem Laserflug weiter gegraben
            l, _ = label(auf(zu(m, max(1, round(4 / r))), max(1, round(2 / r)))); return ((np.bincount(l.ravel())[l] * r * d / n > 4000) & (l > 0)) | self.flaeche([g for g in P if g is not see and g.area > 600], w, d, cx, cz, n)
        if k == "brouwersdam":
            h = self.laser(w, d, cx, cz, n); land = np.isfinite(h) & (h > self.S["null"]); land = zu(land, max(1, round(3 / r))); l, m = label(~land); size = np.bincount(l.ravel()) * r * r; return (size[l] > 9000) & ~land
        if k == "maasvlakte":  # Land ist, was der Laser über dem Wasserstand sieht, dazu die Sandspitze aus dem Luftbild: Sie wandert, und das Bild ist jünger. Hallendächer fehlen im Gelände, sind aber kein Wasser
            h = self.laser(w, d, cx, cz, n); X, Z = grid(w, d, n, cx, cz); R = gaussian_filter(self.luftbild(w, d, cx, cz, n)[..., 0], 4 / r); spitze = (R > 203) & (X < -600) & (Z > 10) & (X > -1250); land = zu((np.isfinite(h) & (h > self.S["null"])) | spitze, max(1, round(3 / r)))
            l, m = label(~land); size = np.bincount(l.ravel()) * r * r; g, nir = self.sentinel("B03", w, d, cx, cz, n)[0], self.sentinel("B08", w, d, cx, cz, n)[0]; nass = np.bincount(l.ravel(), ((g - nir) / (g + nir + 1)).ravel()) / np.maximum(np.bincount(l.ravel()), 1); return (size[l] > (9000 if w > 1000 else 2500)) & (nass[l] > 0.03) & ~land
        if k == "gold": g, nir = self.sentinel("B03", w, d, cx, cz, n)[0], self.sentinel("B08", w, d, cx, cz, n)[0]; l, _ = label((g - nir) / (g + nir + 1) <= 0.02); return np.bincount(l.ravel())[l] * r * r * (l > 0) < 5000  # Boote sind keine Inseln
        return self.flaeche([q["g"] for q in self.karte("water") if q["g"].geom_type.endswith("Polygon") and q["subtype"] == "ocean"], w, d, cx, cz, n)

    def hoehe(self, w, d, cx, cz, n):
        F = 2; nn = n * F; X, Z = grid(w, d, nn, cx, cz); st = (d / nn, w / nn); r = min(st); k = self.key; null = self.S["null"]; wa = self.ufer(w, d, cx, cz, nn)
        if k in ("lauterbourg", "brouwersdam", "epplesee", "maasvlakte"):
            h = self.laser(w, d, cx, cz, nn)
            if null is None: null = self.spiegel()
            weg = ~np.isfinite(h); h = np.where(weg, 0, h); i = distance_transform_edt(weg, return_distances=False, return_indices=True); h = gaussian_filter(h[tuple(i)], 1.5 / r) - null
        else: h = gaussian_filter(self.kacheln(14, X, Z) - null, 9 / r)
        rand = 24 if w < 1000 else 0; t = distance_transform_edt(wa, sampling=st); a = distance_transform_edt(~wa, sampling=st); sd = gaussian_filter(np.where(wa, -t, a), max(1.2, 2.5 / r)); t, a = np.maximum(-sd, 0), np.maximum(sd, 0)
        if rand: t, a = self.weit(X, Z, t, a)  # Abstände über den Rand des Ausschnitts hinaus
        if k == "lauterbourg":
            strand = np.exp(-(((X - 20) / 330) ** 2 + ((Z + 740) / 190) ** 2) ** 2) + np.exp(-(((X - 595) / 45) ** 2 + ((Z + 205) / 45) ** 2) ** 2)  # Badestrand und Sandbucht: flach, sonst Kiesgrubenkante
            bett = -(strand * 0.055 * t + (1 - strand) * (0.13 * np.minimum(t, 9) + 0.34 * np.maximum(t - 9, 0))); hang, innen = 0.05 * strand + 0.2 * (1 - strand), ss(3, 11, a); mind = 0.35 + 0.35 * ss(6, 40, a)
        elif k == "epplesee":  # Badestrände im Norden und an der Wiese laufen flach aus, dann fällt die Kiesgrube steil ab
            strand = ss(20, -60, Z) * ss(-400, -330, X); bett = -(strand * (0.085 * np.minimum(t, 14) + 0.3 * np.maximum(t - 14, 0)) + (1 - strand) * (0.2 * np.minimum(t, 6) + 0.42 * np.maximum(t - 6, 0))); hang, innen = 0.08, ss(1, 6, a); mind = 0.08 + 0.6 * ss(6, 40, a)
        elif k == "brouwersdam":
            rot = self.tiefe(w, d, cx, cz, nn); see = self.meer(X, Z); sand = np.interp(rot, [72, 88, 105, 125, 150], [5.5, 3.2, 1.7, 1.15, 0.9]); bett = -np.where(see, np.minimum(sand, 0.03 * t + 0.000012 * t * t), 0.06 * t); hang, innen = 0.06, ss(2, 9, a); mind = 0.05 + 0.4 * ss(4, 30, a)
        elif k == "maasvlakte":  # Das Luftbild zeigt Niedrigwasser: Rinnen sind dunkel, Bänke hell. Im Spiel steht das Wasser gut einen Meter höher, die Bucht ist stehtief
            rot = self.tiefe(w, d, cx, cz, nn); grund = np.interp(rot, [48, 58, 70, 85, 100, 125, 150, 200], [7, 4.5, 3, 2.2, 1.8, 1.5, 1.35, 1.2]); hafen = (X > -650) & (Z > 60); bett = -np.where(hafen, np.minimum(0.4 * t, 12), np.minimum(grund, 0.045 * t + 0.0001 * t * t)); hang, innen = 0.05, ss(6, 26, a); mind = 0.15 + 1.1 * ss(6, 40, a)
        elif k == "reschensee": bett = np.where((np.abs(X - 340) < 100) & (np.abs(Z + 290) < 170), -np.minimum(0.14 * t, 2.2), -np.minimum(0.12 * t, 16)); hang, innen = 0.16, ss(8, 40, a); mind = 1.0 + 0.6 * ss(6, 40, a)
        elif k == "ellenbogen":  # Königshafen: Watt bei Hochwasser, der Priel ist im Bild dunkel. Draußen steiler Strand
            rot = self.tiefe(w, d, cx, cz, nn); innen_see = self.meer(X, Z); watt = np.interp(rot, [60, 80, 100, 125], [3.2, 2.0, 1.25, 1.05]); bett = -np.where(innen_see, np.minimum(watt, 0.016 * t), 0.045 * t); hang, innen = 0.05, ss(14, 50, a); mind = 0.5 + 0.8 * ss(10, 40, a)
        elif k == "kapstadt":  # Sandstrand mit langer Brandungszone: flach, dann eine Rinne und eine Sandbank bei 150 m, draußen tief. Dünenfuß auf 4 bis 5 m
            bett = -(0.022 * t + 0.35 * np.exp(-((t - 95) / 28) ** 2) - 0.45 * np.exp(-((t - 155) / 32) ** 2)); hang, innen = 0.055, ss(28, 75, a); mind = 1.6 + 2.6 * ss(30, 80, a)
        else: bett = -(0.013 * np.minimum(t, 75) + 0.0016 * np.maximum(t - 75, 0) + 0.006 * np.maximum(t - 420, 0)); hang, innen = 0.06, ss(10, 34, a); mind = 0.6 + 0.6 * ss(8, 60, a)
        H = np.where(sd > 0, hang * a * (1 - innen) + np.maximum(h, mind) * innen, np.minimum(bett, -0.02))
        if k in ("lauterbourg", "epplesee"): see = self.see(X, Z); H = np.where(wa & ~see, 0.3, H)  # Rhein, Hafen und Nachbarseen liegen als flache Fläche da
        if k == "maasvlakte":  # Zwei Bänke schauen heraus wie im Luftbild, dort liegen die Seehunde (BANK in js/spots.js)
            for x, z, a, b, y in BANK: H = np.where(wa, np.maximum(H, y * (1 - (((X - x) * math.cos(a) + (Z - z) * math.sin(a)) / b[0]) ** 2 - ((-(X - x) * math.sin(a) + (Z - z) * math.cos(a)) / b[1]) ** 2)), H)
        H = np.maximum(H, -16); return H.reshape(n, F, n, F).mean((1, 3))

    def weit(self, X, Z, t, a):
        w, d = self.S["nah"]; n = 1024; wa = self.ufer(w, d, self.vx, self.vz, n); st = (d / n, w / n); g = np.where(wa, -distance_transform_edt(wa, sampling=st), distance_transform_edt(~wa, sampling=st)); g = map_coordinates(g, [((Z - self.vz) / d + 0.5) * n - 0.5, ((X - self.vx) / w + 0.5) * n - 0.5], order=1, mode="nearest"); b = ss(14, 30, np.abs(g)); return np.where(g < 0, t * (1 - b) + -g * b, t * (1 - b)), np.where(g > 0, a * (1 - b) + g * b, a * (1 - b))

    def spiegel(self):
        w, d = self.S["nah"]; h = self.laser(w, d, 0, 0, 1024); return float(np.nanmedian(h[self.see(*grid(w, d, 1024))]))

    def see(self, X, Z):
        if not hasattr(self, "_see"):
            w, d = self.S["nah"]; l, _ = label(self.ufer(w, d, 0, 0, 1024)); sx, sz = (0, 0) if self.key == "epplesee" else (60, -400); self._see = (l == l[int((sz / d + 0.5) * 1024), int((sx / w + 0.5) * 1024)]).astype(float)
        w, d = self.S["nah"]; return map_coordinates(self._see, [(Z / d + 0.5) * 1024 - 0.5, (X / w + 0.5) * 1024 - 0.5], order=0, mode="nearest") > 0.5

    def tiefe(self, w, d, cx, cz, n):
        """Rotkanal über Wasser, geglättet: hell ist flach"""
        W, D = self.S["nah"]; m = 1024; wa = self.ufer(W, D, self.vx, self.vz, m); b = self.luftbild(W, D, self.vx, self.vz, m)[..., 0] if self.S["wms"] else self.sentinel("TCI", W, D, 0, 0, m)[0] * 1.25; g = wa.astype(float); r = W / m; k = (6 if self.key == "maasvlakte" else 16) / r; v = gaussian_filter(b * g, k) / np.maximum(gaussian_filter(g, k), 0.02)
        X, Z = grid(w, d, n, cx, cz); return map_coordinates(v, [((Z - self.vz) / D + 0.5) * m - 0.5, ((X - self.vx) / W + 0.5) * m - 0.5], order=1, mode="nearest")

    def meer(self, X, Z):
        """Brouwersdam: Nordseeseite. Ellenbogen: Königshafen."""
        if self.key == "ellenbogen": return (X < 700) & (X > -2650) & (Z > np.interp(X, [-2650, -1300, -700, -250, 200, 700], [-250, -300, -260, -420, -250, 330])) & (Z < np.interp(X, [-2650, -500, 100, 700], [1500, 1500, 800, 420]))
        E, So = self.es(X, Z); e0, s0 = (self.lo - 3.8401) * self.KX, (51.7582 - self.la) * self.KZ; E, So = E + e0, So + s0  # Dammkrone in Metern um den alten Nullpunkt
        return So < np.interp(E, [-1100, -1000, -700, -300, 0, 400, 800, 1100, 1300, 1500, 1700], [1700, 850, 350, 100, 20, -90, -350, -620, -1000, -1500, -2100])

    # ---------- Farben und Landarten ----------
    def bild(self, w, d, cx, cz, n, strassen=True):
        """Bodenfarben. Über Wasser steht die Farbe des nächsten Ufers, das Wasser malt das Spiel selbst"""
        if self.S["wms"] and w < FERN: b = self.luftbild(w, d, cx, cz, n)
        else: b = 255 * np.clip(self.sentinel("TCI", w, d, cx, cz, n).transpose(1, 2, 0) / 255, 0, 1) ** 0.8; b[..., 2] = np.where((b[..., 0] > b[..., 1]) & (b[..., 0] < 165), np.minimum(b[..., 2], 0.86 * b[..., 1]), b[..., 2])  # Dunst färbt nackten Acker rosa
        if w < FERN: wa = self.ufer(w, d, cx, cz, n)
        else: g, nir = self.sentinel("B03", w, d, cx, cz, n)[0], self.sentinel("B08", w, d, cx, cz, n)[0]; wa = gaussian_filter((g - nir) / (g + nir + 1), 0.7) > 0.02
        if not self.S["wms"] and w < FERN and strassen: b = self.male(b, w, d, cx, cz, n)
        if self.key == "epplesee" and w < FERN: X, Z = grid(w, d, n, cx, cz); g = (ss(372, 380, X) * ss(480, 468, X) * ss(-212, -204, Z) * ss(-66, -74, Z))[..., None]; b = b * (1 - g + g * np.array([0.80, 0.91, 0.70]))  # Das Luftbild stammt aus einem trockenen August, die Wiese ist sonst grün
        r = w / n; tabu = distance_transform_edt(~wa) * r < max(dict(reschensee=4, kapstadt=14).get(self.key, 2.5), 0.35 * r)
        if (~tabu).any(): i = distance_transform_edt(tabu, return_distances=False, return_indices=True); f = b[tuple(i)]; f = np.stack([gaussian_filter(f[..., k], max(1, 3 / r)) for k in range(3)], -1); b = np.where(tabu[..., None], f, b)
        return b

    def ton(self, b, bezug):
        """Umland an die Farben des Nahbereichs angleichen"""
        out = b.copy()
        for k in range(3): m, s = bezug[k]; out[..., k] = (b[..., k] - b[..., k].mean()) * min(1.35, s / max(b[..., k].std(), 4)) + m
        return np.clip(out, 0, 255)

    def male(self, b, w, d, cx, cz, n):
        """Sentinel sieht nur 10 m: Straßen und Dächer aus der Karte einzeichnen"""
        q = 2 if n < 1500 else 1; im = Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).resize((n * q, n * q), Image.BICUBIC); z = ImageDraw.Draw(im); px = lambda c: [(((x - cx) / w + 0.5) * n * q, ((y - cz) / d + 0.5) * n * q) for x, y in c]; m = n * q / w
        for s in self.karte("segment"):
            br = BREIT.get(s["class"])
            if br and s["subtype"] == "road" and s["g"].geom_type == "LineString": z.line(px(s["g"].coords), fill=(150, 146, 138) if br > 3.5 else (182, 168, 140), width=max(1, round(br * m)), joint="curve")
        return np.asarray(im.resize((n, n), Image.LANCZOS), np.float32)

    def landart(self, w, d, n):
        """0 offen, 1 Wald, 2 Sand und Kies, 3 bebaut, 4 Wasser, 5 Gebüsch"""
        fern = w >= FERN; cx, cz = (0, 0) if fern else (self.vx, self.vz); nir, red, gr = (self.sentinel(k, w, d, cx, cz, n)[0] for k in ("B08", "B04", "B03")); ndvi = (nir - red) / (nir + red + 1); hell = self.sentinel("TCI", w, d, cx, cz, n).mean(0); art = np.zeros((n, n), np.uint8); r = w / n
        if fern: wa = (gr - nir) / (gr + nir + 1) > 0.02
        else: wa = self.ufer(w, d, cx, cz, n * 2).reshape(n, 2, n, 2).mean((1, 3)) > 0.5
        L = self.karte("land"); nahw, nahd = self.S["nah"]; wald = self.flaeche([q["g"] for q in L if q["subtype"] == "forest" or q["class"] in ("wood", "forest")], w, d, cx, cz, n); busch = self.flaeche([q["g"] for q in L if q["class"] in ("scrub", "shrub")], w, d, cx, cz, n)
        rau = np.sqrt(np.maximum(uniform_filter(nir ** 2, 5) - uniform_filter(nir, 5) ** 2, 0)); dunkel = dict(ellenbogen=np.zeros_like(wald), gold=(ndvi > 0.62) & (hell < 42) & (rau > 260), reschensee=(ndvi > 0.5) & (hell < 46)).get(self.key, (ndvi > 0.6) & (hell < 40) & ((rau > 200) | (nir < 3600)))
        a = (wald & (ndvi > 0.45)) | dunkel; art[median_filter(a.astype(np.uint8), 3) > 0] = 1; art[busch & (ndvi > 0.3) & (art == 0)] = 5; art[(ndvi < 0.22) & (hell > 105)] = 2; art[wa] = 4; return art

    def gebaeude(self, art, bild):
        import shapely
        w, d = self.S["nah"]; out = []; n = art.shape[0]
        for q in self.karte("building"):
            g = q["g"]; A = g.area
            if A < 24: continue
            e = shapely.oriented_envelope(g)
            if e.geom_type != "Polygon": continue
            c = np.array(e.exterior.coords)[:3]; a, f = c[1] - c[0], c[2] - c[1]; b, t = np.hypot(*a), np.hypot(*f); m = (c[0] + c[2]) / 2
            if b > t: b, t, a, f = t, b, f, a  # First entlang der langen Seite
            if abs(m[0] - self.vx) > w / 2 - 20 or abs(m[1] - self.vz) > d / 2 - 20: continue
            ho = q["height"] and float(q["height"]) or q.get("num_floors") and 3.1 * q["num_floors"] or (9 if A > 1500 else 6 if A > 70 else 2.8)
            if self.key == "kapstadt" and A > 380 and m[1] < 330 and ho < 10: ho = 3.1 * (4 + int(abs(m[0] * 7 + m[1] * 13)) % 5)  # Apartmenthäuser an der Strandstraße, die Karte kennt ihre Höhe nicht: 4 bis 8 Stockwerke geschätzt
            if self.key == "kapstadt" and A > 3000 and A < 0.75 * b * t and m[1] < 330: out += self.teilen(g, a / b, f / t, m, b, t, bild); continue
            kl = min(1, A / max(b * t, 1)) ** 0.5
            i, j = int(((m[1] - self.vz) / d + 0.5) * bild.shape[0]), int(((m[0] - self.vx) / w + 0.5) * bild.shape[1]); R, G, B = np.median(bild[max(0, i - 1):i + 2, max(0, j - 1):j + 2].reshape(-1, 3), 0).astype(int); farbe = (R >> 3) << 10 | (G >> 3) << 5 | B >> 3
            i, j = int(((m[1] - self.vz) / d + 0.5) * n), int(((m[0] - self.vx) / w + 0.5) * n); art[i, j] = 3 if art[i, j] != 4 else 4; out.append([m[0], m[1], b * kl * 10, t * kl * 10, math.atan2(f[0], f[1]) * 1000, ho * 10, farbe])
        out.sort(key=(lambda q: max(q[1], 0) + 0.25 * abs(q[0])) if self.key == "kapstadt" else lambda q: -q[2] * q[3]); return out[:4500]  # In Kapstadt stehen mehr Häuser, als das Spiel zeichnen kann: Die am Strand gehen vor

    def teilen(self, g, a, f, m, b, t, bild):
        """Verwinkelter Großbau (Dolphin Beach): in Streifen von 13 m schneiden, zum Strand hin niedriger"""
        import shapely
        w, d = self.S["nah"]; s = 13; out = []
        for i in range(math.ceil(t / s)):
            u = -t / 2 + (i + 0.5) * s; lauf = []
            for j in range(math.ceil(b / 6) + 1):
                v = -b / 2 + (j + 0.5) * 6; p = m + f * u + a * v
                if j < math.ceil(b / 6) and g.contains(shapely.Point(*p)): lauf.append(v)
                elif lauf:
                    c = m + f * u + a * (lauf[0] + lauf[-1]) / 2; o = 3.1 * (3 + (i * 5 + len(lauf)) % 4); out.append([c[0], c[1], len(lauf) * 60, s * 10, math.atan2(f[0], f[1]) * 1000, o * 10, 29 << 10 | 28 << 5 | 26]); lauf = []
        return out

    def horizont(self):
        """Kapstadt: Tafelberg, Stadt und Robben Island liegen 9 bis 25 km weit weg, weiter als das Umland reicht. Zwei Höhenraster und ein Bild, dazu die Hochhäuser der Innenstadt"""
        q = lambda a: np.round(np.asarray(a, float)).astype("<i2").tobytes(); teile = []
        for (cx, cz, w, d, nx, nz), z in ((HORIZONT[0], 11), (HORIZONT[1], 13)):
            x = (np.arange(nx) + 0.5) / nx * w - w / 2 + cx; y = (np.arange(nz) + 0.5) / nz * d - d / 2 + cz; teile.append(q(np.clip(self.kacheln(z, *np.meshgrid(x, y)), -9, 3000) * 10))
        import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely
        p = self.C / "stadt.json"
        if not p.exists():
            f = lambda *a: pc.field(*a); b = (18.40, 18.47, -33.94, -33.895); D = ds.dataset(f"{OVERTURE}theme=buildings/type=building/", filesystem=fs.S3FileSystem(anonymous=True, region="us-west-2"), format="parquet")
            t = D.to_table(columns=["class", "height", "num_floors", "geometry"], filter=(f("bbox", "xmin") < b[1]) & (f("bbox", "xmax") > b[0]) & (f("bbox", "ymin") < b[3]) & (f("bbox", "ymax") > b[2]) & ((f("num_floors") >= 9) | (f("height") >= 30))).to_pylist()
            p.write_text(json.dumps([dict(k=r["class"], h=r["height"] or 3.4 * r["num_floors"], g=shapely.from_wkb(r["geometry"]).wkt) for r in t], default=float))
        haus = []
        for r in json.loads(p.read_text()):
            g = shapely.from_wkt(r["g"]); c = g.centroid; e, so = (c.x - self.lo) * self.KX, (self.la - c.y) * self.KZ; x, z = self.xz(e, so); s = math.sqrt(g.area * self.KX * self.KZ); haus.append([x, z, min(s, 60 if r["k"] != "stadium" else 230), r["h"], int(r["k"] == "stadium")])
        (OUT / f"{self.key}_horizont.bin").write_bytes(np.array([len(haus)], "<i4").tobytes() + b"".join(teile) + q(haus))
        cx, cz, w, d, *_ = HORIZONT[0]; b = 255 * np.clip(self.sentinel("TCI", w, d, cx, cz, 1280).transpose(1, 2, 0) / 255, 0, 1) ** 0.8; Image.fromarray(b.astype(np.uint8)).save(OUT / f"{self.key}_horizont.jpg", quality=80, optimize=True, progressive=True)
        print("Horizont:", len(haus), "Hochhäuser", {p.name: p.stat().st_size // 1024 for p in OUT.glob(f"{self.key}_horizont*")})

    def strassen(self):
        import shapely
        w, d = self.S["nah"]; box = shapely.box(self.vx - w / 2 + 40, self.vz - d / 2 + 40, self.vx + w / 2 - 40, self.vz + d / 2 - 40); out = []
        for s in self.karte("segment"):
            if s["class"] not in ("motorway", "trunk", "primary", "secondary", "tertiary") or s["subtype"] != "road": continue
            g = s["g"].intersection(box).simplify(1.2)
            for t in getattr(g, "geoms", [g]):
                if t.geom_type == "LineString" and t.length > 25: c = np.array(t.coords); out += [BREIT[s["class"]] * 10, len(c)] + c.ravel().tolist()
        return out

    # ---------- alles zusammen ----------
    def bau(self, schau):
        S = self.S; w, d = S["nah"]; fx, fz = S["fein"]; q = lambda a: np.clip(np.round(np.asarray(a, float)), -32768, 32767).astype("<i2").tobytes(); e = S["einheit"]
        vx, vz = self.vx, self.vz; Hn, Hf = self.hoehe(w, d, vx, vz, N), self.hoehe(FEIN, FEIN, fx, fz, NF); X, Z = grid(FERN, FERN, M)
        null = S["null"] if S["null"] is not None else self.spiegel(); U = gaussian_filter(self.kacheln(12, X, Z) - null, 0.6); g, nir = (self.sentinel(k, FERN, FERN, 0, 0, M * 2)[0] for k in ("B03", "B08")); wa = gaussian_filter((g - nir) / (g + nir + 1), 0.5).reshape(M, 2, M, 2).mean((1, 3)) > 0.05
        U = np.where(wa & (U < 3) if self.key == "maasvlakte" else wa, 0.3 if self.key in ("lauterbourg", "epplesee") else -6, np.maximum(U, 1.5)) if self.key != "reschensee" else np.where(wa & (U < 12), -8, np.maximum(U, 2))
        bn, bf, bu = self.bild(w, d, vx, vz, 3072 if self.key == "maasvlakte" else 2048), self.bild(FEIN, FEIN, fx, fz, 1024), self.bild(FERN, FERN, 0, 0, 640); mitte = bu[int(320 + (2 * vz - d) / FERN * 320):int(320 + (2 * vz + d) / FERN * 320), int(320 + (2 * vx - w) / FERN * 320):int(320 + (2 * vx + w) / FERN * 320)]
        if S["wms"]: bu = np.clip((bu - mitte.mean((0, 1))) * np.minimum(1.4, bn.std((0, 1)) / np.maximum(mitte.std((0, 1)), 4)) + bn.mean((0, 1)), 0, 255)
        an, af = self.landart(w, d, AN), self.landart(FERN, FERN, AF); haus, weg = self.gebaeude(an, bn), self.strassen()
        (OUT / f"{self.key}.bin").write_bytes(np.array([len(haus), len(weg)], "<i4").tobytes() + q(Hf / e) + q(Hn / e) + q(U / e) + an.tobytes() + af.tobytes() + q(haus) + q(weg))
        for n, b, g in (("", bn, 80), ("_fein", bf, 82), ("_fern", bu, 82)): Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).save(OUT / f"{self.key}{n}.jpg", quality=g, optimize=True, progressive=True)
        print(f"{self.key:12} Wasserspiegel {null:.1f} m, nah {Hn.min():.1f} bis {Hn.max():.1f} m, Umland bis {U.max():.0f} m, Wald {100 * (an == 1).mean():.0f} %, {len(haus)} Gebäude, Straßenliste {len(weg)},", {p.name: p.stat().st_size // 1024 for p in sorted(OUT.glob(f"{self.key}*"))}, flush=True)
        if self.key == "kapstadt": self.horizont()
        if schau: self.schau(Hn, Hf, bn, bf, an)

    def schau(self, Hn, Hf, bn, bf, an):
        w, d = self.S["nah"]; fx, fz = self.S["fein"]; v = Image.new("RGB", (2400, 1600))
        def karte(H):
            c = np.zeros(H.shape + (3,), np.uint8); c[...] = (20, 50, 110)
            for t, co in ((-8, (35, 75, 135)), (-4, (50, 100, 160)), (-2, (80, 135, 185)), (-1.2, (105, 160, 200)), (-0.7, (150, 200, 220)), (0, (240, 225, 170)), (1.5, (205, 200, 130)), (3, (160, 185, 100)), (6, (110, 150, 70)), (12, (90, 120, 70)), (100, (150, 140, 130))): c[H > t] = co
            return Image.fromarray(c)
        A = np.array([(170, 190, 110), (25, 80, 30), (235, 225, 190), (190, 70, 50), (40, 130, 190), (90, 130, 60)], np.uint8)[an]
        for i, (im, W, D, cx, cz) in enumerate([(Image.fromarray(bn.astype(np.uint8)), w, d, self.vx, self.vz), (karte(Hn), w, d, self.vx, self.vz), (Image.fromarray(A), w, d, self.vx, self.vz), (Image.fromarray(bf.astype(np.uint8)), FEIN, FEIN, fx, fz), (karte(Hf), FEIN, FEIN, fx, fz)]):
            ox, oy = i % 3 * 800, i // 3 * 800; v.paste(im.convert("RGB").resize((796, 796)), (ox, oy)); g = ImageDraw.Draw(v); s = 500 if W > 1000 else 100
            for k in range(-30, 31):
                x, y = ((k * s - cx) / W + 0.5) * 796, ((k * s - cz) / D + 0.5) * 796
                if 0 < x < 796: g.line((ox + x, oy, ox + x, oy + (796 if k == 0 else 12)), fill=(255, 40, 40)); g.text((ox + x + 2, oy), str(k * s), fill=(255, 255, 0))
                if 0 < y < 796: g.line((ox, oy + y, ox + (796 if k == 0 else 12), oy + y), fill=(255, 40, 40)); g.text((ox + 2, oy + y), str(k * s), fill=(255, 255, 0))
        v.save(self.C.parent / f"schau_{self.key}.jpg", quality=86)


BANK = ((-1255, 590, 1.9, (95, 38), 0.42), (-1330, 635, 0.2, (80, 34), 0.3), (-2400, 440, 1.35, (62, 24), 0.35))  # Mitte x, z, Winkel, Halbachsen in m, Höhe über dem Wasser
HORIZONT = ((-6750, -7000, 30500, 26000, 300, 256), (-10700, -12000, 9000, 9000, 200, 200))  # Mitte x, z, Kanten, Punkte: weit und Tafelberg (wie HORIZONT in js/horizont.js)
BREIT = dict(motorway=11, trunk=9, primary=8, secondary=7, tertiary=6, residential=5, unclassified=5, living_street=5, service=4, track=3, cycleway=2.5, path=2, footway=2, pedestrian=3)


def grid(w, d, n, cx=0, cz=0):
    x = (np.arange(n) + 0.5) / n * w - w / 2 + cx; z = (np.arange(n) + 0.5) / n * d - d / 2 + cz
    return np.meshgrid(x, z)


def lade(u):
    for i in range(5):
        try: return urllib.request.urlopen(u, timeout=60).read()
        except Exception as e: err = e; time.sleep(1.5 * (i + 1))
    raise RuntimeError(f"{u[:90]}: {err}")


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if x != "--schau"]; ordner = pathlib.Path(a[0]); ordner.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
    for key in a[1:] or SPOTS: Revier(key, ordner).bau("--schau" in sys.argv)

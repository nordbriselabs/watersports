"""Baut die Fahrerfigur: assets/rider.bin (Netz, Gewichte), assets/rider.jpg (Farbe), assets/rider-bump.jpg (Rot: Falten und Nähte, Grün: Rauheit).

Grundlage ist das Körpermodell aus MakeHuman/MPFB2, freigegeben unter CC0. Das Spiel braucht dieses Skript nicht, nur seine Ergebnisse.
Einrichten:  pip install numpy scipy pillow && pip download anny==0.6.2 --no-deps && unzip anny-*.whl -d anny_data
Starten:     python3 tools/build_rider.py anny_data/anny/data/mpfb2
"""
import gzip
import json
import pathlib
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree

SRC = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets"
HEIGHT = 1.80
TEX = 1024
rng = np.random.default_rng(27)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- Grundform ----------
def load_obj(path):
    v, vt, faces, group = [], [], {}, None
    for line in open(path):
        p = line.split()
        if not p:
            continue
        if p[0] == "v":
            v.append([float(x) for x in p[1:4]])
        elif p[0] == "vt":
            vt.append([float(x) for x in p[1:3]])
        elif p[0] == "g":
            group = p[1]
        elif p[0] == "f":
            faces.setdefault(group, []).append([tuple(int(i) - 1 for i in c.split("/")[:2]) for c in p[1:]])
    return np.array(v), np.array(vt), faces


V, VT, FACES = load_obj(SRC / "3dobjs/base.obj")


def morph(name, k):
    for line in gzip.open(SRC / "targets/macrodetails" / f"{name}.target.gz", "rt"):
        p = line.split()
        if len(p) == 4 and p[0].isdigit():
            V[int(p[0])] += k * np.array([float(x) for x in p[1:]])


for e in ("caucasian", "asian", "african"):
    morph(f"{e}-male-young", 1 / 3)
morph("universal-male-young-averagemuscle-averageweight", 0.45)
morph("universal-male-young-maxmuscle-averageweight", 0.30)
morph("universal-male-young-maxmuscle-minweight", 0.25)
morph("proportions/male-young-averagemuscle-averageweight-idealproportions", 0.45)
morph("proportions/male-young-maxmuscle-averageweight-idealproportions", 0.3)

body_v = np.unique([c[0] for f in FACES["body"] for c in f])
lo, hi = V[body_v, 1].min(), V[body_v, 1].max()
V = (V - [0, lo, 0]) * HEIGHT / (hi - lo)
cube = {g[6:]: V[np.unique([c[0] for f in fs for c in f])].mean(0) for g, fs in FACES.items() if g.startswith("joint-")}

if __name__ == "__main__" and "--info" in sys.argv:
    for k in sorted(cube):
        if k.startswith("r-") or "toe" in k or "finger" in k and not k.endswith("-1"):
            continue
        print(k, cube[k].round(3))
    print("Kopf oben", V[body_v, 1].max(), "Boden", V[body_v, 1].min(), "Breite", np.ptp(V[body_v, 0]).round(3))
    for g in ("body", "helper-l-eye", "helper-hair"):
        i = np.unique([c[0] for f in FACES[g] for c in f])
        print(g, len(i), len(FACES[g]), V[i].min(0).round(3), V[i].max(0).round(3))
    sys.exit()

# ---------- Knochen: Name, Gelenk, zusammengefasste Knochen der Vorlage ----------
BONES = [("pelvis", "pelvis", ["pelvis", "Root"]), ("spine", "spine-4", ["spine_01", "spine_02"]), ("chest", "spine-2", ["spine_03"]), ("neck", "neck", ["neck_01"]), ("head", "head", ["head"])]
for s, S in (("l", "L"), ("r", "R")):
    four = ["index", "middle", "ring", "pinky"]
    BONES += [("clav" + S, f"{s}-clavicle", [f"clavicle_{s}"]), ("ua" + S, f"{s}-shoulder", [f"upperarm_{s}"]), ("fa" + S, f"{s}-elbow", [f"lowerarm_{s}"]), ("hand" + S, f"{s}-hand", [f"hand_{s}"]),
              ("fin" + S, None, [f"{f}_01_{s}" for f in four]), ("tip" + S, None, [f"{f}_0{i}_{s}" for f in four for i in (2, 3)]), ("tha" + S, f"{s}-finger-1-1", [f"thumb_01_{s}"]), ("thb" + S, f"{s}-finger-1-2", [f"thumb_02_{s}", f"thumb_03_{s}"]),
              ("th" + S, f"{s}-upper-leg", [f"thigh_{s}"]), ("sh" + S, f"{s}-knee", [f"calf_{s}"]), ("foot" + S, f"{s}-ankle", [f"foot_{s}", f"ball_{s}"])]
NB, BI = len(BONES), {b[0]: i for i, b in enumerate(BONES)}
JOINT = np.zeros((NB, 3))
for i, (n, j, _) in enumerate(BONES):
    if j:
        JOINT[i] = cube[j]
    else:
        s, k = n[-1].lower(), 1 if n.startswith("fin") else 2
        JOINT[i] = np.mean([cube[f"{s}-finger-{f}-{k}"] for f in (2, 3, 4, 5)], 0)
raw = json.load(open(SRC / "rigs/standard/weights.game_engine.json"))["weights"]
W = np.zeros((len(V), NB))
for i, (_, _, src) in enumerate(BONES):
    for b in src:
        for v, w in raw.get(b, []):
            W[int(v), i] += w
EYES = {}
for s in "lr":
    ids = np.unique([c[0] for f in FACES[f"helper-{s}-eye"] for c in f])
    W[ids] = 0
    W[ids, BI["head"]] = 1
    EYES[s] = V[ids].mean(0)
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
w = lambda P, *n: P[:, [BI[a] for a in n]].sum(1)

# ---------- Anzug: Haut an Kopf, Händen und Füßen, sonst Neopren ----------
unit = lambda a: a / np.linalg.norm(a)


def suit_depth(p):
    """Abstand zum nächsten Bund in m. Positiv heißt vom Anzug bedeckt."""
    d = -(p - [0, 1.538, 0.02]) @ unit(np.array([0, 0.93, 0.36]))
    d = np.where(np.abs(p[:, 0]) > 0.2, 1, d)
    for s, q in (("l", 1), ("r", -1)):
        e, h = cube[f"{s}-elbow"], cube[f"{s}-hand"]
        n = unit(h - e)
        d = np.minimum(d, np.where(q * p[:, 0] > 0.38, -(p - (h - n * 0.03)) @ n, 1))
    return np.minimum(d, p[:, 1] - 0.125)


# Die Augen bekommen ein eigenes, freies Quadrat in der Textur, beide dasselbe
EB = np.array([700, 8, 88]) / TEX
for s in "lr":
    c, R = EYES[s], np.ptp(V[np.unique([c[0] for f in FACES[f"helper-{s}-eye"] for c in f])][:, 1]) / 2
    for f in FACES[f"helper-{s}-eye"]:
        for k, (v, _) in enumerate(f):
            d = (V[v] - c) / R; VT = np.vstack([VT, [EB[0] + EB[2] * (0.5 + 0.48 * d[0]), 1 - EB[1] - EB[2] * (0.5 - 0.48 * d[1])]]); f[k] = (v, len(VT) - 1)
tri = lambda fs: np.array([[f[0], f[i], f[i + 1]] for f in fs for i in range(1, len(f) - 1)])  # (n,3,2): Punkt, Texturpunkt
BT = tri(FACES["body"])
ET = np.concatenate([tri(FACES["helper-l-eye"]), tri(FACES["helper-r-eye"])])
edges = np.concatenate([BT[:, [0, 1], 0], BT[:, [1, 2], 0], BT[:, [2, 0], 0]])
edges = np.concatenate([edges, edges[:, ::-1]])
A = coo_matrix((np.ones(len(edges)), (edges[:, 0], edges[:, 1])), shape=(len(V),) * 2).tocsr()
A.data[:] = 1
deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)


def normals(P, T):
    n = np.zeros_like(P)
    c = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3):
        np.add.at(n, T[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


# Oberlid etwas schließen: Wer in Sonne und Gischt fährt, reißt die Augen nicht auf
for s in "lr":
    d = V[body_v] - EYES[s]; k = 0.10 * smooth(0.0, 0.003, d[:, 1]) * smooth(0.016, 0.007, d[:, 1]) * smooth(0.021, 0.012, np.abs(d[:, 0])) * (d[:, 2] > 0) * (np.linalg.norm(d, axis=1) < 0.026)
    k += -0.04 * smooth(0.0, -0.003, d[:, 1]) * smooth(-0.014, -0.007, d[:, 1]) * smooth(0.021, 0.012, np.abs(d[:, 0])) * (d[:, 2] > 0) * (np.linalg.norm(d, axis=1) < 0.026)
    V[body_v, 1] += d[:, 1] * (np.cos(k) - 1) - d[:, 2] * np.sin(k); V[body_v, 2] += d[:, 1] * np.sin(k) + d[:, 2] * (np.cos(k) - 1)
SKIN = V.copy()
deep = smooth(0, 0.02, suit_depth(SKIN))
crotch = smooth(0.16, 0.05, np.linalg.norm((SKIN - [0, 0.88, 0.04]) * [1.2, 1, 0.8], axis=1))
front = smooth(0.02, 0.07, SKIN[:, 2]) * smooth(0.95, 1.05, SKIN[:, 1]) * smooth(1.45, 1.38, SKIN[:, 1]) * (np.abs(SKIN[:, 0]) < 0.2)
P = SKIN.copy()
for it in range(40):  # der Anzug spannt über kleine Formen
    k = deep * (0.5 * (it < 3) + 0.5 * front * (it < 16) + 0.5 * crotch)
    P += np.clip(k, 0, 0.5)[:, None] * (np.asarray(A @ P) / deg[:, None] - P)
N = normals(P, BT[:, :, 0])
P += N * (0.0045 * smooth(-0.001, 0.004, suit_depth(SKIN)))[:, None]
for s in "lr":  # Augen nicht verschieben
    ids = np.unique([c[0] for f in FACES[f"helper-{s}-eye"] for c in f])
    P[ids] = SKIN[ids]
N = normals(P, np.concatenate([BT, ET])[:, :, 0])

# Verdeckung aus der Nähe: Achseln, Kinn, zwischen den Fingern
near = cKDTree(P[body_v])
AO = np.ones(len(P))
for v in body_v:
    j = body_v[near.query_ball_point(P[v] + N[v] * 0.004, 0.13)]
    d = P[j] - P[v]
    r = np.linalg.norm(d, axis=1) + 1e-6
    c = np.clip((d @ N[v]) / r - 0.12, 0, 1) * (1 - r / 0.13) * (N[j] @ N[v] < 0.5)
    AO[v] = np.exp(-2.6 * c.sum() / max(20, len(j) * 0.35))

# ---------- Texturen ----------
mask = lambda n: np.asarray(Image.open(SRC / f"textures/mpfb_{n}.jpg").convert("L").resize((TEX, TEX), Image.LANCZOS)) / 255.0
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
pos = np.zeros((TEX, TEX, 3)); nor = np.zeros((TEX, TEX, 3)); ao = np.ones((TEX, TEX)); wt = np.zeros((TEX, TEX, NB), np.float32); own = np.zeros((TEX, TEX), np.uint8)
for part, T in ((1, BT), (2, ET)):
    for t in T:
        uv = VT[t[:, 1]] * [TEX, -TEX] + [0, TEX] - 0.5
        a, b = np.maximum(np.floor(uv.min(0)).astype(int) - 1, 0), np.minimum(np.ceil(uv.max(0)).astype(int) + 2, TEX)
        X, Y = np.meshgrid(np.arange(a[0], b[0]), np.arange(a[1], b[1]))
        M = np.array([[uv[0, 0], uv[1, 0], uv[2, 0]], [uv[0, 1], uv[1, 1], uv[2, 1]], [1, 1, 1]])
        if abs(np.linalg.det(M)) < 1e-9:
            continue
        L = np.linalg.solve(M, np.stack([X.ravel(), Y.ravel(), np.ones(X.size)]))
        ok = (L > -0.02).all(0)
        if part == 2:
            ok &= (L.T @ SKIN[t[:, 0]])[:, 2] > EYES['l'][2]  # nur die Vorderseite
        x, y, L = X.ravel()[ok], Y.ravel()[ok], L[:, ok]
        i = t[:, 0]
        pos[y, x] = L.T @ SKIN[i]; nor[y, x] = L.T @ N[i]; ao[y, x] = L.T @ AO[i]; wt[y, x] = L.T @ W[i]; own[y, x] = part


def noise(p, f, o=4):
    """Wertrauschen im Raum, damit an Texturnähten nichts bricht."""
    out, a, tot = np.zeros(len(p)), 1.0, 0.0
    for k in range(o):
        q = p * f + 31.7 * k; i = np.floor(q).astype(np.int64); u = q - i; u = u * u * (3 - 2 * u); s = 0
        for c in range(8):
            d = np.array([c & 1, c >> 1 & 1, c >> 2]); g = i + d
            h = (g[:, 0] * 374761393 + g[:, 1] * 668265263 + g[:, 2] * 2147483647 + k * 97) & 0xFFFFFFFF
            h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
            s = s + ((h ^ (h >> 16)) & 0xFFFF) / 65535 * np.prod(np.where(d, u, 1 - u), 1)
        out += a * s; tot += a; a *= 0.5; f *= 2.1
    return out / tot


yy, xx = np.nonzero(own); p = pos[yy, xx]; n = nor[yy, xx]; q = wt[yy, xx]; part = own[yy, xx]; occ = ao[yy, xx]
col, bump = np.zeros((len(p), 3)), np.full(len(p), 0.5)
mix = lambda c, h, k: c + (np.asarray(h) - c) * np.asarray(k)[:, None]
g = lambda c, r, s=(1, 1, 1): np.exp(-(((p - c) * s / r) ** 2).sum(1))
n1, n2 = noise(p, 22), noise(p, 160, 3)
# Haut
skin = mix(np.tile(rgb("#d39f7e"), (len(p), 1)), rgb("#bb7c5c"), 0.55 * smooth(0.35, 0.75, n1)) * (0.94 + 0.12 * n2)[:, None]
eye = (EYES["l"] * [0, 1, 1] + [0.031, 0, 0]); ax = np.abs(p[:, 0]); pm = np.column_stack([ax, p[:, 1], p[:, 2]])
ge = lambda c, r: np.exp(-(((pm - c) / r) ** 2).sum(1))
nose = np.array([0, eye[1] - 0.035, eye[2] + 0.05]); hot = 0.30 * ge(nose, [0.022, 0.02, 0.03]) + 0.34 * ge([0.045, eye[1] - 0.035, eye[2]], [0.025, 0.02, 0.05])
skin = mix(skin, rgb("#b25f48"), np.clip(hot, 0, 0.7))
skin = mix(skin, rgb("#a4584c"), 0.75 * mask("lips")[yy, xx]); skin = mix(skin, rgb("#dcb39c"), 0.5 * np.maximum(mask("fingernails"), mask("toenails"))[yy, xx])
skin = mix(skin, rgb("#7a4a36"), 0.4 * mask("eyelids")[yy, xx])
hairc = rgb("#3a281c")
beard = smooth(eye[1] - 0.055, eye[1] - 0.075, p[:, 1] - 0.35 * np.maximum(ax - 0.03, 0)) * smooth(1.55, 1.575, p[:, 1]) * smooth(0.03, 0.07, p[:, 2]) * q[:, BI["head"]]
skin = mix(skin, hairc, 0.3 * beard * (0.55 + 0.9 * n2) * (1 - mask("lips")[yy, xx]))
by = eye[1] + 0.0235 + 0.10 * (ax - 0.015) - 3.6 * np.maximum(ax - 0.036, 0) ** 1.5; brow = smooth(0.0058, 0.0015, np.abs(p[:, 1] - by) + 0.0016 * np.sin(p[:, 0] * 2600 + p[:, 1] * 1500 * np.sign(p[:, 0]))) * smooth(0.008, 0.015, ax) * smooth(0.064, 0.05, ax) * (p[:, 2] > 0.08)
skin = mix(skin, hairc, 0.72 * brow * smooth(0.15, 0.55, n2))
lid = smooth(0.0045, 0.001, np.abs(np.hypot((ax - 0.031) * 0.92, p[:, 1] - eye[1] + 0.001) - 0.0142)) * (p[:, 1] > eye[1] - 0.002) * (p[:, 2] > 0.1); skin = mix(skin, rgb("#2c1c16"), 0.22 * lid)  # Wimpernkranz


def scalp(p):
    """Haaransatz: über der Stirn, um die Ohren und bis in den Nacken. Größer als 0 heißt behaart, in m."""
    a = np.abs(p[:, 0]); line = np.interp(p[:, 2], [-0.09, -0.02, 0.025, 0.045, 0.075, 0.11, 0.15], [1.585, 1.60, 1.70, 1.712, 1.735, 1.757, 1.757])
    return np.minimum(p[:, 1] - line - 0.006 * np.sin(a * 90), 0.05) - 0.12 * np.maximum(a - 0.05, 0) * (p[:, 2] > 0.06)


hb = smooth(-0.004, 0.012, scalp(p) + 0.012 * (n2 - 0.5)) * smooth(0.5, 0.9, q[:, BI["head"]] + q[:, BI["neck"]])
skin = mix(skin, hairc * 0.8, 0.9 * hb); bump += 0.10 * (n2 - 0.5) + 0.05 * (noise(p, 420, 2) - 0.5)
skr = 0.56 - 0.16 * mask("lips")[yy, xx] - 0.10 * ge(nose, [0.02, 0.05, 0.03]) + 0.16 * (n1 - 0.5) + 0.2 * hb
# Neopren: schwarz, Rumpf und Oberarme petrol, helle Nähte
sd = suit_depth(p); black, teal, seam = rgb("#15191e"), rgb("#0f6076"), rgb("#7e8b90")
arm = w(q, "uaL", "uaR"); sh = np.array(cube["l-shoulder"]); el = np.array(cube["l-elbow"]); ta = (pm - sh) @ unit(el - sh) / np.linalg.norm(el - sh)
torso = np.where(ax > 0.19, 0, 1) * smooth(0.9, 0.95, p[:, 1])
edge1 = 1.13 + 0.10 * smooth(0.02, 0.16, ax) - p[:, 1]  # Unterkante der Brustfläche
side = ax - 0.112 - 0.10 * smooth(1.18, 1.40, p[:, 1])  # schwarze Flanken, nach oben auslaufend
d_panel = np.where((arm > 0.45) | (ax > 0.2) & (p[:, 1] > 1.36), (ta - 0.62) * 0.26, np.maximum(edge1, side))
in_arm = (ax > 0.17) & (ta > 0.98) | (p[:, 1] < 1.0)
tealk = smooth(0.0012, -0.0012, d_panel) * ~in_arm
suit = mix(np.tile(black, (len(p), 1)), teal, tealk) * (0.88 + 0.24 * n1)[:, None]
line = lambda d, r=0.0022: smooth(r, r * 0.4, np.abs(d))
zz = lambda c: c * 1.0
seams = np.maximum.reduce([line(d_panel) * ~in_arm, line(p[:, 2] + 0.005) * (p[:, 1] < 0.80) * (p[:, 1] > 0.2) * (ax > 0.02), line(p[:, 1] - 0.985 - 0.02 * np.cos(ax * 20)) * (ax < 0.2), line(ta - 1.0, 0.008) * (ax > 0.3)])
seams = seams * (0.55 + 0.45 * (np.sin((p[:, 0] + p[:, 1] * 1.3 + p[:, 2]) * 1400) > 0)); suit = mix(suit, seam, 0.6 * seams)
stripe = smooth(0.0012, 0, np.abs(ta - 0.80) * 0.26 - 0.010) * (ax > 0.2) * (ta < 0.98); suit = mix(suit, rgb("#e2572b"), stripe)
kn = np.array(cube["l-knee"]); pad = smooth(1.0, 0.86, np.sqrt((((pm - kn - [0, 0.0, 0.05]) / [0.062, 0.105, 0.075]) ** 2).sum(1))) * smooth(0, 0.3, n[:, 2])
suit = mix(suit, rgb("#23292f"), 0.9 * pad); hexa = np.abs(np.sin(p[:, 0] * 420) * np.sin(p[:, 1] * 420 + p[:, 0] * 210)); suit *= (1 - 0.25 * pad * (hexa < 0.25))[:, None]
suit = mix(suit, rgb("#0b0d10"), smooth(0.012, 0.009, sd))  # Bund
# Rücken: Reißverschluss mit Abdeckung und Zugband, Brust: Keil in hellerem Petrol
bk = smooth(0.0, -0.02, p[:, 2]) * (p[:, 1] < 1.52); zipk = bk * smooth(0.021, 0.019, ax) * (p[:, 1] > 1.06); suit = mix(suit, rgb("#101418"), 0.95 * zipk); zahn = bk * smooth(0.0045, 0.003, ax) * (p[:, 1] > 1.08); suit = mix(suit, rgb("#59646a") * 1.0, zahn * (0.5 + 0.5 * (np.sin(p[:, 1] * 2200) > 0)))
band = bk * smooth(0.0075, 0.006, np.abs(p[:, 0] - 0.012 - 0.006 * np.sin(p[:, 1] * 24))) * (p[:, 1] > 1.19) * (p[:, 1] < 1.47); suit = mix(suit, rgb("#e2572b"), band)
keil = tealk * (p[:, 2] > 0) * smooth(0.0015, -0.0015, np.abs(p[:, 1] - 1.335 - 0.32 * ax) - 0.022) * (ax < 0.2); suit = mix(suit, rgb("#1f8ea2"), 0.75 * keil)
wade = smooth(0.0015, -0.0015, np.abs(p[:, 1] - 0.235) - 0.007) * (arm < 0.1); suit = mix(suit, rgb("#e2572b"), 0.9 * wade)
# Falten: quer zu Ellbogen, Knie, Taille und Schulter
wr = np.zeros(len(p))
for c, r, ax_, f in ((el, 0.075, unit(el - sh), 330), (kn, 0.10, np.array([0, 1, 0]), 230), (np.array([0.1, 1.03, 0]), 0.10, np.array([0.25, 1, 0]), 190), (sh, 0.10, unit(np.array([1, 0.5, 0])), 210), (np.array([0.11, 0.93, 0.05]), 0.09, unit(np.array([0.5, 1, 0])), 230), (np.array([0.09, 1.12, -0.09]), 0.08, np.array([0.15, 1, 0]), 170), (np.array([0.15, 0.55, -0.06]), 0.09, np.array([0, 1, 0.2]), 260), (np.array([0.15, 0.17, 0.03]), 0.075, np.array([0, 1, 0]), 300), (np.array([0.16, 1.33, 0.0]), 0.08, unit(np.array([1, 0.9, 0])), 220), (h_ := np.array(cube["l-hand"]) * 0.75 + el * 0.25, 0.07, unit(h_ - el), 300)):
    s = (pm - c) @ ax_ + 0.006 * (noise(p, 26, 2) - 0.5); wr += (0.75 + 0.5 * noise(p, 17, 1)) * np.exp(-(((pm - c) / r) ** 2).sum(1)) * np.sin(s * f + 9 * noise(p, 14, 2))
fa = np.clip(wr, -1.2, 1.2); fa = np.sign(fa) * np.abs(fa) ** 0.8; suit *= (1 + 0.07 * np.clip(fa, -1, 1))[:, None]  # in den Tälern liegt Schatten
sb = 0.5 + 0.24 * fa * (1 - 0.45 * tealk) + 0.05 * (noise(p, 60, 2) - 0.5) + 0.035 * (noise(p, 520, 1) - 0.5) - 0.12 * seams + 0.10 * pad * (hexa > 0.25) + 0.14 * smooth(0.012, 0.009, sd) + 0.10 * zipk * smooth(0.016, 0.019, ax) + 0.08 * zahn + 0.08 * band
nass = smooth(0.52, 0.66, noise(p, 9, 3) + 0.10 * smooth(1.0, 0.4, p[:, 1]))  # nasse Stellen glänzen, trockenes Gewebe ist matt
sur = mix(np.full((len(p), 1), 0.74) + 0.10 * (n2[:, None] - 0.5), [0.50], tealk)[:, 0]; sur = sur + (0.34 - sur) * 0.75 * nass; sur = np.where(pad > 0.5, 0.82, sur); sur += 0.08 * np.clip(-fa, 0, 1)
ks = smooth(-0.0008, 0.0008, sd); c = skin + (suit - skin) * ks[:, None]; b = bump + (sb - bump) * ks; ro = skr + (sur - skr) * ks
c *= (0.45 + 0.55 * occ)[:, None]
# Augen
for s in "lr":
    m = (part == 2) & (np.sign(p[:, 0]) == (1 if s == "l" else -1)); d = p[m] - EYES[s]; d /= np.linalg.norm(d, axis=1, keepdims=True); a = np.arccos(np.clip(d @ unit(np.array([0, -0.03, 1])), -1, 1))
    e = np.tile(rgb("#c9c0b8"), (m.sum(), 1)) * (1 - 0.5 * smooth(0.0, 0.55, d[:, 1]))[:, None]; k = smooth(0.50, 0.46, a)[:, None]; e += (rgb("#4d6b70") * (0.7 + 0.5 * smooth(0.2, 0.42, a))[:, None] - e) * k; e *= 1 - 0.95 * smooth(0.21, 0.18, a)[:, None]; e *= (1 - 0.6 * smooth(0.05, 0.0, np.abs(a - 0.48)))[:, None]; c[m] = e; b[m] = 0.5; ro[m] = 0.18


def save(name, val, base, q):
    im = np.zeros((TEX, TEX) + val.shape[1:]); im[yy, xx] = val
    i = distance_transform_edt(own == 0, return_distances=False, return_indices=True); im = im[i[0], i[1]]  # Ränder auffüllen
    Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(OUT / name, quality=q, optimize=True, subsampling=base)


OUT.mkdir(exist_ok=True); save("rider.jpg", c, 2, 87); save("rider-bump.jpg", np.column_stack([b, ro, 0.5 * (b + ro)]), 0, 80)

# ---------- Haare: mehrere dünne Lagen, nach hinten gestrichen ----------
LAYERS = 9
hv = np.where(W[:, BI["head"]] + W[:, BI["neck"]] > 0.6, scalp(SKIN), -1)
# Ohren aussparen
ear = np.exp(-(((np.column_stack([np.abs(SKIN[:, 0]), SKIN[:, 1], SKIN[:, 2]]) - [0.088, 1.672, 0.035]) / [0.025, 0.035, 0.03]) ** 2).sum(1)) > 0.45
use = (hv > -0.03) & ~ear & np.isin(np.arange(len(V)), body_v)
HT = BT[use[BT[:, :, 0]].all(1)][:, :, 0]
hid, HT = np.unique(HT, return_inverse=True); HT = HT.reshape(-1, 3)
hp, hl = SKIN[hid], np.clip((hv[hid] + 0.030) / 0.075, 0, 1); hn = normals(SKIN, BT[:, :, 0])[hid]
back = np.array([0, -0.12, -1.0]) - hn * (hn @ np.array([0, -0.12, -1.0]))[:, None]
HP, HU, HI, HW = [], [], [], []
for l in range(LAYERS):
    t = l / (LAYERS - 1); ln = smooth(0.4, 0.95, hl); h = 0.001 + (0.008 + 0.014 * smooth(1.70, 1.79, hp[:, 1])) * ln
    lump = noise(hp, 30, 2) - 0.5
    HP.append(hp + hn * (h * t * (1 + 0.7 * lump))[:, None] + back * ((0.010 + 0.016 * smooth(1.70, 1.79, hp[:, 1])) * t * t * ln)[:, None]); HI.append(HT + l * len(hid)); HW.append(W[hid])
    HU.append(np.column_stack([hp[:, 0] * 5 + 0.5, (hp[:, 2] * 0.8 + (1.8 - hp[:, 1]) * 0.6) * 1.6]))
HP, HU, HI, HW = map(np.concatenate, (HP, HU, HI, HW)); HA = np.repeat(np.arange(LAYERS) / (LAYERS - 1), len(hid)); HK = np.tile(hl, LAYERS)

# ---------- Trapez: Ring um die Taille, vorn Bügel und Haken ----------
tv = body_v[(w(W, "pelvis", "spine", "chest", "thL", "thR")[body_v] > 0.7) & (P[body_v, 1] > 0.93) & (P[body_v, 1] < 1.32)]; cy = np.array([0, 0.0])
th = np.arctan2(P[tv, 0], P[tv, 2]); rad = np.hypot(P[tv, 0], P[tv, 2])
TT = cKDTree(np.concatenate([np.column_stack([th + o, P[tv, 1] * 6]) for o in (-2 * np.pi, 0, 2 * np.pi)])); tr3, ti3 = np.tile(rad, 3), np.tile(tv, 3)
nu, nw = 56, 12; GP, GW, GC, GI = [], [], [], []
for i in range(nu):
    a = i / nu * 2 * np.pi; f = np.cos(a); y0, y1 = 1.015 + 0.012 * f, 1.125 - 0.055 * f  # hinten hoch, vorn schmal
    for j in range(nw):
        v = j / (nw - 1); y = y0 + (y1 - y0) * np.clip((v - 0.08) / 0.84, 0, 1); d, k = TT.query([a if a <= np.pi else a - 2 * np.pi, y * 6], 8); ww = 1 / (d + 0.02) ** 2; ww /= ww.sum()
        off = 0.002 if j in (0, nw - 1) else 0.015 + 0.010 * np.sin(np.pi * v) + 0.009 * smooth(0.1, 0.8, -f)
        R = (tr3[k] * ww).sum() + off; GP.append([np.sin(a) * R, y, np.cos(a) * R]); GW.append((W[ti3[k]] * ww[:, None]).sum(0))
        trim = j in (1, 2, nw - 3, nw - 2); GC.append(rgb("#e2572b") * 0.9 if (trim and -f > 0.1) else rgb("#1d2329") * (1.25 if (j % 3 == 0) else 1))
GP = np.array(GP).reshape(nu, nw, 3)
for _ in range(3):
    GP = 0.5 * GP + 0.25 * (np.roll(GP, 1, 0) + np.roll(GP, -1, 0))
GP = list(GP.reshape(-1, 3))
for i in range(nu):
    for j in range(nw - 1):
        a, b_ = i * nw + j, (i + 1) % nu * nw + j; GI += [[a, b_, b_ + 1], [a, b_ + 1, a + 1]]


def tube(pts, r, colr, m=8, flat=1.0):
    pts = np.array(pts); s = len(GP)
    for i, c0 in enumerate(pts):
        d = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]); u = unit(np.cross(d, [0.01, 1, 0.02]) if abs(d[1]) < 0.9 else np.cross(d, [1, 0, 0])); z = np.cross(d, u)
        for k in range(m):
            t = k / m * 2 * np.pi; GP.append(c0 + (u * np.cos(t) + z * np.sin(t) * flat) * r); x = np.zeros(NB); x[BI["spine"]] = x[BI["pelvis"]] = 0.5; GW.append(x); GC.append(colr)
    for i in range(len(pts) - 1):
        for k in range(m):
            a, b_, c1, d1 = s + i * m + k, s + i * m + (k + 1) % m, s + (i + 1) * m + k, s + (i + 1) * m + (k + 1) % m; GI.extend([[a, c1, b_], [b_, c1, d1]])


fz = max(x[2] for x in GP) + 0.006; steel = rgb("#aab2b6"); y = 1.045
tube([[-0.135, y, fz - 0.045], [-0.09, y, fz - 0.012], [-0.03, y, fz + 0.004], [0.03, y, fz + 0.004], [0.09, y, fz - 0.012], [0.135, y, fz - 0.045]], 0.008, steel, 8, 2.6)
HOOK = np.array([0, y - 0.012, fz + 0.034])
tube([[0, y + 0.02, fz + 0.004], [0, y + 0.0, fz + 0.02], [0, y - 0.02, fz + 0.026], [0, y - 0.034, fz + 0.036], [0, y - 0.030, fz + 0.05], [0, y - 0.008, fz + 0.054]], 0.0055, steel)
by_ = min(x[2] for x in GP) - 0.004; web = rgb("#2a3138")
tube([[-0.07, 1.075, by_ + 0.012], [-0.045, 1.07, by_ - 0.012], [0.045, 1.07, by_ - 0.012], [0.07, 1.075, by_ + 0.012]], 0.0065, web, 6, 2.2)  # Griffschlaufe hinten
for q_ in (-1, 1):  # Gurte vom Bügel zur Seite, mit Schnalle
    tube([[q_ * 0.125, y + 0.012, fz - 0.040], [q_ * 0.15, y + 0.018, fz - 0.075], [q_ * 0.168, y + 0.024, fz - 0.115]], 0.0055, web, 6, 2.6); tube([[q_ * 0.139, y + 0.014, fz - 0.052], [q_ * 0.150, y + 0.018, fz - 0.070]], 0.008, steel, 6, 2.6)
GP, GW, GC, GI = map(np.array, (GP, GW, GC, GI))

# ---------- Prallschutzweste: Schale über dem Rumpf, der Rand wird im Shader nach len geschnitten ----------
def weste(p):
    """Abstand zum Rand in m, positiv heißt innerhalb."""
    a = np.abs(p[:, 0]); hals = 0.086 - np.hypot(a, (p[:, 2] - 0.01) * 0.9) ; ob = 1.47 - 0.10 * smooth(0.02, 0.10, p[:, 2]) * smooth(0.10, 0.03, a) - p[:, 1]
    arm_ = np.hypot(p[:, 0] * np.sign(p[:, 0]) - 0.228, (p[:, 1] - 1.40) * 0.70) - 0.090
    return np.minimum.reduce([p[:, 1] - 1.135, np.maximum(ob, -hals), arm_, 0.215 - a])


wd = np.where((w(W, "uaL", "uaR") < 0.85) & (w(W, "head") < 0.05) & (P[:, 1] < 1.53), weste(P), -1); vu = wd > -0.02; VT3 = BT[(vu[BT[:, :, 0]].all(1)) & (P[BT[:, :, 0], 1] > 1.10).all(1)][:, :, 0]
vid, VT3 = np.unique(VT3, return_inverse=True); VT3 = VT3.reshape(-1, 3); QP = P.copy()
for _ in range(6):
    QP = QP + 0.5 * (np.asarray(A @ QP) / deg[:, None] - QP)  # glatter als der Anzug
VN = normals(P, BT[:, :, 0]); VP = np.where((((QP - P) * VN).sum(1) > 0)[:, None], QP, P)[vid] + VN[vid] * (0.003 + 0.017 * smooth(0, 0.022, wd[vid]))[:, None]
kd, frei, mitte = cKDTree(VP), np.ones(len(VP), bool), []  # gröberes Netz: ein Punkt je rund 2 cm
for i in range(len(VP)):
    if frei[i]:
        mitte.append(i); frei[kd.query_ball_point(VP[i], 0.0185)] = False
zu = cKDTree(VP[mitte] + VN[vid][mitte] * 0.02).query(VP + VN[vid] * 0.02)[1]; mw = lambda a: np.stack([np.bincount(zu, a[:, k], len(mitte)) for k in range(a.shape[1])], 1) / np.bincount(zu, minlength=len(mitte))[:, None]
VP, VW, VD, VT3 = mw(VP), mw(W[vid]), mw(wd[vid][:, None])[:, 0], zu[VT3]; VT3 = VT3[(VT3[:, 0] != VT3[:, 1]) & (VT3[:, 1] != VT3[:, 2]) & (VT3[:, 2] != VT3[:, 0])]; VT3 = VT3[np.unique(np.sort(VT3, 1), axis=0, return_index=True)[1]]

# ---------- Schreiben ----------
AX = {}
for s, S in (("l", "L"), ("r", "R")):
    f = lambda a, b: cube[f"{s}-finger-{a}-{b}"]
    hd = unit(JOINT[BI["fin" + S]] - JOINT[BI["hand" + S]]); kn_ = f(2, 1) - f(5, 1); kn_ = unit(kn_ - hd * (kn_ @ hd)); pl = f(3, 4) - f(3, 1); pl = unit(pl - hd * (pl @ hd) - kn_ * (pl @ kn_)); ft = (cube[f"{s}-foot-2"] - cube[f"{s}-ankle"]) * [1, 0, 1]
    AX[S] = {"knuckle": kn_.round(4).tolist(), "palm": pl.round(4).tolist(), "toe": unit(ft).round(4).tolist(), "thumb": unit(f(1, 3) - f(1, 1)).round(4).tolist()}
key, idx, order = {}, [], []
for t in np.concatenate([BT, ET]).reshape(-1, 2):
    k = (int(t[0]), int(t[1]))
    if k not in key:
        key[k] = len(order); order.append(k)
    idx.append(key[k])
order = np.array(order); blob, head = bytearray(), {"joints": {b[0]: JOINT[i].round(4).tolist() for i, b in enumerate(BONES)}, "hook": HOOK.round(4).tolist(), "axes": AX, "parts": {}}


def put(a):
    while len(blob) % 4:
        blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, int(a.size)]


def part_out(name, pos_, nor_, wei, ind, **more):
    i4 = np.argsort(-wei, 1)[:, :4]; w4 = np.take_along_axis(wei, i4, 1); w4 = w4 / w4.sum(1, keepdims=True); wb = np.floor(w4 * 255).astype(int); wb[:, 0] += 255 - wb.sum(1)
    assert len(pos_) < 65536
    head["parts"][name] = {"pos": put(np.round(pos_ / 2 * 32767).astype("<i2")), "nor": put(np.round(nor_ * 127).astype("i1")), "si": put(i4.astype("u1")), "sw": put(wb.astype("u1")), "ix": put(ind.astype("<u2")), **{k: put(v) for k, v in more.items()}}
    print(f"{name}: {len(pos_)} Punkte, {len(ind) // 3} Dreiecke")


vi = order[:, 0]
part_out("body", P[vi], N[vi], W[vi], np.array(idx), uv=np.round(np.column_stack([VT[order[:, 1], 0], VT[order[:, 1], 1]]).clip(0, 1) * 65535).astype("<u2"))
part_out("hair", HP, normals(HP, HI), HW, HI.ravel(), uv=np.round((HU % 4) / 4 * 65535).astype("<u2"), lay=np.round(HA * 255).astype("u1"), len=np.round(HK * 255).astype("u1"))
part_out("harness", GP, normals(GP, GI), GW, GI.ravel(), col=np.round(GC ** 2.2 * 255).astype("u1"))
part_out("vest", VP, normals(VP, VT3), VW, VT3.ravel(), len=np.round(np.clip(VD / 0.04 * 0.5 + 0.5, 0, 1) * 255).astype("u1"))
js = json.dumps(head, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
(OUT / "rider.bin").write_bytes(np.array([len(js)], "<u4").tobytes() + js + bytes(blob))
print({f.name: f.stat().st_size for f in OUT.iterdir()})

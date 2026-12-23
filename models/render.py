#!/usr/bin/env python3
"""Render OBJ+MTL models into pixel-art sprite sheets and write src/models.js.

Pure Python + numpy + Pillow. Software z-buffer, orthographic, rendered at 3x
and reduced by taking the most frequent opaque colour of each 3x3 cell.
Flat face normals, light fixed in world space after yaw, 4 shading bands
(5 for the material `gold`), 1px dark outline. MTL Kd values are linear RGB
(as written from the sculta GLB export) and are converted to sRGB here.
"""
import base64
import math
import os
from collections import Counter

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC_JS = os.path.join(HERE, '..', 'src', 'models.js')
SS = 3                                   # supersampling factor
OUTLINE = (0x14, 0x10, 0x0c)
GOLD_TOP = (0xff, 0xf3, 0xb8)
LIGHT = np.array([-0.5, -0.6, 0.75])
LIGHT = LIGHT / np.linalg.norm(LIGHT)


def linear_to_srgb(c):
    c = min(max(float(c), 0.0), 1.0)
    s = 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    return int(round(s * 255))


def load_mtl(path):
    colours, cur = {}, None
    with open(path, encoding='utf-8') as fh:
        for raw in fh:
            p = raw.split()
            if not p or p[0].startswith('#'):
                continue
            if p[0] == 'newmtl':
                cur = p[1]
            elif p[0] == 'Kd' and cur is not None:
                colours[cur] = tuple(linear_to_srgb(v) for v in p[1:4])
    return colours


def load_obj(path):
    base = os.path.dirname(os.path.abspath(path))
    verts, faces, face_mat, colours = [], [], [], {}
    mat = None
    with open(path, encoding='utf-8') as fh:
        for raw in fh:
            p = raw.split()
            if not p or p[0].startswith('#'):
                continue
            if p[0] == 'v':
                verts.append([float(x) for x in p[1:4]])
            elif p[0] == 'mtllib':
                colours.update(load_mtl(os.path.join(base, p[1])))
            elif p[0] == 'usemtl':
                mat = p[1]
            elif p[0] == 'f':
                idx = []
                for tok in p[1:]:
                    k = int(tok.split('/')[0])
                    idx.append(k - 1 if k > 0 else len(verts) + k)
                for i in range(1, len(idx) - 1):      # fan triangulation
                    faces.append((idx[0], idx[i], idx[i + 1]))
                    face_mat.append(mat)
    V = np.asarray(verts, dtype=float)
    F = np.asarray(faces, dtype=int)
    cols = np.array([colours.get(m, (200, 200, 200)) for m in face_mat], dtype=float)
    gold = np.array([m == 'gold' for m in face_mat], dtype=bool)
    return V, F, cols, gold


def pose(V, yaw_deg, elev_deg):
    """Yaw about Z, then project from the south at elevation E.
    Returns yawed world coords W and screen coords S = (sx, sy, depth)."""
    a = math.radians(yaw_deg)
    c, s = math.cos(a), math.sin(a)
    x = V[:, 0] * c - V[:, 1] * s
    y = V[:, 0] * s + V[:, 1] * c
    z = V[:, 2]
    e = math.radians(elev_deg)
    W = np.stack([x, y, z], axis=1)
    S = np.stack([x,
                  y * math.sin(e) + z * math.cos(e),   # screen up
                  -y * math.cos(e) + z * math.sin(e)],  # depth, bigger = nearer
                 axis=1)
    return W, S


def face_shading(W, F, cols, gold, elev_deg):
    a, b, c = W[F[:, 0]], W[F[:, 1]], W[F[:, 2]]
    n = np.cross(b - a, c - a)
    ln = np.linalg.norm(n, axis=1)
    ln[ln == 0] = 1.0
    n = n / ln[:, None]
    e = math.radians(elev_deg)
    view = np.array([0.0, -math.cos(e), math.sin(e)])   # towards the camera
    n[(n @ view) < 0] *= -1                             # flat, camera-facing normals
    lam = n @ LIGHT
    f = np.where(lam > 0.8, 1.15,
                 np.where(lam > 0.45, 1.0,
                          np.where(lam > 0.15, 0.8, 0.6)))
    rgb = np.clip(np.round(cols * f[:, None]), 0, 255).astype(int)
    rgb[gold & (lam > 0.93)] = GOLD_TOP
    return rgb


def rasterize(S, F, rgb, W, H, cx, cy, scale):
    px = (S[:, 0] - cx) * scale + W / 2.0
    py = H / 2.0 - (S[:, 1] - cy) * scale
    depth = S[:, 2]
    col = np.zeros((H, W, 3), dtype=np.uint8)
    hit = np.zeros((H, W), dtype=bool)
    zb = np.full((H, W), -np.inf)
    for t in range(len(F)):
        i0, i1, i2 = F[t]
        x0, y0, x1, y1, x2, y2 = px[i0], py[i0], px[i1], py[i1], px[i2], py[i2]
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12:
            continue
        xa = max(0, int(math.floor(min(x0, x1, x2))))
        xb = min(W - 1, int(math.ceil(max(x0, x1, x2))))
        ya = max(0, int(math.floor(min(y0, y1, y2))))
        yb = min(H - 1, int(math.ceil(max(y0, y1, y2))))
        if xa > xb or ya > yb:
            continue
        X, Y = np.meshgrid(np.arange(xa, xb + 1) + 0.5, np.arange(ya, yb + 1) + 0.5)
        w0 = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / den
        w1 = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / den
        w2 = 1.0 - w0 - w1
        ins = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        if not ins.any():
            continue
        d = w0 * depth[i0] + w1 * depth[i1] + w2 * depth[i2]
        zsub = zb[ya:yb + 1, xa:xb + 1]
        upd = ins & (d > zsub)
        if not upd.any():
            continue
        zsub[upd] = d[upd]
        col[ya:yb + 1, xa:xb + 1][upd] = rgb[t]
        hit[ya:yb + 1, xa:xb + 1][upd] = True
    return col, hit


def reduce_cells(col, hit, W0, H0):
    """Each 3x3 cell: opaque if >=5 opaque samples, colour = most frequent opaque colour."""
    code = ((col[..., 0].astype(np.int32) << 16) | (col[..., 1].astype(np.int32) << 8)
            | col[..., 2].astype(np.int32))
    code = code.reshape(H0, SS, W0, SS).transpose(0, 2, 1, 3).reshape(H0, W0, SS * SS)
    hitc = hit.reshape(H0, SS, W0, SS).transpose(0, 2, 1, 3).reshape(H0, W0, SS * SS)
    out = np.zeros((H0, W0, 4), dtype=np.uint8)
    for j in range(H0):
        for i in range(W0):
            h = hitc[j, i]
            if h.sum() < 5:
                continue
            c = Counter(code[j, i][h].tolist()).most_common(1)[0][0]
            out[j, i] = ((c >> 16) & 255, (c >> 8) & 255, c & 255, 255)
    return out


def add_outline(rgba):
    a = rgba[..., 3] == 255
    p = np.pad(a, 1)
    near = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    edge = near & ~a
    rgba[edge] = (*OUTLINE, 255)
    return rgba


def save_indexed(rgba, path):
    """Palette-quantise without dithering; alpha stays 0 or 255 (transparency index 255)."""
    rgb = Image.fromarray(np.ascontiguousarray(rgba[..., :3]), 'RGB')
    q = rgb.quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    idx = np.array(q, dtype=np.uint8)
    idx[rgba[..., 3] == 0] = 255
    pal = list(q.getpalette() or [])
    pal = (pal + [0] * 768)[:768]
    pal[765:768] = [0, 0, 0]
    img = Image.fromarray(idx, 'P')
    img.putpalette(pal)
    img.save(path, transparency=255, optimize=True)


def frame_fit(poses, W0, H0):
    allS = np.concatenate(poses)
    mn = allS[:, :2].min(axis=0)
    mx = allS[:, :2].max(axis=0)
    span = mx - mn
    scale = min((W0 - 4) / span[0], (H0 - 4) / span[1])
    cx, cy = (mn + mx) / 2.0
    return cx, cy, scale


def render_sheet(obj_path, W0, H0, yaws, elev_deg):
    V, F, cols, gold = load_obj(obj_path)
    poses = [pose(V, y, elev_deg)[1] for y in yaws]
    cx, cy, scale = frame_fit(poses, W0, H0)
    frames = []
    for y in yaws:
        W, S = pose(V, y, elev_deg)
        rgb = face_shading(W, F, cols, gold, elev_deg)
        col, hit = rasterize(S, F, rgb, W0 * SS, H0 * SS, cx, cy, scale * SS)
        frames.append(add_outline(reduce_cells(col, hit, W0, H0)))
    print(f'{os.path.basename(obj_path)}: {len(yaws)} frame(s) {W0}x{H0}, scale {scale:.3f} px/unit')
    return np.concatenate(frames, axis=1)


def write_models_js(trophy_png, stadium_png):
    def uri(path):
        with open(path, 'rb') as fh:
            return 'data:image/png;base64,' + base64.b64encode(fh.read()).decode('ascii')
    js = (
        "'use strict';\n"
        "const MODELS = { trophy: { w: 72, h: 84, n: 16, img: new Image() }, "
        "stadium: { w: 148, h: 92, n: 1, img: new Image() } };\n"
        f"MODELS.trophy.img.src = '{uri(trophy_png)}';\n"
        f"MODELS.stadium.img.src = '{uri(stadium_png)}';\n"
        "function drawModel(ctx, name, x, y, frame) {\n"
        "  const m = MODELS[name];\n"
        "  if (!m.img.complete || m.img.naturalWidth === 0) return;\n"
        "  const f = ((Math.floor(frame) % m.n) + m.n) % m.n;\n"
        "  ctx.drawImage(m.img, f * m.w, 0, m.w, m.h, Math.round(x), Math.round(y), m.w, m.h);\n"
        "}\n"
    )
    os.makedirs(os.path.dirname(SRC_JS), exist_ok=True)
    with open(SRC_JS, 'w', encoding='utf-8') as fh:
        fh.write(js)
    print('wrote', os.path.normpath(SRC_JS))


if __name__ == '__main__':
    trophy_png = os.path.join(HERE, 'trophy.png')
    stadium_png = os.path.join(HERE, 'stadium.png')
    trophy = render_sheet(os.path.join(HERE, 'trophy.obj'), 72, 84,
                          [i * 360.0 / 16 for i in range(16)], 12)
    save_indexed(trophy, trophy_png)
    stadium = render_sheet(os.path.join(HERE, "stadium.obj"), 148, 92, [32.0], 36)
    save_indexed(stadium, stadium_png)
    write_models_js(trophy_png, stadium_png)
    for p in (trophy_png, stadium_png):
        print(p, os.path.getsize(p), 'bytes')

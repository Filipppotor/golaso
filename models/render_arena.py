#!/usr/bin/env python3
"""In-match arena layers, goal and ball sprites in the game's own projection.

Imports helpers from render.py (not modified). Sculta's OBJ carries no material
references, so NAME.mtl is written from the GLB colours and usemtl lines are added,
as render.py's inputs expect. Writes arena_base/top/shadow/goal/ball PNGs,
arena_preview.png and src/arena.js.
"""
import base64
import json
import math
import os
import re
import struct

import numpy as np
from PIL import Image

import render  # helpers only: linear_to_srgb, load_mtl, save_indexed, reduce_cells

HERE = os.path.dirname(os.path.abspath(__file__))
SRC_JS = os.path.join(HERE, '..', 'src', 'arena.js')
CX, CY = 1100.0, 640.0                  # game projection origin (canvas px)
CW, CH = 2200, 1000                     # arena canvas
SS_LAYER = 2                            # arena layers and shadow
LIGHT = np.array([-0.5, -0.45, 0.74])
LIGHT = LIGHT / np.linalg.norm(LIGHT)   # from the west-south above (Sculta world)
VIEW = np.array([0.0, -0.87, 0.5])      # towards the viewer (Sculta world)
VIEW = VIEW / np.linalg.norm(VIEW)
BALL_OUTLINE = (0x1C, 0x26, 0x20)
GOAL_ANCHOR_PT = (52.5, 0.0, 0.0)


# ---------------------------------------------------------------- materials
def prepare_obj(name):
    """Write NAME.mtl (linear Kd from the GLB materials) and add mtllib/usemtl to NAME.obj.
    The part -> material map is read from NAME.sculta, since the GLB merges parts that share a material."""
    glb = open(os.path.join(HERE, name + '.glb'), 'rb').read()
    clen = struct.unpack('<I', glb[12:16])[0]
    j = json.loads(glb[20:20 + clen])
    colour = {m['name']: m['pbrMetallicRoughness']['baseColorFactor'][:3] for m in j['materials']}
    part_mat = {}
    for line in open(os.path.join(HERE, name + '.sculta')):
        if ' = ' not in line:
            continue
        mats = re.findall(r'mat\("([^"]+)"', line)
        if mats:
            part_mat[line.split(' = ', 1)[0].strip()] = mats[-1]
    with open(os.path.join(HERE, name + '.mtl'), 'w') as fh:
        fh.write('# Colours from the sculta GLB export (linear RGB)\n')
        for mn in sorted(colour):
            r, g, b = colour[mn]
            fh.write(f'newmtl {mn}\nKd {r:.6f} {g:.6f} {b:.6f}\nKa 0 0 0\nKs 0 0 0\nd 1\nillum 1\n\n')
    obj_path = os.path.join(HERE, name + '.obj')
    lines = [l for l in open(obj_path).read().splitlines()
             if not l.startswith(('mtllib', 'usemtl'))]
    out = [f'mtllib {name}.mtl']
    for line in lines:
        out.append(line)
        if line.startswith('o '):
            obj = line[2:].strip()
            out.append(f'usemtl {part_mat[obj]}')
    with open(obj_path, 'w') as fh:
        fh.write('\n'.join(out) + '\n')


def read_obj(name):
    """Return vertices (N,3) and, per object, (faces (M,3), sRGB colour per face)."""
    colours = render.load_mtl(os.path.join(HERE, name + '.mtl'))
    verts, objs, cur, mat = [], {}, None, None
    for raw in open(os.path.join(HERE, name + '.obj')):
        p = raw.split()
        if not p or p[0].startswith('#'):
            continue
        if p[0] == 'v':
            verts.append([float(x) for x in p[1:4]])
        elif p[0] == 'o':
            cur = p[1]
            objs.setdefault(cur, {'f': [], 'c': []})
        elif p[0] == 'usemtl':
            mat = p[1]
        elif p[0] == 'f':
            idx = [int(t.split('/')[0]) - 1 for t in p[1:]]
            for i in range(1, len(idx) - 1):
                objs[cur]['f'].append((idx[0], idx[i], idx[i + 1]))
                objs[cur]['c'].append(colours[mat])
    return np.asarray(verts, float), objs


def gather(objs, keep):
    F, C = [], []
    for name, o in objs.items():
        if keep(name) and o['f']:
            F.append(np.asarray(o['f'], int))
            C.append(np.asarray(o['c'], float))
    return np.concatenate(F), np.concatenate(C)


# ---------------------------------------------------------------- projection and shading
def game_xy(Vw):
    """Game projection on Sculta world coords: yg = -y. Returns (sx, sy, depth)."""
    x, yg, z = Vw[:, 0], -Vw[:, 1], Vw[:, 2]
    sx = CX + x * 14 * (1 + 0.0046 * yg)
    sy = CY + yg * 7.6 - z * 14
    dep = yg * 0.87 + z * 0.5
    return np.stack([sx, sy, dep], axis=1)


def shade(Vw, F, rgb, view):
    a, b, c = Vw[F[:, 0]], Vw[F[:, 1]], Vw[F[:, 2]]
    n = np.cross(b - a, c - a)
    ln = np.linalg.norm(n, axis=1)
    ln[ln == 0] = 1.0
    n = n / ln[:, None]
    n[(n @ view) < 0] *= -1
    lam = n @ LIGHT
    f = np.where(lam > 0.8, 1.15, np.where(lam > 0.45, 1.0, np.where(lam > 0.15, 0.8, 0.6)))
    return np.clip(np.round(rgb * f[:, None]), 0, 255).astype(int)


# ---------------------------------------------------------------- rasteriser
def raster(P, F, rgb, W, H):
    """P: (N,3) pixel x, pixel y, depth in supersampled units. rgb None = coverage only."""
    hit = np.zeros((H, W), dtype=bool)
    col = np.zeros((H, W, 3), dtype=np.uint8) if rgb is not None else None
    zb = np.full((H, W), -np.inf)
    for t in range(len(F)):
        i0, i1, i2 = F[t]
        x0, y0, x1, y1, x2, y2 = P[i0, 0], P[i0, 1], P[i1, 0], P[i1, 1], P[i2, 0], P[i2, 1]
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
        if rgb is None:
            hit[ya:yb + 1, xa:xb + 1] |= ins
            continue
        d = w0 * P[i0, 2] + w1 * P[i1, 2] + w2 * P[i2, 2]
        zsub = zb[ya:yb + 1, xa:xb + 1]
        upd = ins & (d > zsub)
        if not upd.any():
            continue
        zsub[upd] = d[upd]
        col[ya:yb + 1, xa:xb + 1][upd] = rgb[t]
        hit[ya:yb + 1, xa:xb + 1][upd] = True
    return col, hit


def reduce_layer(col, hit, W0, H0, ss):
    """Opaque if >=2 of the ss*ss samples; colour = first opaque sample."""
    code = ((col[..., 0].astype(np.int32) << 16) | (col[..., 1].astype(np.int32) << 8)
            | col[..., 2].astype(np.int32))
    code = code.reshape(H0, ss, W0, ss).transpose(0, 2, 1, 3).reshape(H0, W0, ss * ss)
    h = hit.reshape(H0, ss, W0, ss).transpose(0, 2, 1, 3).reshape(H0, W0, ss * ss)
    cnt = h.sum(-1)
    first = h.argmax(-1)
    c = np.take_along_axis(code, first[..., None], -1)[..., 0]
    out = np.zeros((H0, W0, 4), dtype=np.uint8)
    ok = cnt >= 2
    out[ok, 0] = (c[ok] >> 16) & 255
    out[ok, 1] = (c[ok] >> 8) & 255
    out[ok, 2] = c[ok] & 255
    out[ok, 3] = 255
    return out


def layer_triangles(V, objs, keep):
    F, C = gather(objs, keep)
    Vw = V
    rgb = shade(Vw, F, C, VIEW)
    return Vw, F, rgb


def render_layer(V, objs, keep):
    Vw, F, rgb = layer_triangles(V, objs, keep)
    P = game_xy(Vw) * np.array([SS_LAYER, SS_LAYER, 1.0])
    col, hit = raster(P, F, rgb, CW * SS_LAYER, CH * SS_LAYER)
    return reduce_layer(col, hit, CW, CH, SS_LAYER)


def render_shadow(V, objs, base_alpha):
    """Every base+top triangle projected to the ground along the sun; kept only off the base."""
    F, _ = gather(objs, lambda n: True)
    x, yg, z = V[:, 0], -V[:, 1], V[:, 2]
    Vg = np.stack([x + 0.42 * z, -(yg + 0.5 * z), np.zeros_like(z)], axis=1)
    P = game_xy(Vg) * np.array([SS_LAYER, SS_LAYER, 1.0])
    _, cover = raster(P, F, None, CW * SS_LAYER, CH * SS_LAYER)
    h = cover.reshape(CH, SS_LAYER, CW, SS_LAYER).transpose(0, 2, 1, 3).reshape(CH, CW, -1)
    shadow = (h.sum(-1) >= 2) & (base_alpha[..., 3] == 0)
    return shadow


def save_shadow(mask, path):
    """Black, alpha 70 of 255: palette index 0 has alpha 70, index 1 is fully transparent."""
    idx = np.where(mask, 0, 1).astype(np.uint8)
    img = Image.fromarray(idx, 'P')
    img.putpalette([0, 0, 0, 0, 0, 0] + [0] * (768 - 6))
    img.save(path, transparency=bytes([70, 0]), optimize=True)


def save_rgba_png(rgba, path):
    render.save_indexed(rgba, path)


# ---------------------------------------------------------------- goal and ball
def render_goal(name):
    V, objs = read_obj(name)
    V = V + np.array(GOAL_ANCHOR_PT)                       # world x = 52.5 + local x
    P = game_xy(V)
    F, C = gather(objs, lambda n: True)
    rgb = shade(V, F, C, VIEW)
    minx, miny = math.floor(P[:, 0].min()) - 2, math.floor(P[:, 1].min()) - 2
    W0, H0 = 64, 100
    assert P[:, 0].max() - minx < W0 and P[:, 1].max() - miny < H0, 'goal does not fit 64x100'
    ss = render.SS
    Pw = (P - np.array([minx, miny, 0.0])) * np.array([ss, ss, 1.0])
    col, hit = raster(Pw, F, rgb, W0 * ss, H0 * ss)
    img = render.reduce_cells(col, hit, W0, H0)
    anchor = game_xy(np.array([GOAL_ANCHOR_PT]))[0]          # pixel of (52.5,0,0)
    ax = int(round(anchor[0] - minx))
    ay = int(round(anchor[1] - miny))
    return img, ax, ay


def render_ball(name, frames=8, elev=30.0):
    V, objs = read_obj(name)
    E = math.radians(elev)
    sinE, cosE = math.sin(E), math.cos(E)
    F, C = gather(objs, lambda n: True)
    ss = render.SS
    out = []
    for i in range(frames):
        t = math.radians(i * 360.0 / frames)                # roll about X
        x = V[:, 0]
        y = V[:, 1] * math.cos(t) - V[:, 2] * math.sin(t)
        z = V[:, 1] * math.sin(t) + V[:, 2] * math.cos(t)
        Vr = np.stack([x, y, z], axis=1)
        rgb = shade(Vr, F, C, np.array([0.0, -cosE, sinE]))
        px = (4.5 + 3.5 * x) * ss
        py = (4.5 - 3.5 * (y * sinE + z * cosE)) * ss
        dep = -y * cosE + z * sinE
        col, hit = raster(np.stack([px, py, dep], 1), F, rgb, 9 * ss, 9 * ss)
        img = render.reduce_cells(col, hit, 9, 9)
        out.append(outline(img, BALL_OUTLINE))
    return np.concatenate(out, axis=1)


def outline(rgba, colour):
    a = rgba[..., 3] == 255
    p = np.pad(a, 1)
    near = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    edge = near & ~a
    rgba[edge] = (*colour, 255)
    return rgba


# ---------------------------------------------------------------- output
def uri(path):
    with open(path, 'rb') as fh:
        return 'data:image/png;base64,' + base64.b64encode(fh.read()).decode('ascii')


def write_js(goal_ax, goal_ay):
    js = f"""'use strict';
const ARENA = (() => {{
  const mk = (src) => {{ const i = new Image(); i.src = src; return i; }};
  const base = mk('{uri(os.path.join(HERE, 'arena_base.png'))}');
  const top = mk('{uri(os.path.join(HERE, 'arena_top.png'))}');
  const shadow = mk('{uri(os.path.join(HERE, 'arena_shadow.png'))}');
  const goal = mk('{uri(os.path.join(HERE, 'goal.png'))}');
  const ball = mk('{uri(os.path.join(HERE, 'ball.png'))}');
  return {{
    x0: 1100, y0: 640, w: 2200, h: 1000,
    base: base, top: top, shadow: shadow,
    goal: {{ img: goal, w: 64, h: 100, ax: {goal_ax}, ay: {goal_ay} }},
    ball: {{ img: ball, w: 9, h: 9, n: 8 }},
    far: {{ y: -41, dy: -0.8, z: 1.2, dz: 0.4, rows: 14, x: 64, aisles: [-44, -22, 22, 44], hole: 3.6 }},
    side: {{ x: 64, dx: 0.8, z: 1.2, dz: 0.4, rows: 14, y: 35, aisles: [-18, 0, 18] }},
    ready: Promise.all([base, top, shadow, goal, ball].map((i) => i.decode())).catch(() => {{}})
  }};
}})();
"""
    os.makedirs(os.path.dirname(SRC_JS), exist_ok=True)
    with open(SRC_JS, 'w', encoding='utf-8') as fh:
        fh.write(js)


if __name__ == '__main__':
    for n in ('arena', 'goal', 'ball'):
        prepare_obj(n)

    V, objs = read_obj('arena')
    base = render_layer(V, objs, lambda n: not n.startswith('top_'))
    top = render_layer(V, objs, lambda n: n.startswith('top_'))
    shadow = render_shadow(V, objs, base)
    save_rgba_png(base, os.path.join(HERE, 'arena_base.png'))
    save_rgba_png(top, os.path.join(HERE, 'arena_top.png'))
    save_shadow(shadow, os.path.join(HERE, 'arena_shadow.png'))

    goal, gax, gay = render_goal('goal')
    save_rgba_png(goal, os.path.join(HERE, 'goal.png'))
    ball = render_ball('ball')
    save_rgba_png(ball, os.path.join(HERE, 'ball.png'))

    # preview: base + shadow over flat green, then top
    shadow_rgba = np.zeros((CH, CW, 4), dtype=np.uint8)
    shadow_rgba[shadow] = (0, 0, 0, 70)
    bg = Image.new('RGBA', (CW, CH), (60, 120, 60, 255))
    for layer in (shadow_rgba, base, top):
        bg.alpha_composite(Image.fromarray(layer, 'RGBA'))
    bg.convert('RGB').save(os.path.join(HERE, 'arena_preview.png'))

    write_js(gax, gay)
    for p in ('arena_base.png', 'arena_top.png', 'arena_shadow.png', 'goal.png', 'ball.png'):
        print(p, os.path.getsize(os.path.join(HERE, p)), 'bytes')
    print('goal anchor', gax, gay)
    print('wrote', os.path.normpath(SRC_JS), os.path.getsize(SRC_JS), 'bytes')

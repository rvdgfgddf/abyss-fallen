# 用 Blender 算出地圖的圖片（全部由程式產生的原創模型）
# 用 Blender 4.2 以上；顯示卡驅動太舊時，新版 Blender 會改用處理器，慢很多
# 用法：blender -b -P tools/render_map.py -- <輸出資料夾> [名稱 名稱 ...]
#   名稱例：ground fern0 grass0 grave0 stick0；不寫就全部算
import bpy, sys, math, random, os, json
from mathutils import Vector, noise

args = sys.argv[sys.argv.index('--') + 1:]
OUT, ONLY = args[0], args[1:]
os.makedirs(OUT, exist_ok=True)
U = 0.01  # 遊戲裡 1 個單位 = 0.01 公尺


# ---------- 場景 ----------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
    print('GPU:', [d.name for d in prefs.devices if d.use], flush=True)
    sc.cycles.samples = 160
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'Standard'
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w'); sc.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (0.86, 0.93, 1, 1)
    bg.inputs[1].default_value = 0.85
    return sc


def sun(direction, power, angle=0.25):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = power; l.angle = angle; l.color = (1, 0.95, 0.88)
    o = bpy.data.objects.new('sun', l); bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()


def camera(loc, rot, width):
    c = bpy.data.cameras.new('cam'); c.type = 'ORTHO'; c.ortho_scale = width; c.sensor_fit = 'HORIZONTAL'; c.clip_end = 200
    o = bpy.data.objects.new('cam', c); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot
    bpy.context.scene.camera = o


def mesh(name, verts, faces, mat=None, smooth=False, mats=None, idx=None):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    for m in (mats or ([mat] if mat else [])): me.materials.append(m)
    for i, p in enumerate(me.polygons):
        p.use_smooth = smooth
        if idx: p.material_index = idx[i]
    me.update()
    return me


def add(me, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler, o.scale = loc, rot, scale
    return o


# ---------- 材質 ----------
class Mat:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name); self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.bsdf = self.n('ShaderNodeBsdfPrincipled'); self.out = self.n('ShaderNodeOutputMaterial')
        self.link(self.bsdf.outputs[0], self.out.inputs[0])

    def n(self, kind, **kw):
        node = self.t.nodes.new(kind)
        for k, v in kw.items(): setattr(node, k, v)
        return node

    def link(self, a, b): self.t.links.new(a, b)

    def set(self, sock, v):
        if hasattr(v, 'links') or isinstance(v, bpy.types.NodeSocket): self.link(v, sock)
        else: sock.default_value = v

    def noise(self, scale, detail=4, rough=0.55, vec=None, w=None, dist=0):
        n = self.n('ShaderNodeTexNoise', noise_dimensions='4D' if w is not None else '3D')
        n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist
        if vec is not None: self.link(vec, n.inputs['Vector'])
        if w is not None: self.link(w, n.inputs['W'])
        return n.outputs[0]

    def ramp(self, fac, lo, hi):  # 平滑地把 lo..hi 變成 0..1
        n = self.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        self.link(fac, n.inputs[0]); n.inputs[1].default_value = lo; n.inputs[2].default_value = hi
        return n.outputs[0]

    def math(self, op, a, b=0.0):
        n = self.n('ShaderNodeMath', operation=op); self.set(n.inputs[0], a); self.set(n.inputs[1], b)
        return n.outputs[0]

    def mix(self, f, a, b, mode='MIX'):
        n = self.n('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        self.set(n.inputs[0], f)
        for s, v in ((n.inputs[6], a), (n.inputs[7], b)): self.set(s, (*v, 1) if isinstance(v, tuple) else v)
        return n.outputs[2]

    def bump(self, h, dist, strength=1.0, normal=None):
        n = self.n('ShaderNodeBump'); n.inputs['Strength'].default_value = strength
        n.inputs['Distance'].default_value = dist; self.link(h, n.inputs['Height'])
        if normal is not None: self.link(normal, n.inputs['Normal'])
        return n.outputs[0]

    def finish(self, color, rough=0.9, normal=None, translucent=0):
        b = self.bsdf
        self.set(b.inputs['Base Color'], (*color, 1) if isinstance(color, tuple) else color)
        self.set(b.inputs['Roughness'], rough)
        if normal is not None: self.link(normal, b.inputs['Normal'])
        if translucent:
            tr = self.n('ShaderNodeBsdfTranslucent'); self.set(tr.inputs[0], (*color, 1) if isinstance(color, tuple) else color)
            mx = self.n('ShaderNodeMixShader'); mx.inputs[0].default_value = translucent
            self.link(b.outputs[0], mx.inputs[1]); self.link(tr.outputs[0], mx.inputs[2]); self.link(mx.outputs[0], self.out.inputs[0])
        return self.m


def leaf_mat(name, a, b, translucent=0.25, rough=0.6):
    m = Mat(name)
    isl = m.n('ShaderNodeNewGeometry').outputs['Random Per Island']
    return m.finish(m.mix(isl, a, b), rough, translucent=translucent)


def bark_mat():
    m = Mat('bark'); co = m.n('ShaderNodeTexCoord').outputs['Object']
    n = m.noise(45, 5, 0.65, co); big = m.noise(7, 3, 0.5, co)
    col = m.mix(m.ramp(n, 0.35, 0.65), (0.035, 0.024, 0.016), (0.17, 0.125, 0.085))
    col = m.mix(m.ramp(big, 0.55, 0.7), col, (0.075, 0.085, 0.04))
    return m.finish(col, 0.92, m.bump(n, 0.012))


def dirt_mat():
    m = Mat('dirt'); co = m.n('ShaderNodeTexCoord').outputs['Object']
    n = m.noise(16, 8, 0.7, co)
    return m.finish(m.mix(m.ramp(n, 0.35, 0.68), (0.026, 0.017, 0.011), (0.13, 0.085, 0.052)), 0.95, m.bump(n, 0.04))


# ---------- 植物 ----------
def strip(verts, faces, pts, widths, side):
    """沿著一串點做一條細長的葉片"""
    b = len(verts)
    for p, w in zip(pts, widths): verts.append(p - side * w); verts.append(p + side * w)
    for i in range(len(pts) - 1): faces.append((b + i * 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2))


def fern(rng, size, dead, origin=(0, 0, 0)):
    """一叢蕨類：每片大葉子都有一根拱起的葉軸，兩邊長小羽片，小羽片上又有小裂片"""
    mats = [leaf_mat('fernA', (0.022, 0.058, 0.022), (0.085, 0.135, 0.04)), leaf_mat('fernB', (0.085, 0.032, 0.013), (0.175, 0.078, 0.028))]
    # 依葉子伸出的方向分成 後、左、右、中心、前 五層，遊戲裡每層各自隨風搖
    layers = {k: ([], [], []) for k in 'blrcf'}
    O = Vector(origin)
    n = rng.randint(19, 25); start = rng.random() * 6.28
    for k in range(n):
        inner = k % 3 == 0
        th = start + k * 2.39996 + rng.uniform(-0.25, 0.25)
        L = size * rng.uniform(0.75, 1.1) * (0.72 if inner else 1)
        rise = rng.uniform(1.0, 1.25) if inner else rng.uniform(0.55, 0.95)   # 起始仰角
        droop = rng.uniform(1.2, 1.7); turn = rng.uniform(-0.5, 0.5)
        mi = 1 if rng.random() < dead else 0
        back, right = math.sin(th), math.cos(th)
        V, F, I = layers['c' if inner else ('b' if back > 0 else 'f') if abs(back) > 0.64 else ('r' if right > 0 else 'l')]
        # 葉軸
        pts, p, N = [], O.copy(), 30
        for i in range(N + 1):
            t = i / N; e = rise - droop * t * t; a = th + turn * t
            d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
            pts.append((p.copy(), d)); p += d * (L / N)
            p.z = max(p.z, 0.012)
        f0 = len(F)
        side0 = Vector((-math.sin(th), math.cos(th), 0))
        strip(V, F, [q[0] for q in pts], [0.006 * (1 - 0.75 * i / N) for i in range(N + 1)], side0)
        for i in range(4, N):
            t = i / N; c, d = pts[i]
            side = Vector((-d.y, d.x, 0)).normalized(); up = side.cross(d) * -1
            if up.z < 0: up = -up
            plen = L * 0.31 * math.sin(math.pi * min(1, 0.16 + t * 0.86)) ** 0.8 * rng.uniform(0.85, 1.12)
            for s in (-1, 1):
                dirp = (side * s + d * 0.42 + up * rng.uniform(-0.28, 0.1)).normalized()
                across = dirp.cross(up).normalized()
                m = max(4, int(plen / 0.013)); base = len(V)
                # 羽片：鋸齒狀的輪廓
                ctr = []
                for j in range(m + 1):
                    q = j / m
                    ctr.append(c + dirp * plen * q - up * plen * 0.22 * q * q)
                    V.append(ctr[-1])
                for j in range(m):
                    q = j / m; w = plen * 0.2 * (1 - q) ** 0.7 + 0.003
                    for z in (-1, 1):
                        tip = ctr[j] + across * z * w + dirp * w * 0.55 - up * w * 0.2
                        V.append(tip); F.append((base + j, base + j + 1, len(V) - 1))
        I += [mi] * (len(F) - f0)
    return {k: add(mesh('fern', V, F, mats=mats, idx=I)) for k, (V, F, I) in layers.items() if F}


def grass(rng, count, spread, hmin, hmax, dry=0.5, origin=(0, 0, 0)):
    mats = [leaf_mat('gA', (0.035, 0.06, 0.018), (0.10, 0.12, 0.04)), leaf_mat('gB', (0.16, 0.11, 0.05), (0.32, 0.23, 0.11))]
    V, F, I = [], [], []
    for _ in range(count):
        a, r = rng.random() * 6.28, spread * rng.random() ** 0.7
        p = Vector(origin) + Vector((math.cos(a) * r, math.sin(a) * r, 0))
        th = a + rng.uniform(-0.9, 0.9); h = rng.uniform(hmin, hmax); lean = rng.uniform(0.1, 0.9); N = 7
        pts = []
        e = 1.5 - lean * 0.3
        for i in range(N + 1):
            pts.append(p.copy()); ee = e - lean * 1.5 * (i / N) ** 1.5
            p += Vector((math.cos(th) * math.cos(ee), math.sin(th) * math.cos(ee), math.sin(ee))) * h / N
        f0 = len(F); w = rng.uniform(0.004, 0.008); g = rng.random() * 3.14
        strip(V, F, pts, [w * (1 - (i / N) ** 1.6) + 0.0005 for i in range(N + 1)], Vector((math.cos(g), math.sin(g), 0)))
        I += [1 if rng.random() < dry else 0] * (len(F) - f0)
    return {'g': add(mesh('grass', V, F, mats=mats, idx=I))}


def branch(rng, length, thick, mat, loc=(0, 0, 0), rot=0.0, forks=3):
    cu = bpy.data.curves.new('branch', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 2
    cu.materials.append(mat)
    def grow(p, a, L, r, depth):
        N = 9; pts = []
        for i in range(N + 1):
            pts.append((p.copy(), a, r * (1 - 0.75 * i / N)))
            a += rng.uniform(-0.28, 0.28)
            p = p + Vector((math.cos(a), math.sin(a), rng.uniform(-0.12, 0.16))) * L / N
            p.z = max(p.z, r * 0.5)
        sp = cu.splines.new('POLY'); sp.points.add(N)
        for q, (c, _, rr) in zip(sp.points, pts): q.co = (*c, 1); q.radius = rr
        if depth:
            for _ in range(forks if depth == 2 else rng.randint(0, 2)):
                c, aa, rr = pts[rng.randint(2, N - 2)]
                grow(c, aa + rng.choice((-1, 1)) * rng.uniform(0.5, 1.0), L * rng.uniform(0.3, 0.55), rr * 0.65, depth - 1)
    grow(Vector((-length / 2, 0, thick)), 0, length, thick, 2)
    o = bpy.data.objects.new('branch', cu); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (0, 0, rot)


# ---------- 墓碑 ----------
def stone_mat():
    m = Mat('stone'); co = m.n('ShaderNodeTexCoord').outputs['Object']; geo = m.n('ShaderNodeNewGeometry')
    nz = m.n('ShaderNodeSeparateXYZ'); m.link(geo.outputs['Normal'], nz.inputs[0])
    z = m.n('ShaderNodeSeparateXYZ'); m.link(co, z.inputs[0])
    fine, mid, big = m.noise(60, 6, 0.7, co), m.noise(13, 7, 0.65, co), m.noise(4, 4, 0.55, co, dist=0.6)
    col = m.mix(m.ramp(mid, 0.32, 0.68), (0.085, 0.082, 0.075), (0.30, 0.285, 0.25))
    col = m.mix(m.ramp(fine, 0.52, 0.7), col, (0.06, 0.057, 0.052))
    # 雨水流下來的黑痕
    st = m.n('ShaderNodeMapping'); m.link(co, st.inputs[0]); st.inputs['Scale'].default_value = (14, 14, 1.2)
    col = m.mix(m.math('MULTIPLY', m.ramp(m.noise(1, 4, 0.6, st.outputs[0]), 0.48, 0.68), 0.7), col, (0.028, 0.027, 0.025))
    # 淺色地衣和青苔（朝上的面、底部比較多）
    col = m.mix(m.ramp(m.noise(22, 5, 0.6, co), 0.64, 0.68), col, (0.36, 0.36, 0.27))
    mossy = m.math('ADD', big, m.math('MULTIPLY', m.math('MAXIMUM', nz.outputs[2], 0.0), 0.22))
    mossy = m.math('ADD', mossy, m.math('MULTIPLY', m.math('MAXIMUM', m.math('SUBTRACT', 0.28, z.outputs[2]), 0.0), 0.6))
    col = m.mix(m.ramp(mossy, 0.6, 0.72), col, m.mix(fine, (0.03, 0.045, 0.012), (0.11, 0.13, 0.04)))
    col = m.mix(m.ramp(m.math('MULTIPLY', z.outputs[2], -1.0), -0.12, 0.0), col, (0.04, 0.027, 0.017))
    return m.finish(col, 0.9, m.bump(fine, 0.008, normal=m.bump(mid, 0.03)))


def slab(rng, outline, thick, mat):
    """把輪廓拉出厚度，再磨圓、敲出缺角和凹凸"""
    n = len(outline)
    V = [(x, -thick / 2, z) for x, z in outline] + [(x, thick / 2, z) for x, z in outline]
    F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [((i + 1) % n, i, n + i, n + (i + 1) % n) for i in range(n)]
    o = add(mesh('slab', V, F, mat))
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = 0.0085
    bpy.ops.object.modifier_apply(modifier='r')
    s = o.modifiers.new('s', 'SMOOTH'); s.iterations = 5; s.factor = 0.5
    bpy.ops.object.modifier_apply(modifier='s')
    off = Vector([rng.uniform(0, 50) for _ in range(3)])
    me = o.data; new = []
    for v in me.vertices:
        c = v.co
        d = noise.fractal(c * 5 + off, 1.0, 2.0, 4) * 0.012 + noise.fractal(c * 22 + off, 1.0, 2.0, 3) * 0.004
        chip = noise.noise(c * 7 + off * 2)
        edge = max(abs(v.normal.x), abs(v.normal.z)) * (1 if abs(v.normal.y) > 0.25 else 0.45)
        d -= max(0, chip - 0.18) * 0.11 * edge
        new.append(c + v.normal * d)
    for v, c in zip(me.vertices, new): v.co = c
    for p in me.polygons: p.use_smooth = True
    me.update(); o.select_set(False)
    return o


def arc(cx, cz, r, a0, a1, n): return [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cz + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]


def grave(rng, kind):
    mat = stone_mat(); w = rng.uniform(0.40, 0.48); h = rng.uniform(0.72, 0.92); b = -0.15
    if kind == 'round': out = [(-w / 2, b), (w / 2, b)] + arc(0, h - w / 2, w / 2, 0, math.pi, 22)
    elif kind == 'gothic':  # 尖拱
        out = [(-w / 2, b), (w / 2, b)] + arc(-w / 2, h - w * 0.86, w, 0, math.pi / 3, 12) + arc(w / 2, h - w * 0.86, w, math.pi * 2 / 3, math.pi, 12)[1:]
    elif kind == 'shoulder':
        out = [(-w / 2, b), (w / 2, b), (w / 2, h * 0.76), (w * 0.34, h * 0.76)] + arc(0, h * 0.78, w * 0.34, 0.1, math.pi - 0.1, 16) + [(-w * 0.34, h * 0.76), (-w / 2, h * 0.76)]
    elif kind == 'cross':
        q, a, z1, z2 = 0.065, 0.25, h * 0.62, h * 0.62 + 0.13
        out = [(-q, b), (q, b), (q, z1), (a, z1), (a, z2), (q, z2), (q, h), (-q, h), (-q, z2), (-a, z2), (-a, z1), (-q, z1)]
    else:  # broken
        hh = h * 0.62; k = 9
        out = [(-w / 2, b), (w / 2, b)] + [(w / 2 - w * i / k, hh + 0.17 * i / k - 0.05 + rng.uniform(-0.035, 0.035)) for i in range(k + 1)]
    o = slab(rng, out, 0.13 if kind != 'cross' else 0.11, mat)
    yaw = rng.choice((-1, 1)) * rng.uniform(0.35, 0.75)
    o.rotation_euler = (rng.uniform(-0.13, 0.05), rng.uniform(-0.12, 0.12), yaw)
    # 土堆、碎石、枯枝、草
    N = 22; V, F = [(0, 0, 0.055)], []
    for i in range(1, 9):
        for j in range(N):
            a = j / N * 6.283; r = i / 8 * 0.4
            z = 0.055 * (math.cos(min(1, i / 8) * math.pi) * 0.5 + 0.5) + noise.noise(Vector((math.cos(a) * r * 9, math.sin(a) * r * 9, yaw * 9))) * 0.018 - 0.016 * (i == 8)
            V.append((math.cos(a) * r, math.sin(a) * r * 0.75, z))
    F += [(0, 1 + j, 1 + (j + 1) % N) for j in range(N)]
    for i in range(7):
        F += [(1 + i * N + j, 1 + (i + 1) * N + j, 1 + (i + 1) * N + (j + 1) % N, 1 + i * N + (j + 1) % N) for j in range(N)]
    add(mesh('mound', V, F, dirt_mat(), True), rot=(0, 0, yaw))
    for _ in range(9): pebble(rng, mat, (rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.25), 0.015), rng.uniform(0.012, 0.035))
    if kind == 'broken': pebble(rng, mat, (0.3, -0.22, 0.03), 0.1); pebble(rng, mat, (-0.2, -0.33, 0.02), 0.06)
    for _ in range(6):
        a = rng.uniform(0, 6.28); grass(rng, 22, 0.07, 0.06, 0.2, 0.5, (math.cos(a) * 0.27, math.sin(a) * 0.17, 0.01))


def pebble(rng, mat, loc, r):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1)
    o = bpy.context.object; off = Vector([rng.uniform(0, 99) for _ in range(3)])
    for v in o.data.vertices: v.co *= 1 + noise.noise(v.co * 1.1 + off) * 0.45
    for p in o.data.polygons: p.use_smooth = True
    o.data.materials.append(mat)
    o.location = loc; o.scale = (r, r * rng.uniform(0.7, 1), r * rng.uniform(0.45, 0.75)); o.rotation_euler = (0, 0, rng.random() * 6.28)
    o.select_set(False)
    return o


# ---------- 墜落點：地面塌陷的深洞，裂縫往外延伸，深處透出暗紅的光 ----------
def pit(rng):
    m = Mat('pit'); pos = m.n('ShaderNodeNewGeometry').outputs['Position']
    xyz = m.n('ShaderNodeSeparateXYZ'); m.link(pos, xyz.inputs[0])
    n, big, fine = m.noise(16, 8, 0.7, pos), m.noise(3.5, 5, 0.6, pos), m.noise(48, 4, 0.7, pos)
    col = m.mix(m.ramp(n, 0.33, 0.68), (0.045, 0.029, 0.018), (0.165, 0.11, 0.068))
    deep = m.ramp(m.math('MULTIPLY', xyz.outputs[2], -1.0), 0.02, 0.5)
    col = m.mix(deep, col, m.mix(m.ramp(n, 0.4, 0.65), (0.008, 0.006, 0.005), (0.045, 0.034, 0.028)))
    surf = m.finish(col, 0.95, m.bump(fine, 0.01, normal=m.bump(n, 0.05)))
    # 洞壁深處的餘燼
    em = m.n('ShaderNodeEmission'); em.inputs[0].default_value = (1, 0.10, 0.015, 1)
    glow = m.math('MULTIPLY', m.ramp(m.math('MULTIPLY', xyz.outputs[2], -1.0), 0.35, 1.5), m.ramp(m.noise(7, 6, 0.65, pos), 0.44, 0.62))
    m.link(m.math('MULTIPLY', glow, 1.7), em.inputs[1])
    ad = m.n('ShaderNodeAddShader'); m.link(m.bsdf.outputs[0], ad.inputs[0]); m.link(em.outputs[0], ad.inputs[1])
    # 外圈慢慢變透明，和地面接在一起
    flat = m.n('ShaderNodeCombineXYZ'); m.link(xyz.outputs[0], flat.inputs[0]); m.link(xyz.outputs[1], flat.inputs[1])
    ln = m.n('ShaderNodeVectorMath', operation='LENGTH'); m.link(flat.outputs[0], ln.inputs[0])
    away = m.math('ADD', ln.outputs[1], m.math('MULTIPLY', m.math('SUBTRACT', big, 0.5), 0.9))
    tr = m.n('ShaderNodeBsdfTransparent'); mx = m.n('ShaderNodeMixShader')
    back = m.n('ShaderNodeNewGeometry').outputs['Backfacing']  # 洞壁的外側看不到
    m.link(m.math('MAXIMUM', m.ramp(away, 0.78, 1.28), back), mx.inputs[0]); m.link(ad.outputs[0], mx.inputs[1]); m.link(tr.outputs[0], mx.inputs[2])
    m.link(mx.outputs[0], m.out.inputs[0])

    off = Vector([rng.uniform(0, 50) for _ in range(3)])
    edge = lambda a: 0.6 * (1 + noise.noise(Vector((math.cos(a) * 1.3, math.sin(a) * 1.3, 0)) + off) * 0.3 + noise.noise(Vector((math.cos(a) * 5, math.sin(a) * 5, 3)) + off) * 0.13)
    cracks = [(i / 8 * 6.283 + rng.uniform(-0.3, 0.3), rng.uniform(0.25, 0.55), rng.uniform(0.018, 0.035)) for i in range(8)]
    A, M = 720, 150; V, F = [], []
    for i in range(M + 1):
        r = 0.05 + 1.5 * (i / M) ** 1.25
        for j in range(A):
            a = j / A * 6.283185; e = edge(a); x, y = math.cos(a) * r, math.sin(a) * r
            rough = noise.fractal(Vector((x * 7, y * 7, 0)) + off, 1.0, 2.0, 4)
            if r > e:
                z = 0.05 * math.exp(-(r - e) / 0.1) + rough * 0.022
                for ca, cl, cw in cracks:  # 裂縫：彎彎的，越遠越細
                    q = (r - e) / cl
                    if q < 1:
                        d = (a - ca - noise.noise(Vector((r * 5, ca * 9, 1))) * 0.35 + math.pi) % 6.283185 - math.pi
                        w = cw * (1 - q) + 0.004
                        z -= 0.16 * (1 - q) * math.exp(-(d * r / w) ** 2)
            else:
                q = (e - r) / e
                z = 0.05 - 1.75 * min(1, (q / 0.42)) ** 0.75 + rough * 0.13 * min(1, q * 8)
                z -= 0.08 * math.sin(q * 34 + rough * 5) * min(1, q * 6)  # 一層一層的岩壁
            V.append((x, y, z))
    F = [(i * A + j, (i + 1) * A + j, (i + 1) * A + (j + 1) % A, i * A + (j + 1) % A) for i in range(M) for j in range(A)]
    F.append(tuple(range(A - 1, -1, -1)))
    add(mesh('pit', V, F, surf, True))
    # 看不見的遮板：不要讓鏡頭從外圈半透明的地面看穿到洞裡
    HV = [(math.cos(a) * (edge(a) + d), math.sin(a) * (edge(a) + d), z) for d, z in ((0.0, -0.2), (0.14, -0.04), (4, -0.04)) for a in [j / A * 6.283185 for j in range(A)]]
    HF = [(i * A + j, (i + 1) * A + j, (i + 1) * A + (j + 1) % A, i * A + (j + 1) % A) for i in range(2) for j in range(A)]
    add(mesh('mask', HV, HF)).is_holdout = True
    rk = Mat('rock'); rc = rk.n('ShaderNodeTexCoord').outputs['Object']; rn = rk.noise(2.2, 7, 0.68, rc)
    stone = rk.finish(rk.mix(rk.ramp(rn, 0.36, 0.68), (0.03, 0.026, 0.023), (0.15, 0.13, 0.11)), 0.9, rk.bump(rn, 0.3))
    for _ in range(80):
        a = rng.uniform(0, 6.283); r = edge(a) + rng.uniform(-0.02, 0.4) ** 1 if rng.random() < 0.75 else edge(a) + 0.03
        s_ = 0.014 + 0.085 * rng.random() ** 3
        o = pebble(rng, stone, (math.cos(a) * r, math.sin(a) * r, 0.03 + s_ * 0.2), s_)
        o.rotation_euler = (rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), rng.random() * 6.28)
    for _ in range(7):
        a = rng.uniform(0, 6.283); r = edge(a) + rng.uniform(0.1, 0.3)
        grass(rng, 20, 0.07, 0.06, 0.2, 0.8, (math.cos(a) * r, math.sin(a) * r, 0.02))
    for a in (0.5, 2.5, 4.4):  # 從洞口邊緣伸出來的枯根
        r = edge(a) + 0.06; branch(rng, 0.55, 0.013, bark_mat(), (math.cos(a) * r, math.sin(a) * r, 0.02), a + math.pi + rng.uniform(-0.5, 0.5), 2)
    l = bpy.data.lights.new('ember', 'POINT'); l.energy = 26; l.color = (1, 0.16, 0.03); l.shadow_soft_size = 0.25
    o = bpy.data.objects.new('ember', l); bpy.context.scene.collection.objects.link(o); o.location = (0, 0, -1.2)


# ---------- 算一張去背圖：w × h 遊戲像素，根部在 (ax, ay) ----------
def sprite(name, w, h, ax, ay, build, res=2, sway=False, floor=True):
    sc = reset()
    parts = build(random.Random(sum(ord(c) * 31 ** i for i, c in enumerate(name)) % 999983))
    sun((0.62, 0.35, -0.95), 3.1)
    e = math.radians(30)  # 仰角 30 度 = 遊戲的 2:1 斜視角
    fwd = Vector((0, math.cos(e), -math.sin(e))); up = Vector((0, math.sin(e), math.cos(e)))
    target = Vector((1, 0, 0)) * (w / 2 - ax) * U + up * (ay - h / 2) * U
    camera(target - fwd * 30, (math.radians(60), 0, 0), w * U)
    if floor: bpy.ops.mesh.primitive_plane_add(size=30); floor = bpy.context.object; floor.is_shadow_catcher = True
    sc.render.resolution_x, sc.render.resolution_y = w * res, h * res
    if not sway:
        shoot(sc, name, w, h, ax, ay, res); return
    # 會搖的植物：影子一張，每層葉子各一張。沒入鏡的部分仍然會投影，疊起來光影才對
    for o in parts.values(): o.visible_camera = False
    shoot(sc, name + 's', w, h, ax, ay, res)
    floor.hide_render = True
    for k, part in parts.items():
        part.visible_camera = True
        shoot(sc, name + k, w, h, ax, ay, res)
        part.visible_camera = False


def shoot(sc, name, w, h, ax, ay, res):
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    # 影子在圖片邊緣慢慢淡掉，才不會看到方框；很淡的影子直接清掉
    import numpy as np
    img = bpy.data.images.load(sc.render.filepath); px = np.empty(len(img.pixels), dtype=np.float32); img.pixels.foreach_get(px)
    px = px.reshape(h * res, w * res, 4)
    yy, xx = np.mgrid[0:h * res, 0:w * res]
    d = np.minimum(np.minimum(xx, w * res - 1 - xx), np.minimum(yy, h * res - 1 - yy)) / (14 * res)
    px[..., 3] = np.clip((px[..., 3] - 0.04) / 0.96, 0, 1) * np.clip(d, 0, 1)
    # 裁掉四周空白，手機要畫的面積比較小
    ys, xs = np.where(px[..., 3] > 0.012)
    x0, x1 = xs.min() // 2 * 2, (xs.max() + 2) // 2 * 2
    y0, y1 = ys.min() // 2 * 2, (ys.max() + 2) // 2 * 2
    cut = px[y0:y1, x0:x1].copy(); ch, cw = cut.shape[:2]
    o = bpy.data.images.new('cut', cw, ch, alpha=True); o.alpha_mode = 'STRAIGHT'
    o.pixels.foreach_set(cut.ravel()); o.filepath_raw = sc.render.filepath; o.file_format = 'PNG'; o.save()
    # 圖片的像素是由下往上數，所以上緣 = 總高 - y1
    mf = os.path.join(OUT, 'manifest.json'); data = json.load(open(mf)) if os.path.exists(mf) else {}
    data[name] = [int(v) if v == int(v) else v for v in (cw / res, ch / res, ax - x0 / res, ay - (h * res - y1) / res)]
    json.dump(data, open(mf, 'w'))


# ---------- 無縫地面：從正上方看 ----------
def ground(world=1024, px=2048):
    sc = reset(); rng = random.Random(7); T = world * U
    m = Mat('ground'); co = m.n('ShaderNodeSeparateXYZ'); m.link(m.n('ShaderNodeNewGeometry').outputs['Position'], co.inputs[0])
    # 把平面捲成四維的甜甜圈，雜訊左右上下就會接起來
    k = 2 * math.pi / T; R = 1 / k
    ring = lambda axis, fn: m.math('MULTIPLY', m.math(fn, m.math('MULTIPLY', co.outputs[axis], k)), R)
    vec = m.n('ShaderNodeCombineXYZ')
    m.link(ring(0, 'COSINE'), vec.inputs[0]); m.link(ring(0, 'SINE'), vec.inputs[1]); m.link(ring(1, 'COSINE'), vec.inputs[2])
    W = ring(1, 'SINE'); N = lambda s, d=5, r=0.6, dist=0: m.noise(s, d, r, vec.outputs[0], W, dist)
    big, mid, fine, grit = N(0.55, 4, 0.55), N(2.6, 7, 0.65), N(12, 6, 0.7), N(45, 3, 0.7)
    col = m.mix(m.ramp(mid, 0.33, 0.67), (0.062, 0.040, 0.025), (0.175, 0.118, 0.074))
    col = m.mix(m.ramp(fine, 0.5, 0.72), col, (0.225, 0.16, 0.105))
    col = m.mix(m.ramp(grit, 0.55, 0.75), col, (0.05, 0.034, 0.022))
    wet = m.ramp(m.math('ADD', m.math('MULTIPLY', big, 0.72), m.math('MULTIPLY', mid, 0.28)), 0.535, 0.585)
    col = m.mix(m.math('MULTIPLY', wet, 0.82), col, (0.026, 0.017, 0.010))
    moss = m.ramp(N(1.5, 7, 0.7), 0.57, 0.68)
    col = m.mix(m.math('MULTIPLY', moss, 0.5), col, (0.055, 0.062, 0.022))
    rough = m.math('SUBTRACT', 0.95, m.math('MULTIPLY', wet, 0.25))
    nrm = m.bump(grit, 0.018, normal=m.bump(fine, 0.07, normal=m.bump(mid, 0.28)))
    mat = m.finish(col, rough, nrm)
    S = T * 1.2; add(mesh('g', [(-S, -S, 0), (S, -S, 0), (S, S, 0), (-S, S, 0)], [(0, 1, 2, 3)], mat))

    def scatter(me, x, y, z, rot, s):  # 靠近邊界的東西在對面也放一份
        for ox in (-T, 0, T):
            for oy in (-T, 0, T):
                if abs(x + ox) < T / 2 + 0.9 and abs(y + oy) < T / 2 + 0.9: add(me, (x + ox, y + oy, z), rot, s)
    rp = lambda: rng.uniform(-T / 2, T / 2)
    # 碎石
    sm = Mat('peb'); c2 = sm.n('ShaderNodeTexCoord').outputs['Object']; oi = sm.n('ShaderNodeObjectInfo').outputs['Random']
    sc1 = sm.mix(oi, (0.07, 0.058, 0.046), (0.21, 0.185, 0.155)); pn = sm.noise(2.5, 6, 0.65, c2)
    pm = sm.finish(sm.mix(sm.ramp(pn, 0.4, 0.7), sc1, (0.045, 0.036, 0.028)), 0.85, sm.bump(pn, 0.15))
    pebs = []
    for _ in range(8):
        o = pebble(rng, pm, (0, 0, 0), 1); pebs.append(o.data); bpy.data.objects.remove(o)
    for _ in range(1500):
        r = 0.009 + 0.05 * rng.random() ** 5; scatter(rng.choice(pebs), rp(), rp(), r * 0.15, (0, 0, rng.random() * 6.28), (r, r * 0.85, r * 0.6))
    # 落葉：兩邊微微捲起
    lm = Mat('leaf'); oi = lm.n('ShaderNodeObjectInfo').outputs['Random']
    lm = lm.finish(lm.mix(lm.math('POWER', oi, 2.2), (0.032, 0.02, 0.012), (0.15, 0.07, 0.03)), 0.8)
    leaves = []
    for _ in range(6):
        V, F = [], []; cu = rng.uniform(0.15, 0.5); bend = rng.uniform(-0.3, 0.3)
        for i in range(9):
            t = i / 8; w = math.sin(math.pi * t ** 0.8) * 0.36 * (1 + 0.25 * (i % 2))
            for s in (-1, 0, 1): V.append((t - 0.5, s * w + bend * t * t, abs(s) * cu * w + 0.12 * t * t + 0.02))
        for i in range(8):
            for s in (0, 1): a = i * 3 + s; F.append((a, a + 1, a + 4, a + 3))
        leaves.append(mesh('leaf', V, F, lm, True))
    for _ in range(2300):
        s = 0.035 + 0.085 * rng.random() ** 1.8; scatter(rng.choice(leaves), rp(), rp(), 0.002, (rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), rng.random() * 6.28), (s, s, s))
    # 細枯枝
    bm = bark_mat(); tw = []
    for _ in range(6): branch(rng, rng.uniform(0.35, 0.8), rng.uniform(0.006, 0.012), bm, forks=2)
    for o in [o for o in bpy.data.objects if o.name.startswith('branch')]: tw.append(o.data); bpy.data.objects.remove(o)
    for _ in range(75): scatter(rng.choice(tw), rp(), rp(), 0, (0, 0, rng.random() * 6.28), (1, 1, 1))
    sun((0.75, -0.15, -0.8), 3.0)
    next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (1, 0.96, 0.9, 1)
    camera((0, 0, 20), (0, 0, 0), T)
    sc.render.film_transparent = False; sc.render.image_settings.color_mode = 'RGB'
    sc.render.resolution_x = sc.render.resolution_y = px
    sc.render.filepath = os.path.join(OUT, 'ground.png')
    bpy.ops.render.render(write_still=True)


# ---------- 清單 ----------
JOBS = {'ground': ground}
for i, (size, dead) in enumerate([(0.8, 0.06), (0.95, 0), (0.7, 0.2), (0.88, 0.1), (1.0, 0.05), (0.75, 0.85), (0.9, 0.5), (0.62, 1.0)]):
    JOBS[f'fern{i}'] = lambda i=i, size=size, dead=dead: sprite(f'fern{i}', 240, 190, 120, 130, lambda r: fern(r, size, dead), sway=True)
for i, (c, sp, hh, dry) in enumerate([(90, 0.13, 0.36, 0.6), (130, 0.2, 0.28, 0.75), (70, 0.1, 0.45, 0.4), (110, 0.22, 0.22, 0.9)]):
    JOBS[f'grass{i}'] = lambda i=i, c=c, sp=sp, hh=hh, dry=dry: sprite(f'grass{i}', 120, 90, 60, 62, lambda r: grass(r, c, sp, hh * 0.4, hh, dry), sway=True)
for i, kind in enumerate(['round', 'gothic', 'cross', 'broken', 'shoulder', 'round', 'broken', 'gothic']):
    JOBS[f'grave{i}'] = lambda i=i, kind=kind: sprite(f'grave{i}', 160, 150, 70, 112, lambda r: grave(r, kind))
for i, (L, th) in enumerate([(1.1, 0.022), (0.8, 0.016), (1.4, 0.03), (0.9, 0.02)]):
    JOBS[f'stick{i}'] = lambda i=i, L=L, th=th: sprite(f'stick{i}', 200, 130, 100, 65, lambda r: branch(r, L, th, bark_mat(), rot=r.uniform(-0.8, 0.8)))

JOBS['pit'] = lambda: sprite('pit', 310, 190, 155, 95, pit, floor=False)

for name, job in JOBS.items():
    if not ONLY or name in ONLY:
        job(); print('DONE', name, flush=True)

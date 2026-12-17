# 把 Fab「MAE Beech Forest」的蕨類和落葉算成遊戲用的圖（模型和貼圖不公開，只放算好的圖）
# 用法：blender -b -P render_fern.py -- <輸出資料夾> cat|game [名稱...]
import sys, os
A = sys.argv[sys.argv.index('--') + 1:]; DST, MODE, PICK = A[0], A[1], A[2:]
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'render_map.py')
sys.argv = ['x', '--', DST]; exec(open(R, encoding='utf-8').read().split('# ---------- 清單 ----------')[0])
E = 'D:/Work/UE5/AbyssMage_temp/export/fern/'

TINT = ((0.5, 0.31, 0.15), (0.95, 0.68, 0.38))  # 枯葉的顏色：深、淺
def scan_mat(name, tex, sat, val, brown=0.0, strength=1.0):
    """掃描的葉子：A = 顏色和透明，NA = 法線。brown = 枯黃的程度"""
    m = Mat(name); t = lambda n, s: m.n('ShaderNodeTexImage', image=bpy.data.images.load(E + 'tex/' + n + '.png', check_existing=True))
    c = t(tex[0], 0); c.image.alpha_mode = 'CHANNEL_PACKED'
    h = m.n('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat; h.inputs['Value'].default_value = val; m.link(c.outputs[0], h.inputs['Color'])
    isl = m.n('ShaderNodeNewGeometry').outputs['Random Per Island']
    col = m.mix(1.0, h.outputs[0], m.mix(isl, (0.72, 0.78, 0.72), (1.12, 1.05, 0.9)), 'MULTIPLY')  # 每片葉子顏色略有不同
    if brown:
        g = m.n('ShaderNodeRGBToBW'); m.link(c.outputs[0], g.inputs[0])
        col = m.mix(brown, col, m.mix(1.0, m.mix(isl, *TINT), m.math('MULTIPLY', g.outputs[0], val), 'MULTIPLY'))
    n = t(tex[1], 0); n.image.colorspace_settings.name = 'Non-Color'; s = m.n('ShaderNodeSeparateColor'); m.link(n.outputs[0], s.inputs[0])
    k = m.n('ShaderNodeCombineColor'); m.link(s.outputs[0], k.inputs[0]); m.link(m.math('SUBTRACT', 1.0, s.outputs[1]), k.inputs[1]); k.inputs[2].default_value = 1
    nm = m.n('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = strength; m.link(k.outputs[0], nm.inputs['Color'])
    m.finish(col, 0.75, nm.outputs[0], translucent=0.3); m.bsdf.inputs['Specular IOR Level'].default_value = 0.15
    last = m.out.inputs[0].links[0].from_socket
    mx = m.n('ShaderNodeMixShader'); m.link(c.outputs[1], mx.inputs[0]); m.link(m.n('ShaderNodeBsdfTransparent').outputs[0], mx.inputs[1]); m.link(last, mx.inputs[2])
    m.link(mx.outputs[0], m.out.inputs[0]); return m.m

MALE, WEST, DRY = ('T_Male_Fern_A', 'T_Male_Fern_NA'), ('T_Western_Brackenfern_A', 'T_Western_Brackenfern_NA'), ('T_Western_Brackenfern_Dried_A', 'T_Western_Brackenfern_Dried_NA')
COLORS = {}
def plant(rng, mesh_name, scale, turn, dead, split, only=None, reach=9, center=(0, 0), droop=1.0):
    """dead = 枯黃葉子的比例；split = 依葉子的方向分成 後、左、右、中心、前 五層"""
    bpy.context.scene.cycles.transparent_max_bounces = 48
    bpy.ops.import_scene.fbx(filepath=E + 'mesh/SM_' + mesh_name + '.fbx')
    o = next(x for x in bpy.context.scene.objects if x.type == 'MESH'); me = o.data
    M = Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(scale, 4) @ o.matrix_world
    V = [M @ v.co for v in me.vertices]; uv = me.uv_layers[0].data
    V = [v - M.to_3x3() @ Vector((*center, 0)) for v in V]
    for v in V: v.z *= droop  # 枯萎的葉子比較塌
    if mesh_name in COLORS: mats = COLORS[mesh_name]()
    elif 'Male' in mesh_name: mats = [scan_mat('g', MALE, 0.5, 1.45), scan_mat('d', MALE, 0.6, 3.6, 0.96)]
    else: mats = [scan_mat('g', WEST, 0.72, 0.42), scan_mat('d', DRY, 0.8, 1.8)]
    p = list(range(len(V)))
    def find(a):
        while p[a] != a: p[a] = p[p[a]]; a = p[a]
        return a
    for e in me.edges: p[find(e.vertices[0])] = find(e.vertices[1])
    leaves = {}
    for f in me.polygons: leaves.setdefault(find(f.vertices[0]), []).append(f)
    groups = {}
    for fs in leaves.values():
        ids = {i for f in fs for i in f.vertices}; c = sum((V[i] for i in ids), Vector()) / len(ids); r = math.hypot(c.x, c.y)
        if (only is not None and fs[0].material_index != only) or r > reach * scale: continue
        back, right = (c.y / r, c.x / r) if r > 1e-6 else (0, 0)
        steep = c.z / max(r, 1e-6)
        key = 'c' if r < 0.17 * scale or steep > 2.2 else ('b' if back > 0 else 'f') if abs(back) > 0.64 else ('r' if right > 0 else 'l')
        mi = (fs[0].material_index if 'Male' not in mesh_name else 0) or (1 if rng.random() < dead else 0)
        groups.setdefault(key if split else 'a', []).append((fs, mi, steep))
    for key in 'blrcf' if split else '':  # 每層至少要有一片：缺的從葉子最多的那層拿最直立的
        if key not in groups:
            g = max(groups.values(), key=len); q = max(g, key=lambda l: l[2]); g.remove(q); groups[key] = [q]
    out = {}
    for key, ls in groups.items():
        vs, F, I, U_, remap = [], [], [], [], {}
        for fs, mi, _ in ls:
            for f in fs:
                F.append([remap.setdefault(i, len(remap)) for i in f.vertices]); I.append(mi); U_ += [uv[l].uv.copy() for l in f.loop_indices]
        vs = [None] * len(remap)
        for a, b in remap.items(): vs[b] = V[a]
        m2 = mesh('fern', vs, F, smooth=True, mats=mats, idx=I); L = m2.uv_layers.new()
        for d, q in zip(L.data, U_): d.uv = q
        out[key] = add(m2)
    bpy.data.objects.remove(o)
    return out
from mathutils import Matrix

MATS = {
  'leaf': lambda: [scan_mat('lf', ('T_Dried_Beech_Leaves_A', 'T_Dried_Beech_Leaves_NA'), 0.6, 1.15, 0.55), scan_mat('st', ('T_WoodSticks_Beech_Forest_A', 'T_WoodSticks_Beech_Forest_NA'), 0.8, 0.8)],
}
COLORS['Dried_Beech_Leaves_a'] = COLORS['Dried_Beech_Leaves_b'] = MATS['leaf']
NAMES = ['Male_Fern_' + c for c in 'abcdefghijklmno'] + ['Western_Brackenfern_a', 'Western_Brackenfern_Mixed_a', 'Western_Brackenfern_Mixed_b']
if MODE == 'cat':
    for n in NAMES:
        if PICK and n not in PICK: continue
        sprite(n, 240, 190, 120, 130, lambda r: plant(r, n, 1 if 'Male' in n else 0.6, 0, 0, False), res=2); print('DONE', n, flush=True)

# 遊戲用的：[模型, 大小, 轉多少, 枯葉比例, 高度, 只留哪種葉子]，落葉是 [模型, 大小, 轉多少]
F = [('Male_Fern_c', .66, 2.1, .3, .85, None), ('Male_Fern_a', .62, 0, .15, .9, None), ('Male_Fern_f', .62, .5, .7, .8, None), ('Male_Fern_g', .6, 4.0, 1, .68, None),
     ('Male_Fern_m', .7, 1.0, 1, .8, None), ('Western_Brackenfern_Mixed_a', .5, 0, 0, .8, 1), ('Western_Brackenfern_Mixed_b', .5, 1.0, 0, .8, 1), ('Male_Fern_e', .58, 1.2, .85, .72, None)]
L = [('Dried_Beech_Leaves_a', .85, 0), ('Dried_Beech_Leaves_b', .8, 1.9), ('Dried_Beech_Leaves_a', .6, 3.8), ('Dried_Beech_Leaves_b', 1.0, 4.6)]
if MODE == 'game':
    for i, (n, sc_, t, dead, dr, only) in enumerate(F):
        if PICK and 'fern%d' % i not in PICK: continue
        sprite('fern%d' % i, 240, 190, 120, 130, lambda r: plant(r, n, sc_, t, dead, True, only=only, droop=dr), sway=True); print('DONE', i, flush=True)
    for i, (n, sc_, t) in enumerate(L):
        if PICK and 'leaf%d' % i not in PICK: continue
        sprite('leaf%d' % i, 320, 190, 160, 95, lambda r: plant(r, n, sc_, t, 0, False)); print('DONE leaf', i, flush=True)

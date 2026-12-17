# 低角度月光下的地圖圖片：地面、墓碑、蕨類、草、枯枝、落葉。影子另外算一張（名字最後是 s），遊戲會先畫在地上
# 用法：blender -b -P tools/render_moon.py -- <暫存資料夾> game|hd|pack|packhd [名稱 ...]；不寫名稱就全部算，pack = 不重算，只重新轉檔
# hd = 每格 4 個像素的清晰版，放進 assets/map/hd/（沒有影子，地面切成四塊）。暫存資料夾要跟一般版分開
# 算完會把圖轉成 webp 放進 assets/map/，並印出要貼到 world.js MAP_ART 的尺寸。蕨類和落葉的模型來自 Fab，不公開
import os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, 'render_fern.py'), encoding='utf-8').read().split('NAMES = [')[0])
import numpy as np
from mathutils import Euler
HD = MODE.endswith('hd'); RES = 4 if HD else 2  # 每一格遊戲單位幾個像素

MOON, KEY, FILL = (0.83, -0.25, -0.5), 4.6, 0.42  # 月光從左後方斜斜照過來；主光、補光的強度
SHADOW = (560, 330, 150, 160)                     # 影子很長，畫面要大一點
# 明暗調整：[亮度, 對比, 飽和度]
GRADE = {'ground': (1.4, 1.12, .62), 'grave': (1.2, 1.05, .7), 'tomb': (1.2, 1.05, .7), 'fern': (2.1, 1.08, 1), 'bed': (1.9, 1.05, 1), 'gold': (1.5, 1.05, 1.1), 'grass': (1.5, 1, 1), 'leaf': (1.6, 1, 1), 'stick': (1.5, 1, 1)}
real_reset, real_sun = reset, sun
def reset():
    sc = real_reset(); sc.cycles.transparent_max_bounces = 48
    next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = FILL
    return sc
def view(w, h, ax, ay):
    old = bpy.context.scene.camera
    if old: bpy.data.objects.remove(old)
    e = math.radians(30); fwd = Vector((0, math.cos(e), -math.sin(e))); up = Vector((0, math.sin(e), math.cos(e)))
    camera(Vector((1, 0, 0)) * (w / 2 - ax) * U + up * (ay - h / 2) * U - fwd * 30, (math.radians(60), 0, 0), w * U)
    r = bpy.context.scene.render; r.resolution_x, r.resolution_y = w * RES, h * RES
def moon(name, w, h, ax, ay, build, sway=False, flat=False):
    sc = reset()
    parts = build(random.Random(sum(ord(c) * 31 ** i for i, c in enumerate(name)) % 999983))
    real_sun(MOON, KEY, 0.12)
    objs = [o for o in sc.objects if o.type in ('MESH', 'CURVE')]
    bpy.ops.mesh.primitive_plane_add(size=40); fl = bpy.context.object; fl.is_shadow_catcher = True
    if flat: view(w, h, ax, ay); shoot(sc, name, w, h, ax, ay, RES); return  # 貼地的東西：影子畫在同一張
    for o in objs: o.visible_camera = False
    if not HD: view(*SHADOW); shoot(sc, name + 's', *SHADOW, 2)
    fl.hide_render = True; view(w, h, ax, ay)
    if sway:
        for k, p in parts.items(): p.visible_camera = True; shoot(sc, name + k, w, h, ax, ay, RES); p.visible_camera = False
    else:
        for o in objs: o.visible_camera = True
        shoot(sc, name, w, h, ax, ay, RES)
def moon_ground():
    global sun
    sun = lambda d, p: real_sun((.955 * .84, .297 * .84, -.54), 4.4, .12)  # 地面圖會轉 45 度貼上去，方向要換算
    ground(px=1024 * RES); sun = real_sun
# 蕨類的顏色：深綠、鏽紅、枯灰
def tone(kind):
    global TINT
    if kind == 'green': TINT = ((.5, .31, .15), (.95, .68, .38)); return lambda: [scan_mat('g', MALE, .62, 1.0), scan_mat('d', MALE, .6, 2.6, .9)]
    if kind == 'rust': TINT = ((.62, .22, .09), (1.0, .42, .18)); return lambda: [scan_mat('g', MALE, .6, 1.5, .55), scan_mat('d', MALE, .7, 3.0, .95)]
    TINT = ((.5, .31, .15), (.95, .68, .38)); return lambda: [scan_mat('g', MALE, .5, 1.45), scan_mat('d', MALE, .6, 3.2, .96)]
def pl(r, n, s, turn, dead, kind, split, droop=1.0, only=None):
    m = tone(kind)
    if 'Male' in n: COLORS[n] = m
    return plant(r, n, s, turn, dead, split, only=only, droop=droop)
# 蕨類：0～4 深綠、5～8 鏽紅、9 枯灰。[模型, 大小, 轉多少, 枯葉比例, 顏色, 高度]
FERN = [('Male_Fern_a', .9, 0, .05, 'green', 1), ('Male_Fern_c', .98, 2.1, 0, 'green', 1), ('Male_Fern_g', .9, 4.0, .08, 'green', 1), ('Male_Fern_e', 1.0, 1.2, .05, 'green', 1), ('Male_Fern_b', .85, 3.0, .2, 'green', .95),
        ('Male_Fern_f', .75, .5, .7, 'rust', .9), ('Male_Fern_m', .8, 1.0, .9, 'rust', .85), ('Male_Fern_d', .72, 2.4, .6, 'rust', .85), ('Male_Fern_k', .7, 5.0, .8, 'rust', .8), ('Male_Fern_g', .62, 4.0, 1, 'grey', .7)]
def bed(r):
    """一片貼地的矮植物：落葉打底，上面是小蕨類和草"""
    src = []
    for n, dead, kind in (('Male_Fern_h', .1, 'green'), ('Male_Fern_j', .5, 'rust'), ('Male_Fern_n', .9, 'rust'), ('Male_Fern_o', .6, 'grey')):
        o = pl(r, n, 1, 0, dead, kind, False)['a']; src.append(o.data); bpy.data.objects.remove(o)
    lf = plant(r, 'Dried_Beech_Leaves_' + r.choice('ab'), 1, 0, 0, False)['a']; d = lf.data; bpy.data.objects.remove(lf)
    for i in range(3): a = r.random() * 6.28; s = r.uniform(.6, .8); add(d, (math.cos(a) * .5, math.sin(a) * .4, 0), (0, 0, r.random() * 6.28), (s, s, s))
    for i in range(40):
        a = r.random() * 6.28; q = r.random() ** .6; s = r.uniform(.2, .42) * (1.1 - .4 * q)
        add(r.choices(src, (3, 4, 4, 2))[0], (math.cos(a) * q * 1.35, math.sin(a) * q * 1.2, 0), (0, 0, r.random() * 6.28), (s, s, s * .8))
    for i in range(12): a = r.random() * 6.28; q = r.random() ** .5; grass(r, 26, .12, .07, .2, .75, (math.cos(a) * q * 1.4, math.sin(a) * q * 1.2, 0))

# 地上的金幣：舊金色的扁圓柱，邊緣磨亮、凹處卡著黑泥
def gold_mat():
    m = Mat('gold'); co = m.n('ShaderNodeTexCoord').outputs['Object']
    fine, grime = m.noise(130, 5, .65, co), m.noise(35, 4, .6, co)
    col = m.mix(m.ramp(fine, .35, .7), (.42, .27, .08), (.78, .56, .22))
    col = m.mix(m.ramp(grime, .55, .72), col, (.07, .045, .02))  # 黑泥
    m.bsdf.inputs['Metallic'].default_value = 1
    return m.finish(col, m.mix(m.ramp(grime, .55, .72), (.32, .32, .32), (.75, .75, .75)), m.bump(fine, .0004))
def coins(r, n, spread, heap):
    """n 枚金幣，散在半徑 spread（遊戲單位）內，中間堆高 heap"""
    mat = gold_mat(); R, T = 2.5 * U, .6 * U  # 一枚：直徑 5、厚 0.6（比真實比例大很多，畫面上才看得到）
    for i in range(n):
        d = spread * r.random() ** .7; a = r.random() * 6.28
        z = heap * max(0, 1 - d / spread) * r.uniform(.6, 1) * U + T / 2
        tilt = r.uniform(0, .45 if heap else .15)
        bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=R * r.uniform(.92, 1.05), depth=T, location=(math.cos(a) * d * U, math.sin(a) * d * U, z), rotation=(tilt, r.uniform(-.2, .2), r.random() * 6.28))
        o = bpy.context.object; o.data.materials.append(mat)
        for p in o.data.polygons: p.use_smooth = len(p.vertices) == 4  # 邊緣圓滑，正反面平的
    if not heap:  # 散落的：有一枚斜靠在別枚上
        o.rotation_euler[0] = .9; o.location[2] += R * .5

# 墓碑：Fab「Necropolis」的 8 種石碑和十字架（模型和貼圖不公開，只放算好的圖）。土堆、碎石、草沿用自己做的
GE = 'D:/Work/UE5/AbyssMage_temp/export/grave/'
GRAVES = ['SM_grave_01', 'SM_grave_02', 'SM_grave_03', 'SM_grave_04', 'SM_grave_05', 'SM_grave_06', 'SM_grave_cross_01', 'SM_grave_cross_02']
GRAVE_SIZE, GRAVE_FRONT, GRAVE_DARK = .6, math.pi, .55  # 縮小到跟原本的墓碑差不多高；碑面朝鏡頭要轉多少
def grave_mat(set='Gravestones'):
    """set = 貼圖組：Gravestones（站立的石碑）、sarcophagus（平躺的石板墓）"""
    if 'fab' + set in bpy.data.materials: return bpy.data.materials['fab' + set]
    m = Mat('fab' + set); m.m.name = 'fab' + set
    def tex(n, data):
        t = m.n('ShaderNodeTexImage', image=bpy.data.images.load(GE + 'tex/T_' + set + '_' + n + '.png', check_existing=True))
        if data: t.image.colorspace_settings.name = 'Non-Color'
        return t.outputs[0]
    sk = m.n('ShaderNodeSeparateColor'); m.link(tex('M', True), sk.inputs[0])  # 遮罩：G = 粗糙度、B = 陰影（AO）
    ao = m.n('ShaderNodeCombineColor')
    for i in range(3): m.link(sk.outputs[2], ao.inputs[i])
    col = m.mix(1.0, tex('D', False), ao.outputs[0], 'MULTIPLY')
    col = m.mix(1.0, col, (GRAVE_DARK,) * 3, 'MULTIPLY')  # 舊石頭吸了濕氣，比較暗
    sn = m.n('ShaderNodeSeparateColor'); m.link(tex('N', True), sn.inputs[0])  # UE 的法線圖綠色要反過來
    cn = m.n('ShaderNodeCombineColor'); m.link(sn.outputs[0], cn.inputs[0]); m.link(m.math('SUBTRACT', 1.0, sn.outputs[1]), cn.inputs[1]); m.link(sn.outputs[2], cn.inputs[2])
    n = m.n('ShaderNodeNormalMap'); m.link(cn.outputs[0], n.inputs['Color'])
    m.finish(col, sk.outputs[1], n.outputs[0]); m.bsdf.inputs['Specular IOR Level'].default_value = .2
    return m.m
def fab_grave(r, name):
    """石碑直接插在土裡（沒有土堆底座）：歪一點、陷下去一點，腳邊長幾叢草"""
    bpy.ops.import_scene.fbx(filepath=GE + 'mesh/' + name + '.fbx')
    o = next(x for x in bpy.context.selected_objects if x.type == 'MESH')
    o.data.materials.clear(); o.data.materials.append(grave_mat())
    yaw = r.choice((-1, 1)) * r.uniform(.3, .7); tilt = Euler((r.uniform(-.16, .1), r.uniform(-.13, .13), yaw))
    o.matrix_world = Matrix.Translation((0, 0, -r.uniform(.04, .09))) @ tilt.to_matrix().to_4x4() @ Matrix.Rotation(GRAVE_FRONT, 4, 'Z') @ Matrix.Scale(GRAVE_SIZE, 4) @ o.matrix_world
    for p in o.data.polygons: p.use_smooth = True
    for _ in range(r.randint(2, 4)):  # 腳邊零零落落的草，不圍成一圈
        a = r.uniform(0, 6.28); grass(r, 16, .05, .05, .2, .6, (math.cos(a) * .2, math.sin(a) * .08, 0))
    for _ in range(r.randint(0, 3)): pebble(r, stone_mat(), (r.uniform(-.3, .3), r.uniform(-.25, .1), .01), r.uniform(.012, .03))
# 平躺的石板墓：長邊順著地圖的格線（yaw 45 度 = 遊戲的 x 方向，-45 度 = y 方向）
TOMBS = [('SM_tomb_slab_01', 1), ('SM_tomb_slab_02', -1), ('SM_tomb_01', -1), ('SM_tomb_slab_02', 1)]
TOMB_SIZE = .5
def fab_tomb(r, name, way):
    bpy.ops.import_scene.fbx(filepath=GE + 'mesh/' + name + '.fbx')
    o = next(x for x in bpy.context.selected_objects if x.type == 'MESH')
    o.data.materials.clear(); o.data.materials.append(grave_mat('sarcophagus'))
    tilt = Euler((r.uniform(-.03, .03), r.uniform(-.04, .04), way * math.pi / 4 + r.uniform(-.05, .05)))  # 地面下陷，有一點點歪
    o.matrix_world = Matrix.Translation((0, 0, -r.uniform(.01, .03))) @ tilt.to_matrix().to_4x4() @ Matrix.Scale(TOMB_SIZE, 4) @ o.matrix_world
    for p in o.data.polygons: p.use_smooth = True
    for _ in range(r.randint(3, 6)):  # 石板邊縫長出來的草
        a = r.uniform(0, 6.28); grass(r, 14, .05, .04, .16, .65, (math.cos(a) * .55, math.sin(a) * .35, 0))

J = {'ground': moon_ground}
for i, (n, way) in enumerate(TOMBS): J['tomb%d' % i] = lambda i=i, n=n, way=way: moon('tomb%d' % i, 260, 200, 130, 110, lambda r: fab_tomb(r, n, way))
for i, n in enumerate(GRAVES): J['grave%d' % i] = lambda i=i, n=n: moon('grave%d' % i, 160, 150, 70, 112, lambda r: fab_grave(r, n))
for i, f in enumerate(FERN): J['fern%d' % i] = lambda i=i, f=f: moon('fern%d' % i, 260, 210, 130, 140, lambda r: pl(r, f[0], f[1], f[2], f[3], f[4], True, f[5]), sway=True)
for i in range(6): J['bed%d' % i] = lambda i=i: moon('bed%d' % i, 420, 260, 210, 130, bed, flat=True)
for i, (n, sp, hp) in enumerate([(4, 9, 0), (10, 6.5, 2.2), (22, 9, 4.3)]): J['gold%d' % i] = lambda i=i, n=n, sp=sp, hp=hp: moon('gold%d' % i, 88, 68, 44, 38, lambda r: coins(r, n, sp, hp), flat=True)
for i, (c, sp, hh, dry) in enumerate([(90, .13, .36, .6), (130, .2, .28, .75), (70, .1, .45, .5), (110, .22, .22, .9)]): J['grass%d' % i] = lambda i=i, c=c, sp=sp, hh=hh, dry=dry: moon('grass%d' % i, 120, 90, 60, 62, lambda r: grass(r, c, sp, hh * .4, hh, dry), sway=True)
for i, (L, th) in enumerate([(1.1, .022), (.8, .016), (1.4, .03), (.9, .02)]): J['stick%d' % i] = lambda i=i, L=L, th=th: moon('stick%d' % i, 240, 150, 110, 70, lambda r: branch(r, L, th, bark_mat(), rot=r.uniform(-.8, .8)), flat=True)
for i, (n, s, t) in enumerate([('Dried_Beech_Leaves_a', .85, 0), ('Dried_Beech_Leaves_b', .8, 1.9), ('Dried_Beech_Leaves_a', .6, 3.8), ('Dried_Beech_Leaves_b', 1., 4.6)]): J['leaf%d' % i] = lambda i=i, n=n, s=s, t=t: moon('leaf%d' % i, 320, 190, 160, 95, lambda r: plant(r, n, s, t, 0, False), flat=True)

def pack(name):
    """調整明暗，轉成 webp"""
    src = os.path.join(OUT, name + '.png'); run = lambda a, **k: subprocess.run(['ffmpeg', '-y', '-v', 'error'] + a, check=True, stdout=subprocess.PIPE, **k).stdout
    img = bpy.data.images.load(src); w, h = img.size; bpy.data.images.remove(img)
    px = np.frombuffer(run(['-i', src, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']), np.uint8).reshape(h, w, 4).astype(np.float32) / 255
    kind = name.rstrip('sblrcfg') if name != 'ground' and not name.startswith('grass') else name
    kind = ''.join(c for c in (kind if not name.startswith('grass') else 'grass') if not c.isdigit())
    cast = name[-1] == 's' and name[-2].isdigit()
    if cast: px[..., :3] = 0; px[..., 3] = 1 - (1 - px[..., 3]) ** 2  # 影子加深
    else:
        b, c, s = GRADE[kind]; rgb = np.clip(px[..., :3] * b, 0, 1); g = rgb @ np.array([.2126, .7152, .0722], np.float32)
        rgb = g[..., None] + (rgb - g[..., None]) * s; px[..., :3] = (rgb - .5) * c + .5
    px = (np.clip(px, 0, 1) * 255 + .5).astype(np.uint8)
    if HD and name == 'ground':  # 手機的畫布有大小上限：切成四塊，每塊四周多留 4 個像素，才不會看到接縫
        for i in range(4):
            x, y = i % 2 * w // 2, i // 2 * h // 2
            save(run, px.take(range(y - 4, y + h // 2 + 4), 0, mode='wrap').take(range(x - 4, x + w // 2 + 4), 1, mode='wrap'), 'ground%d' % i, '66', True)
    else: save(run, px, name, '50' if cast else '66' if name == 'ground' else '80', name == 'ground')
def save(run, px, name, quality, solid):
    h, w = px.shape[:2]
    run(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '%dx%d' % (w, h), '-i', '-', '-c:v', 'libwebp', '-quality', quality, '-compression_level', '6', '-pix_fmt', 'yuv420p' if solid else 'yuva420p',
         os.path.join(HERE, '..', 'assets', 'map', 'hd' if HD else '', name + '.webp')], input=px.tobytes())
for k, j in J.items():
    if PICK and k not in PICK: continue
    if MODE in ('game', 'hd'): j(); print('DONE', k, flush=True)
    for f in sorted(os.listdir(OUT)):
        n = f[:-4]
        if f.endswith('.png') and (n == k or (n[:-1] == k and n[-1] in 'sblrcfg')): pack(n)
man = json.load(open(os.path.join(OUT, 'manifest.json')))
for k in man: print('ART  %s: %s,' % (k, man[k]))

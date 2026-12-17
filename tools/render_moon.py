# 低角度月光下的地圖圖片：地面、墓碑、蕨類、草、枯枝、落葉。影子另外算一張（名字最後是 s），遊戲會先畫在地上
# 用法：blender -b -P tools/render_moon.py -- <暫存資料夾> game|hd|pack|packhd [名稱 ...]；不寫名稱就全部算，pack = 不重算，只重新轉檔
# hd = 每格 4 個像素的清晰版，放進 assets/map/hd/（沒有影子，地面切成四塊）。暫存資料夾要跟一般版分開
# 算完會把圖轉成 webp 放進 assets/map/，並印出要貼到 world.js MAP_ART 的尺寸。蕨類和落葉的模型來自 Fab，不公開
import os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, 'render_fern.py'), encoding='utf-8').read().split('NAMES = [')[0])
import numpy as np
HD = MODE.endswith('hd'); RES = 4 if HD else 2  # 每一格遊戲單位幾個像素

MOON, KEY, FILL = (0.83, -0.25, -0.5), 4.6, 0.42  # 月光從左後方斜斜照過來；主光、補光的強度
SHADOW = (560, 330, 150, 160)                     # 影子很長，畫面要大一點
# 明暗調整：[亮度, 對比, 飽和度]
GRADE = {'ground': (1.4, 1.12, .62), 'grave': (1.5, 1.1, 1), 'fern': (1.7, 1, 1), 'grass': (1.5, 1, 1), 'leaf': (1.6, 1, 1), 'stick': (1.5, 1, 1)}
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
def old_fern(r, n, s, turn, dead, droop, only):
    if 'Male' in n: COLORS[n] = lambda: [scan_mat('g', MALE, .5, 1.45), scan_mat('d', MALE, .6, 3.2, .96)]
    return plant(r, n, s, turn, dead, True, only=only, droop=droop)

# [模型, 大小, 轉多少, 枯葉比例, 高度, 只留哪種葉子]
FERN = [('Male_Fern_c', .66, 2.1, .3, .85, None), ('Male_Fern_a', .62, 0, .15, .9, None), ('Male_Fern_f', .62, .5, .7, .8, None), ('Male_Fern_g', .6, 4.0, 1, .68, None),
        ('Male_Fern_m', .7, 1.0, 1, .8, None), ('Western_Brackenfern_Mixed_a', .5, 0, 0, .8, 1), ('Western_Brackenfern_Mixed_b', .5, 1.0, 0, .8, 1), ('Male_Fern_e', .58, 1.2, .85, .72, None)]
J = {'ground': moon_ground}
for i, k in enumerate(['round', 'gothic', 'cross', 'broken', 'shoulder', 'round', 'broken', 'gothic']): J['grave%d' % i] = lambda i=i, k=k: moon('grave%d' % i, 160, 150, 70, 112, lambda r: grave(r, k))
for i, f in enumerate(FERN): J['fern%d' % i] = lambda i=i, f=f: moon('fern%d' % i, 240, 190, 120, 130, lambda r: old_fern(r, *f), sway=True)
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

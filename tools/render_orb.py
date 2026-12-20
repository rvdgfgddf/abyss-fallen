# 生命球、魔力球的外框（全部由程式產生的原創模型，可以公開）
# 生命球 = 風化的石雕天使：石環 + 兩側往上張開的石翅膀；魔力球 = 黑鐵惡魔：鐵環 + 兩支彎角 + 下緣的尖刺
# 用法：blender -b -P tools/render_orb.py -- <暫存資料夾> [angel] [demon] [samples]
# 算完會轉成 webp 放進 assets/ui/，並印出要貼到 game.js ORB_FRAME 的尺寸
# 圖的單位 = 介面像素（球的半徑 34）；算 3 倍大，遊戲縮小畫才清楚
import os, sys, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
A = sys.argv[sys.argv.index('--') + 1:]
TMP = A[0]; WHICH = [a for a in A[1:] if a in ('angel', 'demon', 'gargoyle', 'seraph', 'seraphoff', 'gargoyleoff')] or ['angel', 'demon']
HALO_OFF = EYES_OFF = False   # gargoyleoff = 惡魔眼睛沒有發光的版本； seraphoff = 天使光環沒有發光的版本（遊戲裡點一下天使可以開關）
SAMPLES = next((int(a) for a in A[1:] if a.isdigit()), 160)
sys.argv = ['x', '--', TMP]
exec(open(os.path.join(HERE, 'render_map.py'), encoding='utf-8').read().split('# ---------- 清單 ----------')[0])
import bmesh
FF = 'D:/AI/Deep_Live_Cam/ffmpeg6.0/bin/ffmpeg.exe'
DST = os.path.join(os.path.dirname(HERE), 'assets', 'ui')
R = 34          # 球的半徑（介面像素）
RES = 3         # 每個介面像素算幾個像素
W, H = 240, 250  # 畫面大小（四周留空，shoot 會裁掉）
CX, CY = 120, 155  # 球心在畫面的位置（從左上算）


def P(x, z, y=0.0):  # 介面座標（右、上、往後）→ 公尺
    return Vector((x * U, y * U, z * U))


def front_view():
    camera(Vector(((W / 2 - CX) * U, -30, (CY - H / 2) * U)), (math.radians(90), 0, 0), W * U)
    sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = W * RES, H * RES


def light(dramatic=False):
    sc = bpy.context.scene; sc.cycles.samples = SAMPLES
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (0.62, 0.7, 0.86, 1); bg.inputs[1].default_value = 0.1 if dramatic else 0.22  # 很暗的月色補光
    sun((0.75, 0.45, -0.5), 4.6, 0.12) if dramatic else sun((0.5, 0.75, -0.55), 3.4, 0.2)   # 主光：雕像從左側斜斜打光，凹凸才明顯
    l = bpy.data.lights.new('rim', 'SUN'); l.energy = 0.9; l.color = (1.0, 0.62, 0.35)  # 右下一點火光的暖色
    o = bpy.data.objects.new('rim', l); bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = Vector((-0.6, 0.4, 0.5)).to_track_quat('-Z', 'Y').to_euler()


def ring(mat, r, thick, y=0.0, seg=96):
    bpy.ops.mesh.primitive_torus_add(major_radius=r * U, minor_radius=thick * U, major_segments=seg, minor_segments=20, location=(0, y * U, 0), rotation=(math.radians(90), 0, 0))
    o = bpy.context.object; o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = True
    return o


def blob(mat, loc, size, rot=(0, 0, 0), seg=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size; o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = True
    return o


def tube(mat, pts, radii, base):
    """沿著一串點長出一根越來越細的管子（角、尖刺）"""
    cu = bpy.data.curves.new('tube', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = base * U; cu.bevel_resolution = 6; cu.resolution_u = 12
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for b, p, rr in zip(sp.bezier_points, pts, radii):
        b.co = p; b.radius = rr; b.handle_left_type = b.handle_right_type = 'AUTO'
    cu.materials.append(mat)
    o = bpy.data.objects.new('tube', cu); bpy.context.scene.collection.objects.link(o)
    return o


def iron_mat():
    m = Mat('iron'); co = m.n('ShaderNodeTexCoord').outputs['Object']
    fine, rust, pits = m.noise(90, 6, .7, co), m.noise(14, 5, .65, co, dist=.4), m.noise(220, 3, .5, co)
    rf = m.ramp(rust, .55, .7)
    col = m.mix(m.ramp(fine, .3, .7), (.025, .025, .028), (.07, .066, .062))
    col = m.mix(rf, col, m.mix(fine, (.09, .035, .015), (.2, .085, .03)))   # 鏽斑
    met = m.n('ShaderNodeMapRange'); m.link(rf, met.inputs[0]); met.inputs[3].default_value = 1; met.inputs[4].default_value = 0.1
    m.link(met.outputs[0], m.bsdf.inputs['Metallic'])
    rough = m.mix(rf, (.42, .42, .42), (.92, .92, .92))
    return m.finish(col, rough, m.bump(pits, .0006, normal=m.bump(rust, .002, .6)))


def angel():
    st = stone_mat(); rnd = random.Random(7)
    ring(st, R + 4, 5.5)                 # 石環
    ring(st, R + 4, 2.4, y=-4.2)         # 前面一圈凸起的邊
    for i in range(16):                  # 環上一圈刻出來的小凸塊
        a = i / 16 * math.tau
        blob(st, P(math.cos(a) * (R + 4), math.sin(a) * (R + 4), -5.2), (3.2 * U, 1.6 * U, 2.0 * U), (0, -a, 0), 10)
    blob(st, P(0, R + 9, -2), (7 * U, 4 * U, 6 * U))            # 頂上一塊拱心石
    blob(st, P(0, -(R + 9), -2), (6 * U, 4 * U, 5 * U))         # 底下一塊
    for s in (-1, 1):                    # 兩邊的翅膀：翅膀骨從環的上側往上舉，羽毛從骨頭往外、往下垂（像墓園天使像的翅膀）
        arm = lambda t: (s * (16 + 24 * t), 34 + 64 * t)   # 翅膀骨，t = 0 根部、1 頂端
        pts = [arm(t / 8) for t in range(9)]
        tube(st, [P(x, z, -1) for x, z in pts], [1, .95, .9, .85, .8, .7, .6, .5, .35], 4.2)
        # [根數, t 起～迄, 長度 起～迄, 往下垂的角度 起～迄（度）, 寬, 往後多少]
        rows = [(7, .3, 1.0, 34, 58, 46, 78, 12, 6.0),   # 最後面最長的飛羽
                (6, .12, .92, 22, 38, 36, 66, 11, 3.2),  # 中間一層
                (8, 0, 1.0, 12, 17, 30, 60, 8, 0.6)]     # 前面短短的覆羽，蓋住翅膀骨
        for n, t0, t1, l0, l1, a0, a1, wid, back in rows:
            for i in range(n):
                t = t0 + (t1 - t0) * i / (n - 1); bx, bz = arm(t)
                ln = (l0 + (l1 - l0) * i / (n - 1)) * rnd.uniform(.94, 1.04)
                ang = math.radians(a0 + (a1 - a0) * i / (n - 1)); d = (math.cos(ang) * s, -math.sin(ang))
                feather(st, P(bx + d[0] * ln * 0.45, bz + d[1] * ln * 0.45, back + i * 0.12 + abs(bx) * 0.15), ln, wid, -math.atan2(d[1], d[0]), s * rnd.uniform(.25, .45))


def feather(mat, loc, ln, wid, rot, tilt=0.0):
    """一根石雕羽毛：扁的橢圓，稍微側轉一點，每根受光不同才分得出一根一根"""
    wid = max(wid, ln / 3.2)
    return blob(mat, loc, (ln / 2 * U, 1.7 * U, wid / 2 * U), (tilt, rot, 0), 24)


def demon():
    fe = iron_mat()
    ring(fe, R + 4, 5.8)                 # 鐵環
    ring(fe, R + 4, 2.2, y=-4.6)         # 前面的邊
    for i in range(24):                  # 鉚釘
        a = i / 24 * math.tau
        blob(fe, P(math.cos(a) * (R + 4.5), math.sin(a) * (R + 4.5), -6.2), (1.5 * U, 1.5 * U, 1.5 * U), seg=10)
    for s in (-1, 1):                    # 兩支彎角：從環的左上、右上長出來，往外彎再往上翹
        a = math.radians(90 - 42 * s)
        bx, bz = math.cos(a) * (R + 6), math.sin(a) * (R + 6)
        pts = [(0, 0), (7, 9), (13, 24), (14, 42), (10, 57), (3, 68)]   # 往上彎，不往旁邊張太開
        tube(fe, [P(bx + s * dx, bz + dz, 2) for dx, dz in pts], [1, .85, .65, .45, .25, .02], 7.5)
        for k in range(3):               # 角根部一圈一圈的紋（像角的節）
            t = k * 0.07
            px, pz = bx + s * 7 * t * 7, bz + 9 * t * 7
            ring_o = ring(fe, 6.6 - k, 1.0); ring_o.location = P(px, pz, 2); ring_o.rotation_euler = (math.radians(90), math.atan2(9, 7) * s, 0)
    for i in range(7):                   # 下緣的尖刺
        a = math.radians(210 + i * 20)
        bx, bz = math.cos(a) * (R + 8), math.sin(a) * (R + 8)
        L = 13 if i == 3 else 9 + (i % 2) * 2
        tube(fe, [P(bx, bz, 0), P(bx + math.cos(a) * L, bz + math.sin(a) * L, 0)], [1, .02], 2.6)


# ---------- 石雕惡魔（蹲在魔力球上） ----------
from mathutils import Quaternion
def statue_mat(light=False):
    """深灰的石雕：比墓碑乾淨，凹處比較黑，凸起的地方磨亮一點"""
    m = Mat('statue'); co = m.n('ShaderNodeTexCoord').outputs['Object']; geo = m.n('ShaderNodeNewGeometry')
    fine, mid = m.noise(70, 6, .7, co), m.noise(16, 5, .6, co)
    ao = m.n('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.06
    col = m.mix(m.ramp(mid, .35, .7), (.2, .19, .17), (.42, .4, .36)) if light else m.mix(m.ramp(mid, .35, .7), (.05, .048, .046), (.13, .125, .118))  # 天使：淺色風化石；惡魔：深灰黑
    col = m.mix(m.ramp(fine, .55, .72), col, (.05, .049, .047))
    col = m.mix(m.ramp(ao.outputs['AO'], .25, .95), (.006, .006, .006), col)   # 凹處很黑，形狀才看得出來
    return m.finish(col, .78, m.bump(fine, .0008, normal=m.bump(mid, .002, .5)))


GROW = 1.45  # metaball 看得到的表面比影響範圍小，半徑要放大一點
class Meta:
    def __init__(self, mat):
        self.mb = bpy.data.metaballs.new('body'); self.mb.resolution = 0.005; self.mb.render_resolution = 0.0025; self.mb.threshold = 0.6
        self.o = bpy.data.objects.new('body', self.mb); bpy.context.scene.collection.objects.link(self.o); self.mb.materials.append(mat)
    def ball(self, c, r, k=2.0):
        e = self.mb.elements.new(); e.type = 'BALL'; e.co = P(*c); e.radius = r * GROW * U; e.stiffness = k; return e
    def ell(self, c, r, sx, sy, sz, rot=None, k=2.0):
        e = self.mb.elements.new(); e.type = 'ELLIPSOID'; e.co = P(*c); e.radius = GROW * U; e.stiffness = k
        e.size_x, e.size_y, e.size_z = sx, sy, sz   # 橢圓三個方向的半徑（介面像素）
        if rot: e.rotation = rot
        return e
    def cap(self, a, b, r, k=2.0):   # 從 a 到 b 的一段肢體
        a, b = P(*a), P(*b); e = self.mb.elements.new(); e.type = 'CAPSULE'; e.co = (a + b) / 2; e.radius = r * GROW * U; e.stiffness = k
        e.size_x = (b - a).length / 2; e.rotation = Vector((1, 0, 0)).rotation_difference(b - a); return e


def p3(x, z, y=0.0): return P(x, z, y)


def membrane(mat, pts):
    """翅膀的皮膜：幾個點圍成的一片，薄薄有厚度"""
    me = bpy.data.meshes.new('wing'); vs = [P(*q) for q in pts]; c = sum(vs, Vector()) / len(vs)
    me.from_pydata([c] + vs, [], [(0, i + 1, i + 2) for i in range(len(vs) - 1)])
    o = bpy.data.objects.new('wing', me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
    o.modifiers.new('t', 'SOLIDIFY').thickness = 1.2 * U
    sub = o.modifiers.new('s', 'SUBSURF'); sub.levels = sub.render_levels = 2
    for f in me.polygons: f.use_smooth = True
    return o


def gargoyle():
    global EYE
    em = Mat('eye'); EYE = em.finish((1, .2, .05), .5); em.bsdf.inputs['Emission Color'].default_value = (1, .25, .04, 1); em.bsdf.inputs['Emission Strength'].default_value = 18
    st = statue_mat(); m = Meta(st)
    # 座標：x 往右、z 往上、y 往後（負的是朝鏡頭）。牠蹲在球頂上，雙手抓著球的兩側，頭往前低
    for s in (-1, 1):
        m.cap((s * 11, 37, -2), (s * 21, 55, -14), 5.5)            # 小腿：腳踩球頂，膝蓋往前
        m.cap((s * 21, 55, -14), (s * 9, 50, 3), 7.5)              # 大腿：膝蓋往後到屁股
        m.ell((s * 12, 38, -6), 5, 7, 5, 3)                        # 腳掌
        for t in (-1, 0, 1): m.cap((s * (12 + t * 3), 37, -8), (s * (12 + t * 4.5), 35, -14), 1.6, 1.0)  # 腳趾
        m.cap((s * 15, 79, -3), (s * 31, 60, -10), 5.2)            # 上臂
        m.cap((s * 31, 60, -10), (s * 33, 30, -16), 4.4)           # 前臂往下伸
        m.ell((s * 32, 25, -17), 4.5, 4, 3, 5)                     # 手掌抓著球
        for t in (-1, 0, 1): m.cap((s * (31 + t * 2.5), 23, -17), (s * (29 + t * 3), 14, -19), 1.4, 1.0)  # 手指
        for t in (-1, 0, 1): tube(st, [p3(s * (29 + t * 3), 14.5, -19), p3(s * (27 + t * 3.5), 8, -21)], [1, .02], 1.1)  # 長爪
        m.ell((s * 13, 80, -2), 7, 6, 6, 6)                        # 肩膀
    m.ell((0, 56, 1), 12, 13, 10, 11)                              # 腰、屁股
    m.ell((0, 72, -4), 14, 15, 11, 13, Quaternion(Vector((1, 0, 0)), math.radians(-20)))  # 胸口往前傾
    m.ell((0, 64, -8), 8, 8, 6, 8)                                 # 肚子
    m.cap((0, 82, -8), (0, 87, -14), 6)                            # 脖子
    m.ball((0, 89, -17), 9.5)                                      # 頭
    m.ell((0, 85, -25), 6, 6, 6, 5)                                # 口鼻往前突
    for s in (-1, 1):
        m.ell((s * 4.5, 92.5, -23), 1, 5, 3, 2.2, Quaternion(Vector((0, 1, 0)), math.radians(-28 * s)))  # 往中間壓下來的眉骨：皺眉
        m.ell((s * 6, 81, -24), 3, 4, 3, 3)                        # 下巴兩側
        tube(st, [p3(s * 6, 96, -15), p3(s * 16, 104, -12), p3(s * 25, 116, -11), p3(s * 27, 129, -17), p3(s * 22, 135, -24)], [1, .8, .55, .3, .02], 4.2)  # 大角：往外再往前勾
        tube(st, [p3(s * 3.5, 83, -27), p3(s * 3.2, 78, -28)], [1, .03], 1.3)     # 獠牙
        tube(st, [p3(s * 14, 85, -6), p3(s * 20, 96, -2)], [1, .02], 2.6)          # 肩上的尖刺
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1.5 * U, location=P(s * 3.8, 89.5, -25.5))   # 發紅光的眼睛
        bpy.context.object.data.materials.append(st if EYES_OFF else EYE)   # 眼睛關掉：普通的石頭
        tube(st, [p3(s * 9, 92, -19), p3(s * 14, 94, -18), p3(s * 17, 95, -16)], [1, .5, .03], 1.6)       # 耳朵尖
        # 翅膀：從背上往上舉，再往外、往下收
        bone = [p3(s * 10, 80, 8), p3(s * 22, 100, 12), p3(s * 34, 112, 14), p3(s * 44, 108, 14)]
        tube(st, bone, [1, .8, .6, .3], 2.6)
        for end in ((s * 50, 70, 14), (s * 44, 58, 13), (s * 34, 62, 12)):   # 翅膀的指骨往下垂
            tube(st, [bone[3], p3(*end[:1], end[1], end[2])], [.6, .1], 2.4)
        membrane(st, [(s * 10, 78, 9), (s * 22, 100, 12), (s * 34, 112, 14), (s * 44, 108, 14), (s * 50, 70, 14), (s * 46, 66, 13.5), (s * 44, 58, 13), (s * 38, 62, 12.5), (s * 34, 62, 12), (s * 20, 64, 10)])
    for i, (z, y) in enumerate(((84, 6), (74, 10), (64, 11))):     # 背上一排尖刺
        tube(st, [p3(0, z, y), p3(0, z + 6, y + 7)], [1, .02], 2.4 - i * 0.4)
    tube(st, [p3(-4, 50, 10), p3(-24, 44, 14), p3(-40, 34, 10), p3(-44, 16, 4), p3(-38, 6, 0)], [1, .8, .6, .4, .05], 3.4)  # 尾巴垂在球的左邊
    # 球本身：一圈很細的石邊（球由遊戲畫，這裡只留邊緣）
    ring(st, R + 1.5, 2.2)


def robe(mat):
    me = bpy.data.meshes.new('robe'); vs, fs = [], []; N, L = 48, 14
    for j in range(L + 1):
        h = j / L
        for i in range(N):
            th = i / N * math.tau; rr = (25 - 16 * h ** 0.8) * (1 + 0.16 * math.sin(th * 11) * (1 - h) ** 0.7)   # 越下面越寬、褶子越深
            x, y = math.cos(th) * rr, math.sin(th) * rr * 0.62 - 4
            z0 = math.sqrt(max(0.0, 38 ** 2 - x * x)) - 1   # 下緣貼著球的弧度
            vs.append(P(x, z0 + (74 - z0) * h, y))
    for j in range(L):
        for i in range(N): fs.append((j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i))
    me.from_pydata(vs, [], fs); me.materials.append(mat)
    for f in me.polygons: f.use_smooth = True
    o = bpy.data.objects.new('robe', me); bpy.context.scene.collection.objects.link(o)
    o.modifiers.new('t', 'SOLIDIFY').thickness = 1.5 * U
    sub = o.modifiers.new('s', 'SUBSURF'); sub.levels = sub.render_levels = 2
    return o


# ---------- 天使石像（跪在生命球上） ----------
def angel_statue():
    st = statue_mat(True); m = Meta(st); rnd = random.Random(11)
    # 跪在球頂：長袍蓋住腿、垂在球上；雙手往下扶著球的兩側；頭微低；背後一對羽毛翅膀往上舉
    robe(st)                                                       # 長袍：像鐘一樣蓋下來，下緣貼著球頂的弧度
    m.ell((0, 72, -1), 1, 11, 8, 12)                               # 身體
    m.ell((0, 80, -2), 1, 13, 7.5, 5)                              # 肩膀
    m.cap((0, 83, -2), (0, 87, -6), 3.6)                           # 脖子往前彎
    m.ell((0, 89, -11), 1, 6.4, 7, 7.6)                            # 頭：低下來看著球
    m.ell((0, 93, -6), 1, 7.8, 7, 7.2)                             # 頭髮在後面
    for s in (-1, 1):
        m.cap((s * 6.5, 92, -6), (s * 8, 82, -2), 3.2)             # 垂到肩上的頭髮
        m.cap((s * 12, 80, -2), (s * 13, 66, -12), 4.2)            # 上臂往下
        m.cap((s * 13, 66, -12), (s * 2.2, 76, -19), 3.6)          # 前臂往中間抬到胸前
        m.ell((s * 1.6, 81, -20), 1, 2, 2.4, 6)                    # 雙手合十
        m.ell((s * 15, 63, -12), 1, 5, 5, 5)                       # 袖口垂下來
    if HALO_OFF:   # 光環關掉：一圈普通的石頭
        halo = ring(st, 10, 1.3); halo.location = P(0, 100, 2); halo.rotation_euler = (math.radians(70), 0, 0)
    else:
        GW = float(os.environ.get('HALO_GW', '5'))   # 光環外圍橘紅光的寬度
        hm = Mat('halo'); HALO = hm.finish((1, .2, .05), .5)   # 光環：跟惡魔眼睛一模一樣的發光材質（左右對稱）
        hm.bsdf.inputs['Emission Color'].default_value = tuple(float(x) for x in os.environ.get('HALO_COL', '1,.42,.05').split(',')) + (1,)   # 調成惡魔眼睛看起來的平均顏色（眼睛很小，大多是偏橘的過渡色）
        nt = hm.m.node_tree if hasattr(hm, 'm') else HALO.node_tree   # 亮度：正對鏡頭的中間最亮（接近白），往邊緣變暗 → 邊緣是細細的橘紅色，跟眼睛一樣
        lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = .5
        pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = float(os.environ.get('HALO_POW', '1'))
        mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY_ADD'; mul.inputs[1].default_value = float(os.environ.get('HALO_K', '1')); mul.inputs[2].default_value = .2
        inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1
        nt.links.new(lw.outputs['Facing'], inv.inputs[1]); nt.links.new(inv.outputs[0], pw.inputs[0]); nt.links.new(pw.outputs[0], mul.inputs[0]); nt.links.new(mul.outputs[0], hm.bsdf.inputs['Emission Strength'])
        halo = ring(HALO, 10, 1.3); halo.location = P(0, 100, 2); halo.rotation_euler = (math.radians(70), 0, 0)  # 頭後的光環
        halo.visible_diffuse = halo.visible_glossy = halo.visible_transmission = halo.visible_shadow = False   # 光環只給鏡頭看，不照亮翅膀和頭
        # 光環後面一片橘紅色的光：亮圈擋住的地方看不到，只在亮圈外面露出一圈橘紅（跟惡魔眼睛周圍的光一樣）
        bpy.ops.mesh.primitive_circle_add(vertices=96, radius=(10 + GW) * U, fill_type='TRIFAN'); ag = bpy.context.object   # 一整片圓盤，中間透明
        ag.location = halo.location + Vector((0, 1.6 * U, 0)); ag.rotation_euler = halo.rotation_euler
        gm = bpy.data.materials.new('haloglow'); gm.use_nodes = True; nt2 = gm.node_tree; nt2.nodes.clear()
        o2 = nt2.nodes.new('ShaderNodeOutputMaterial'); mx = nt2.nodes.new('ShaderNodeMixShader'); tr = nt2.nodes.new('ShaderNodeBsdfTransparent')
        em2 = nt2.nodes.new('ShaderNodeEmission'); em2.inputs['Color'].default_value = (1, .26, .02, 1); em2.inputs['Strength'].default_value = float(os.environ.get('HALO_GLOW', '2.6'))
        tc = nt2.nodes.new('ShaderNodeTexCoord'); ln = nt2.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
        d = nt2.nodes.new('ShaderNodeMath'); d.operation = 'SUBTRACT'; d.inputs[1].default_value = 10 * U
        ab = nt2.nodes.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'
        k = nt2.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = -1 / (GW * U); k.inputs[2].default_value = 1; k.use_clamp = True
        sq = nt2.nodes.new('ShaderNodeMath'); sq.operation = 'POWER'; sq.inputs[1].default_value = float(os.environ.get('HALO_FALL', '1.6'))
        for a, b in ((tc.outputs['Object'], ln.inputs[0]), (ln.outputs['Value'], d.inputs[0]), (d.outputs[0], ab.inputs[0]), (ab.outputs[0], k.inputs[0]), (k.outputs[0], sq.inputs[0]),
                     (sq.outputs[0], mx.inputs[0]), (tr.outputs[0], mx.inputs[1]), (em2.outputs[0], mx.inputs[2]), (mx.outputs[0], o2.inputs[0])): nt2.links.new(a, b)
        ag.data.materials.append(gm); ag.visible_diffuse = ag.visible_glossy = ag.visible_transmission = ag.visible_shadow = False
    for s in (-1, 1):                                              # 翅膀：從背上往上舉，再往外、往下彎，把球圍在中間
        pts = [(10, 84), (28, 104), (42, 102), (50, 80), (50, 52)]
        arm = lambda t: (s * (pts[min(3, int(t * 4))][0] + (pts[min(4, int(t * 4) + 1)][0] - pts[min(3, int(t * 4))][0]) * (t * 4 - min(3, int(t * 4)))),
                         pts[min(3, int(t * 4))][1] + (pts[min(4, int(t * 4) + 1)][1] - pts[min(3, int(t * 4))][1]) * (t * 4 - min(3, int(t * 4))))
        tube(st, [P(s * x, z, 9) for x, z in pts], [1, .9, .8, .6, .35], 3.8)
        rows = [(9, .3, 1.0, 30, 50, 80, 100, 12, 14.0),   # 最後面最長的飛羽：往下垂，貼著球的外側
                (8, .1, .95, 20, 32, 70, 96, 11, 11.0),     # 中間一層
                (10, 0, 1.0, 11, 15, 60, 92, 8, 8.6)]       # 前面的覆羽
        for n, t0, t1, l0, l1, a0, a1, wid, back in rows:
            for i in range(n):
                t = t0 + (t1 - t0) * i / (n - 1); bx, bz = arm(t)
                ln = (l0 + (l1 - l0) * i / (n - 1)) * rnd.uniform(.94, 1.04)
                ang = math.radians(a0 + (a1 - a0) * i / (n - 1)); d = (math.cos(ang) * s, -math.sin(ang))
                feather(st, P(bx + d[0] * ln * 0.45, bz + d[1] * ln * 0.45, back + i * 0.12), ln, wid, -math.atan2(d[1], d[0]), s * rnd.uniform(.25, .45))
    ring(st, R + 1.5, 2.2)


def build(name, fn):
    sc = reset(); fn(); light(fn in (gargoyle, angel_statue)); front_view()
    shoot(sc, name, W, H, CX, CY, RES)
    png = os.path.join(TMP, name + '.png'); os.makedirs(DST, exist_ok=True)
    subprocess.run([FF, '-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '90', '-pix_fmt', 'yuva420p', os.path.join(DST, name + '.webp')], check=True)
    box = json.load(open(os.path.join(TMP, 'manifest.json')))[name]
    print('ORBFRAME', name, json.dumps(box), flush=True)


for n in WHICH:
    HALO_OFF, EYES_OFF = n == 'seraphoff', n == 'gargoyleoff'
    build('orb_' + n, {'angel': angel, 'demon': demon, 'gargoyle': gargoyle, 'seraph': angel_statue, 'seraphoff': angel_statue, 'gargoyleoff': gargoyle}[n])

# 算出拿劍骷髏的走路、站立圖，並更新 skeleton.js 最下面的對照表
# 用法：blender -b -P tools/render_skeleton.py
# 模型來自 Fab（標準授權），只放算好的圖，模型檔不放進專案
import bpy, sys, math, json, os
from mathutils import Vector, Matrix
E='D:/Work/UE5/AbyssMage_temp/export/'; OUT='D:/Work/UE5/AbyssMage_temp/render/'; os.makedirs(OUT,exist_ok=True)

info=json.load(open(E+'info.json')); MATS={k.split('.')[-1]:v for k,v in info['mats'].items()}
FULL={0:'SK_Skeleton_base',1:'SK_SKnigh_01_full',2:'SK_SKnigh_02_full',3:'SK_SKnight_full_03',4:'SK_SKnight_full_04',5:'SK_SKnight_full_05',6:'SK_SKnight_full_06',7:'SK_SKnight_07_full'}
ARM={1:'Armor_1',2:'armor_2',3:'amor_3',4:'Armor4',5:'armor_5',6:'armor_6',7:'armor_7'}
def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
    sc.cycles.device='GPU'; sc.cycles.samples=128; sc.cycles.use_denoising=True; sc.view_settings.view_transform='Standard'
    sc.render.film_transparent=True; sc.render.image_settings.color_mode='RGBA'; sc.cycles.transparent_max_bounces=16
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.86,.93,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.85
    return sc
class M:
    def __init__(s,name):
        s.m=bpy.data.materials.new(name); s.m.use_nodes=True; s.t=s.m.node_tree; s.t.nodes.clear()
        s.b=s.n('ShaderNodeBsdfPrincipled'); o=s.n('ShaderNodeOutputMaterial'); s.l(s.b.outputs[0],o.inputs[0])
    def n(s,k): return s.t.nodes.new(k)
    def l(s,a,b): s.t.links.new(a,b)
    def tex(s,f,srgb=False):
        q=E+'tex2k/'+f+'.png'; im=bpy.data.images.load(q if os.path.exists(q) else E+'tex/'+f+'.png',check_existing=True)
        if im.size[0]>2048: im.scale(2048,2048)
        im.colorspace_settings.name='sRGB' if srgb else 'Non-Color'
        x=s.n('ShaderNodeTexImage'); x.image=im; return x.outputs[0]
    def ch(s,f,i): x=s.n('ShaderNodeSeparateColor'); s.l(s.tex(f),x.inputs[0]); return x.outputs[i]
    def mix(s,fac,a,b,mode='MIX',k=1.):
        x=s.n('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type=mode; x.clamp_factor=True
        if hasattr(fac,'links') or not isinstance(fac,(int,float)):
            q=s.n('ShaderNodeMath'); q.operation='MULTIPLY'; s.l(fac,q.inputs[0]); q.inputs[1].default_value=k; s.l(q.outputs[0],x.inputs[0])
        else: x.inputs[0].default_value=fac
        for v,i in ((a,6),(b,7)):
            if isinstance(v,(list,tuple)): x.inputs[i].default_value=(*v[:3],1)
            else: s.l(v,x.inputs[i])
        return x.outputs[2]
    def std(s,nrm,orm,rough,metal=None):
        c=s.n('ShaderNodeSeparateColor'); s.l(s.tex(orm),c.inputs[0]); r=s.n('ShaderNodeMath'); r.operation='MULTIPLY'; r.use_clamp=True; s.l(c.outputs[1],r.inputs[0]); r.inputs[1].default_value=rough
        s.l(r.outputs[0],s.b.inputs['Roughness']); s.l(c.outputs[2],s.b.inputs['Metallic'])
        g=s.n('ShaderNodeSeparateColor'); s.l(s.tex(nrm),g.inputs[0]); iv=s.n('ShaderNodeMath'); iv.operation='SUBTRACT'; iv.inputs[0].default_value=1; s.l(g.outputs[1],iv.inputs[1])
        cc=s.n('ShaderNodeCombineColor'); s.l(g.outputs[0],cc.inputs[0]); s.l(iv.outputs[0],cc.inputs[1]); s.l(g.outputs[2],cc.inputs[2])
        nm=s.n('ShaderNodeNormalMap'); s.l(cc.outputs[0],nm.inputs[1]); s.l(nm.outputs[0],s.b.inputs['Normal'])
def bone():
    d=MATS['MI_Skeleton_Inst']; v,k=d['vec'],d['scalar']; m=M('bone'); T=m.tex('S0_T_skeleton_BaseColor',True); C='S0_T_curva_dirt_dirt2'
    c=m.mix(1.,T,v['base'],'MULTIPLY'); c=m.mix(m.ch(C,0),c,m.mix(1.,T,v['curvature'],'MULTIPLY'),k=k['curvarure'])
    c=m.mix(m.ch(C,1),c,v['dirt'],k=k['dirt']); c=m.mix(m.ch(C,2),c,v['dirt_1'],k=k['dirt_1']); m.l(c,m.b.inputs['Base Color'])
    m.std('S0_T_skeleton_Normal','S0_T_skeleton_OcclusionRoughnessMetallic',k['roug'])
    e=m.mix(1.,m.tex('S0_T_skeleton_Emissive',True),v['emis'],'MULTIPLY'); m.l(e,m.b.inputs['Emission Color']); m.b.inputs['Emission Strength'].default_value=k['emis']*2
    return m.m
def files(i): return [f[:-4] for f in os.listdir(E+'tex') if f.startswith('S%d_'%i)]
def mask(i,word,armor=True):
    for f in files(i):
        if 'BaseColor' in f or 'Normal' in f or 'Occl' in f or (armor and f[3:] in ('T_metal_curva_color2','T_color3_dirt_dirt2','T_metal_rope_dirt')): continue
        p=[x for x in f[3:].split('_')[1:] if x]
        if word in p: return f,p.index(word)
def armor(i):
    d=MATS['MI_SKnigh_0%d_armor_Inst'%i]; v,k=d['vec'],d['scalar']; m=M('armor%d'%i); P='S%d_T_%s_'%(i,ARM[i]); T=m.tex(P+'BaseColor',True)
    mul=lambda c: m.mix(1.,T,c,'MULTIPLY'); c=mul(v['base'])
    def lay(word,col,s=1.):
        nonlocal c
        q=mask(i,word)
        if q and col in v and s: c=m.mix(m.ch(*q),c,mul(v[col]),k=s)
    lay('color2','2 color',k.get('2 color',1.)); lay('color3','3 color'); lay('damage','damage')
    lay('curvabase','curvature base',k.get('curvature base',0)); lay('curva','curvature base',k.get('curvature base',0))
    lay('curvabase2','curva base 2',k.get('curvature base_2',0)); lay('curva2','curvature base_2',k.get('curvature base_2',0))
    lay('belt','belts'); lay('curvabelt','curvature belts',k.get('curvature belts',0)); lay('metal','metal'); lay('metalCurva','curvature metal',k.get('curvature metal',0))
    q=mask(i,'dirt'); c=m.mix(m.ch(*q),c,v['dirt'],k=k['dirt']*.8); m.l(c,m.b.inputs['Base Color'])
    m.std(P+'Normal',P+'OcclusionRoughnessMetallic',min(1.3,k['roug']))
    q=mask(i,'opas')
    if q: iv=m.n('ShaderNodeMath'); iv.operation='SUBTRACT'; iv.inputs[0].default_value=1; m.l(m.ch(*q),iv.inputs[1]); m.l(iv.outputs[0],m.b.inputs['Alpha'])
    return m.m
def weapon(i,name):
    d=MATS[name]; v,k=d['vec'],d['scalar']; m=M(name)
    if i==7:
        P='S7_T_weapon_arb_'; T=m.tex(P+'BaseColor',True); mul=lambda c:m.mix(1.,T,c,'MULTIPLY'); C='S7_T_metal_rope_dirt'
        c=mul(v['wood']); c=m.mix(m.ch(C,0),c,mul(v['metal'])); c=m.mix(m.ch(C,1),c,mul(v['rope'])); c=m.mix(m.ch(C,2),c,v['dirt'],k=k['dirt']*.8); r=k['roug']
    else:
        P='S1_T_weapon_'; T=m.tex(P+'BaseColor',True); mul=lambda c:m.mix(1.,T,c,'MULTIPLY'); C,D='S1_T_metal_curva_color2','S1_T_color3_dirt_dirt2'
        c=mul(v['wood']); c=m.mix(m.ch(C,0),c,mul(v['metal'])); c=m.mix(m.ch(C,2),c,mul(v['color 2']),k=k['color 2']); c=m.mix(m.ch(D,0),c,mul(v['color 3']),k=k['color 3'])
        c=m.mix(m.ch(D,1),c,v['dirt'],k=k['dirt']*.8); c=m.mix(m.ch(D,2),c,v['dirt 2'],k=k['dirt 2']*.8); r=k['rougness']
    m.l(c,m.b.inputs['Base Color']); m.std(P+'Normal',P+'OcclusionRoughnessMetallic',min(1.3,r)); return m.m
def old_sword():
    '''1 號的長劍，改成從墳墓裡挖出來的樣子：木柄變暗褐、刀身鏽蝕'''
    d=MATS['MI_weapon_01_Inst']; MATS['OLD']={'vec':dict(d['vec'],wood=[.16,.10,.06,1],metal=[1.0,.95,.86,1],dirt=[.05,.028,.014,1]),'scalar':dict(d['scalar'],**{'dirt':.5,'dirt 2':.5,'rougness':1.7})}
    mat=weapon(1,'OLD'); t=mat.node_tree; b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED'); new=t.nodes.new
    co=new('ShaderNodeTexCoord'); ns=new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value=.16; ns.inputs['Detail'].default_value=9; ns.inputs['Roughness'].default_value=.72; t.links.new(co.outputs['Object'],ns.inputs['Vector'])
    rp=new('ShaderNodeMapRange'); rp.inputs[1].default_value=.42; rp.inputs[2].default_value=.60; rp.inputs[4].default_value=.85; t.links.new(ns.outputs[0],rp.inputs[0])
    src=b.inputs['Base Color'].links[0].from_socket; mx=new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[7].default_value=(.13,.062,.03,1); t.links.new(rp.outputs[0],mx.inputs[0]); t.links.new(src,mx.inputs[6]); t.links.new(mx.outputs[2],b.inputs['Base Color'])
    ms=b.inputs['Metallic'].links[0].from_socket; q=new('ShaderNodeMath'); q.operation='SUBTRACT'; q.use_clamp=True; t.links.new(ms,q.inputs[0]); mm=new('ShaderNodeMath'); mm.operation='MULTIPLY_ADD'; mm.inputs[1].default_value=.6; mm.inputs[2].default_value=.4; t.links.new(rp.outputs[0],mm.inputs[0]); t.links.new(mm.outputs[0],q.inputs[1]); t.links.new(q.outputs[0],b.inputs['Metallic'])
    return mat
def imp(f):
    old=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=E+f+'.fbx'); return [o for o in bpy.data.objects if o not in old]
WRIST=-28; TIP=.20; HOOK=None
FING=['thumb','index','middle','ring','pinky']
def build(i,anim='Anim_walk',frame=8,curl=None,sword=True,grip_off=(0,0,0)):
    """回傳一個可以整個旋轉的父物件"""
    new=imp('anim/'+anim); act=next(o for o in new if o.type=='ARMATURE').animation_data.action
    for o in new: bpy.data.objects.remove(o)
    for fc in [c for c in act.fcurves if not c.data_path.startswith('pose.bones')]: act.fcurves.remove(fc)   # 整體的縮放不要重複套
    new=imp('mesh/'+FULL[i]); arm=next(o for o in new if o.type=='ARMATURE'); me=next(o for o in new if o.type=='MESH')
    if curl:   # 右手手指自己擺，不跟動作
        for fc in [c for c in act.fcurves if any(f'"{f}_0' in c.data_path and '_r"' in c.data_path for f in FING)]: act.fcurves.remove(fc)
    arm.animation_data_create(); arm.animation_data.action=act; bpy.context.scene.frame_set(int(frame),subframe=frame-int(frame)); bpy.context.view_layer.update()
    if curl:
        from mathutils import Quaternion
        for nm,(ax,ang) in curl.items(): pb=arm.pose.bones[nm]; pb.rotation_mode='QUATERNION'; pb.rotation_quaternion=Quaternion(ax,math.radians(ang))
        bpy.context.view_layer.update()
    if i==0 and sword:   # 手腕往外轉，劍才不會擦到大腿；先把姿勢固定住，算圖時才不會跳回去
        keep={b.name:b.matrix_basis.copy() for b in arm.pose.bones}; arm.animation_data_clear()
        for b_ in arm.pose.bones: b_.matrix_basis=keep[b_.name]
        bpy.context.view_layer.update()
        if HOOK: HOOK(arm)
        h=arm.pose.bones['hand_r']; w=arm.matrix_world; o_=(w@h.matrix).translation
        h.matrix=w.inverted()@Matrix.Translation(o_)@Matrix.Rotation(math.radians(WRIST),4,'Z')@Matrix.Translation(-o_)@w@h.matrix; bpy.context.view_layer.update()
        if HOOK:     # 劍很重：劍尖往下垂到離地不遠
            P_=lambda n:arm.matrix_world@arm.pose.bones[n].head; cv_=lambda f:(P_(f+'_01_r')+P_(f+'_02_r')+P_(f+'_03_r'))/3
            ax=(cv_('index')-cv_('pinky')).normalized(); c_=(cv_('index')+cv_('pinky'))/2; fl=Vector((ax.x,ax.y,0)).normalized(); dn=max(-.9,-(c_.z-TIP)/1.07); want=fl*math.sqrt(1-dn*dn)+Vector((0,0,dn))
            q_=ax.rotation_difference(want).to_matrix().to_4x4(); o_=(w@h.matrix).translation; h.matrix=w.inverted()@Matrix.Translation(o_)@q_@Matrix.Translation(-o_)@w@h.matrix; bpy.context.view_layer.update()
    b=bone(); a=armor(i) if i else None
    for s in me.material_slots: s.material=b if s.material.name.lower().startswith(('skeleton','fbx default')) else a
    P=lambda n:arm.matrix_world@arm.pose.bones[n].head
    parts=[]
    if i or sword:
        def place(f,mat,org,z,y,at=Vector((0,0,0))):
            o=next(o for o in imp('mesh/'+f) if o.type=='MESH'); w=o.matrix_world.copy(); o.modifiers.clear(); o.parent=None
            z=z.normalized(); y=(y-z*y.dot(z)).normalized(); x=y.cross(z); R=Matrix((x,y,z)).transposed().to_4x4()
            o.matrix_world=Matrix.Translation(org)@R@Matrix.Translation(at)@w
            for s in o.material_slots: s.material=mat
            parts.append(o); return o
        wm=weapon(i,'MI_weapon_0%d_Inst'%(i or 1)); fwd=Vector((P('ball_l')-P('foot_l')).to_tuple()); fwd.z=0; fwd.normalize()
        h=P('hand_r'); k=(P('index_01_r')+P('pinky_01_r'))/2; grip=k*.85+(P('middle_02_r'))*.15; up=P('index_01_r')-P('pinky_01_r'); palm=(k-h)
        if i==7: place('SK_weapon',wm,grip+Vector((0,0,.03)),Vector((0,0,1)),-(fwd+Vector((0,0,-.45))))
        elif i==0:
            cv=lambda f:(P(f+'_01_r')+P(f+'_02_r')+P(f+'_03_r'))/3      # 拳頭中間的空洞
            ax=(cv('index')-cv('pinky')).normalized(); c=(cv('index')+cv('middle')+cv('ring')+cv('pinky'))/4
            place('SK_weapon_01',old_sword(),c+ax*grip_off[0]+palm.normalized()*grip_off[1],ax,palm); o=parts[-1]; o.data=o.data.copy()
            for v_ in o.data.vertices:
                if v_.co.z>9: v_.co.y*=1.35; v_.co.x*=1.2; v_.co.z=9+(v_.co.z-9)*1.06
        else:
            place('SK_weapon_0%d'%i,wm,grip,up,palm)
            h=P('hand_l'); k=(P('index_01_l')+P('pinky_01_l'))/2; side=fwd.cross(Vector((0,0,-1)))
            if side.dot(P('hand_l')-P('pelvis'))<0: side=-side
            sm=weapon(1,'MI_Shield_01_Inst_Inst') if i==1 else wm
            place('SK_shield_0%d'%i,sm,k+side*.03,Vector((0,0,1))+fwd*.12,-(side*.45+fwd*.9))
    root=bpy.data.objects.new('root%d'%i,None); bpy.context.scene.collection.objects.link(root)
    f=P('ball_l')-P('foot_l')+P('ball_r')-P('foot_r'); root['arm']=arm.name; root['parts']=[p.name for p in parts]; root['fwd']=math.atan2(f.y,f.x)
    for o in [arm]+parts:
        while o.parent: o=o.parent
        w=o.matrix_world.copy(); o.parent=root; o.matrix_world=w
    bpy.context.view_layer.update(); return root
def sun(d,p,ang=.25,col=(1,.95,.88)):
    l=bpy.data.lights.new('s','SUN'); l.energy=p; l.angle=ang; l.color=col; o=bpy.data.objects.new('s',l); bpy.context.scene.collection.objects.link(o); o.rotation_euler=Vector(d).to_track_quat('-Z','Y').to_euler()
def cam(loc,rot,w):
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=w; c.sensor_fit='HORIZONTAL'; o=bpy.data.objects.new('c',c); bpy.context.scene.collection.objects.link(o); o.location=loc; o.rotation_euler=rot; bpy.context.scene.camera=o
def face(root,deg): root.rotation_euler.z=math.radians(deg)-root['fwd']   # 角度：-90 = 面向鏡頭

# ---------- 髒骨頭、沉重的走路 ----------
WALK_REACH=1.25; SWORD_YAW=-32
def dirty_bone(sc=.46):
    d=MATS['MI_Skeleton_Inst']; k=d['scalar']; m=M('bone'); n=m.n; l=m.l; T=m.tex('S0_T_skeleton_BaseColor',True); C='S0_T_curva_dirt_dirt2'
    co=n('ShaderNodeTexCoord').outputs['Generated']; sep=n('ShaderNodeSeparateXYZ'); l(co,sep.inputs[0])
    def noise(s,det=8,rough=.65,off=0):
        mp=n('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,.35,1.8); mp.inputs['Location'].default_value=(off,)*3; l(co,mp.inputs[0])
        x=n('ShaderNodeTexNoise'); x.inputs['Scale'].default_value=s; x.inputs['Detail'].default_value=det; x.inputs['Roughness'].default_value=rough; l(mp.outputs[0],x.inputs['Vector']); return x.outputs[0]
    def mr(v,a,b,c=0,e=1):
        x=n('ShaderNodeMapRange'); x.inputs[1].default_value=a; x.inputs[2].default_value=b; x.inputs[3].default_value=c; x.inputs[4].default_value=e; l(v,x.inputs[0]); return x.outputs[0]
    def op(o,a,b):
        x=n('ShaderNodeMath'); x.operation=o; x.use_clamp=True
        for i,v in enumerate((a,b)):
            if isinstance(v,(int,float)): x.inputs[i].default_value=v
            else: l(v,x.inputs[i])
        return x.outputs[0]
    ao=n('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value=.07*sc; ao.samples=8; cav=mr(ao.outputs['AO'],.9,.35)
    n1=noise(9); n2=noise(26,off=3); n3=noise(6,off=7)
    c=m.mix(1.,T,(.98,.78,.52),'MULTIPLY')                                  # 泛黃的老骨頭
    c=m.mix(mr(n2,.42,.62),c,m.mix(1.,c,(.50,.40,.28),'MULTIPLY'),k=.9)        # 深淺不一
    c=m.mix(mr(n3,.48,.60),c,(.040,.052,.020),k=.65)                          # 霉斑
    low=mr(sep.outputs[2],.42,.02,0,.13)                                      # 越靠近腳越多泥
    soil=mr(op('ADD',n1,low),.47,.60); c=m.mix(soil,c,(.070,.047,.028),k=.9)  # 墳土
    c=m.mix(cav,c,(.016,.010,.007),k=.95)                                     # 縫隙塞滿泥
    mid=op('MULTIPLY',mr(sep.outputs[2],.45,.55),mr(noise(15,off=11),.46,.56)); c=m.mix(op('MULTIPLY',mid,mr(cav,0,.35,.35,1)),c,(.085,.014,.009),k=.9)   # 乾掉的殘肉
    l(c,m.b.inputs['Base Color']); m.std('S0_T_skeleton_Normal','S0_T_skeleton_OcclusionRoughnessMetallic',1.)
    l(mr(soil,0,1,.62,.97),m.b.inputs['Roughness']); m.b.inputs['Specular IOR Level'].default_value=.25
    nm=m.b.inputs['Normal'].links[0].from_socket; bp=n('ShaderNodeBump'); bp.inputs['Strength'].default_value=.6; bp.inputs['Distance'].default_value=.012*sc; l(op('ADD',op('MULTIPLY',soil,.6),op('MULTIPLY',n2,.5)),bp.inputs['Height']); l(nm,bp.inputs['Normal']); l(bp.outputs[0],m.b.inputs['Normal'])
    e=m.mix(1.,m.tex('S0_T_skeleton_Emissive',True),d['vec']['emis'],'MULTIPLY'); l(e,m.b.inputs['Emission Color']); m.b.inputs['Emission Strength'].default_value=k['emis']*2
    return m.m
def rag_mat(i,tint=(.60,.46,.33)):
    mat=armor(i); t=mat.node_tree; b=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED'); s=b.inputs['Base Color'].links[0].from_socket
    hs=t.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value=.25; hs.inputs['Value'].default_value=1.; t.links.new(s,hs.inputs['Color'])
    mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[7].default_value=(*tint,1); t.links.new(hs.outputs[0],mx.inputs[6]); t.links.new(mx.outputs[2],b.inputs['Base Color'])
    for x in ('Metallic',):
        for q in list(b.inputs[x].links): t.links.remove(q)
        b.inputs[x].default_value=0
    return mat
def setw(arm,nm,Mw): arm.pose.bones[nm].matrix=arm.matrix_world.inverted()@Mw; bpy.context.view_layer.update()
def getw(arm,nm): return arm.matrix_world@arm.pose.bones[nm].matrix
def rot(arm,nm,ax,deg):
    W=getw(arm,nm); o=Matrix.Translation(W.translation); setw(arm,nm,o@Matrix.Rotation(math.radians(deg),4,ax)@o.inverted()@W)
def turn(arm,nm,a,b):
    W=getw(arm,nm); o=Matrix.Translation(W.translation); setw(arm,nm,o@a.rotation_difference(b).to_matrix().to_4x4()@o.inverted()@W)
def leg(arm,s,T,foot):
    H,K,F=[getw(arm,x+s).translation.copy() for x in ('thigh','calf','foot')]; a=(K-H).length; b=(F-K).length; d=T-H; L=min(d.length,(a+b)*.995); u=d.normalized()
    v=(K-H)-u*(K-H).dot(u); v=v.normalized() if v.length>.002 else Vector((0,-1,0)); v=(v+Vector((0,-.35,0))); v=(v-u*v.dot(u)).normalized()
    x=(a*a-b*b+L*L)/(2*L); y=math.sqrt(max(0,a*a-x*x)); K2=H+u*x+v*y
    turn(arm,'thigh'+s,K-H,K2-H); F1=getw(arm,'foot'+s).translation; K1=getw(arm,'calf'+s).translation; turn(arm,'calf'+s,F1-K1,H+u*L-K1)
    W=foot.copy(); W.translation=getw(arm,'foot'+s).translation; setw(arm,'foot'+s,W)
LOOK=-4      # 臉往下幾度（負的 = 往上抬）
def level(arm):
    v=getw(arm,'head').to_3x3()@arm.data.bones['head'].matrix_local.to_3x3().inverted()@Vector((0,0,1))    # 頭頂現在朝哪裡
    cur=math.degrees(math.atan2(-v.y,v.z)); rot(arm,'head','X',LOOK-cur)
def heavy(arm,frame,walk):
    """腳的位置不變形，身體往下沉、往踩地的那隻腳壓過去"""
    ft={s:getw(arm,'foot'+s).copy() for s in ('_l','_r')}; pel=getw(arm,'pelvis').copy(); p=pel.translation.copy()
    ph=(frame-19)/41*2*math.pi                       # 0 = 右腳剛踩下，pi = 左腳剛踩下
    if walk: side=-math.sin(ph); p+=Vector((side*.035,0,(p.z-.923)*.55-.055))
    else: side=-.5; p+=Vector((-.02,0,-.04+.4*(p.z-.92)))
    pel.translation=p; setw(arm,'pelvis',pel)
    for s in ft:
        T=ft[s].translation.copy()
        if walk: T.y=.011+(T.y-.011)*WALK_REACH; T.z=.134+(T.z-.134)*.75
        leg(arm,s,T,ft[s])
    late=math.sin(ph*2-.9) if walk else 0            # 踩下之後上身才跟著頓一下
    rot(arm,'pelvis','Y',-side*3) if 0 else None
    rot(arm,'spine_01','X',9+3*late); rot(arm,'spine_02','Y',side*4); rot(arm,'spine_03','X',5+2*late)
    rot(arm,'neck_01','X',-4-1*late)
    level(arm)  # 頭抬起來盯著前方，只留一點點點頭
    rot(arm,'head','X',2*late); rot(arm,'head','Y',side*6+5)
def build2(anim,frame,parts=(),sc=.46):
    """parts = [(模型名, 第幾套, 顏色)]"""
    globals()["bone"]=lambda:dirty_bone(sc); walk=anim=='Anim_walk'
    globals()["HOOK"]=lambda arm:heavy(arm,frame,walk)
    root=build(0,anim,frame); arm=bpy.data.objects[root['arm']]; names=list(root['parts'])
    root['parts']=names; return root

# ---------- 算圖 ----------
import numpy as np
OUT2=OUT+'walk/'; N=int(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else 24
FR=[('Anim_walk',1+41*i/16) for i in range(16)]+[('Anim_Idle',1+41*i/8) for i in range(8)]
DRY='dry' in sys.argv; eyes={}; e=math.radians(30); F=Vector((0,math.cos(e),-math.sin(e))); UP=Vector((0,math.sin(e),math.cos(e))); EV=None
for n,(an,fr) in enumerate(FR[:N]):
    sc=setup(); sc.render.use_persistent_data=True; root=build2(an,fr); root['fwd']=-math.pi/2; root.scale=(.46,)*3
    arm=bpy.data.objects[root['arm']]; me=next(o for o in bpy.data.objects if o.type=='MESH' and o.name not in root['parts'])
    sun((.62,.35,-.95),3.3,.13); bpy.ops.mesh.primitive_plane_add(size=30); pl=bpy.context.object; pl.is_shadow_catcher=True
    cam(UP*.34-F*10,(math.radians(60),0,0),1.6)
    if EV is None:      # 貼圖上會發光的點 = 眼睛
        im=bpy.data.images['S0_T_skeleton_Emissive.png']; w,h=im.size; px=np.array(im.pixels[:],dtype=np.float32).reshape(h,w,-1); EV=[]
        uv=me.data.uv_layers.active.data; me.data.calc_loop_triangles(); mx=px[...,:3].max(); R=10
        for t in me.data.loop_triangles:
            U=[uv[l].uv for l in t.loops]
            for a in range(R):
                for b in range(R-a):
                    w3=((a+.33)/R,(b+.33)/R); w3=(*w3,1-sum(w3)); u=sum(U[q].x*w3[q] for q in range(3)); v=sum(U[q].y*w3[q] for q in range(3))
                    if px[int(v%1*h)%h,int(u%1*w)%w,:3].max()>mx*.5: EV.append((tuple(t.vertices),w3))
        print('## eye points',len(EV),mx,flush=True)
    for k in range(8):
        face(root,-90+45*k); bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); ob=me.evaluated_get(dg); m=ob.to_mesh(); mw=ob.matrix_world
        P=[mw@sum((m.vertices[i].co*w_ for i,w_ in zip(t_,w3_)),Vector()) for t_,w3_ in EV]; ob.to_mesh_clear()
        hd=(arm.matrix_world@arm.pose.bones['head'].matrix).translation; side=Vector((-math.sin(root.rotation_euler.z+root['fwd']),math.cos(root.rotation_euler.z+root['fwd']),0)); mid=sum((p.dot(side) for p in P))/len(P)
        out=[]
        for sg in (-1,1):
            Q=[p for p in P if (p.dot(side)-mid)*sg>0]; vis=[p for p in Q if not sc.ray_cast(dg,p-F*.004,-F)[0]]
            c=sum(Q,Vector())/len(Q); out.append([round(c.x*100,1),round(-c.dot(UP)*100,1),round(len(vis)/len(Q),2)])      # 真正的位置，最後一個是看得到多少
        eyes['%d_%d'%(k,n)]=out
        if DRY: continue
        for tag,res,smp in (('b',400,40),('s',160,32)):
            pl.hide_render=tag=='b'; me.visible_camera=tag=='b'
            for q in root['parts']: bpy.data.objects[q].visible_camera=tag=='b'
            sc.render.resolution_x=sc.render.resolution_y=res; sc.cycles.samples=smp; sc.render.filepath=OUT2+'%s%d_%02d.png'%(tag,k,n); bpy.ops.render.render(write_still=True)
    json.dump(eyes,open(OUT2+'eyes.json','w')); print('##',n,eyes['0_%d'%n],eyes['1_%d'%n],eyes['2_%d'%n],eyes['4_%d'%n],flush=True)
print('## done')

# ---------- 排成圖檔 ----------
import subprocess as sp
I='D:/Work/UE5/AbyssMage_temp/render/walk/'; G='D:/Work/Claude-Data/類似暗黑打寶pk遊戲/'; O=G+'assets/monster/'; os.makedirs(O,exist_ok=True)
GAIN,CON=1.22,1.2; COLS=6; ROWS=4; N=24
def load(f,n): return np.frombuffer(sp.run(['ffmpeg','-v','error','-i',f,'-f','rawvideo','-pix_fmt','rgba','-'],stdout=sp.PIPE,check=True).stdout,np.uint8).reshape(n,n,4)
out={'body':[],'shadow':[]}; tot=0
for d in range(8):
    for tag,res,key,suf,q in (('b',400,'body','',2.5),('s',160,'shadow','s',1)):
        fr=[load(I+'%s%d_%02d.png'%(tag,d,n),res).copy() for n in range(N)]
        for f in fr:      # 濾掉邊緣幾乎看不見的雜點
            b=res//40; m=f[...,3].astype(np.float32); m[:b]=m[-b:]=0; m[:,:b]=m[:,-b:]=0; c=16 if tag=='b' else 5; f[...,3]=np.clip((m-c)*255/(255-c)*(1 if tag=='b' else 1.3),0,255)
            if tag=='b': f[...,:3]=np.clip(((f[...,:3]/255.*GAIN-.4)*CON+.4)*255+.5,0,255)      # 明暗稍微加強
        al=np.max([f[...,3] for f in fr],0)
        ys,xs=np.where(al>3); step=5 if tag=='b' else 1      # 裁切對齊 2 個單位，腳底位置才是整數
        x0=max(0,xs.min()-2)//step*step; y0=max(0,ys.min()-2)//step*step; x1=min(res,-(-(xs.max()+3)//step)*step); y1=min(res,-(-(ys.max()+3)//step)*step)
        w,h=x1-x0,y1-y0; S=np.zeros((h*ROWS,w*COLS,4),np.uint8)
        for n,f in enumerate(fr): r,c=divmod(n,COLS); S[r*h:r*h+h,c*w:c*w+w]=f[y0:y1,x0:x1]
        name=O+'skeleton%d%s.webp'%(d,suf)
        sp.run(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgba','-s','%dx%d'%(w*COLS,h*ROWS),'-i','-','-c:v','libwebp','-quality','74' if tag=='b' else '60','-compression_level','4','-pix_fmt','yuva420p',name],input=S.tobytes(),check=True)
        # 腳底：畫面正中央再往下 34
        out[key].append([round(v,1) for v in (w/q,h/q,(res/2-x0)/q,(res/2-y0)/q+34)]); tot+=os.path.getsize(name); print(name[-18:],w*COLS,h*ROWS,os.path.getsize(name)//1024,'KB',out[key][-1])
E=json.load(open(I+'eyes.json')); see=[[np.mean([E['%d_%d'%(d,n)][q][2] for n in range(N)])>=.12 for q in (0,1)] for d in range(8)]      # 這個方向平常看得到哪隻眼睛，就每格都記它真正的位置
eyes=[[[E['%d_%d'%(d,n)][q][:2] for q in (0,1) if see[d][q]] for n in range(N)] for d in range(8)]
print('沒有眼睛的格數',[sum(not e for e in v) for v in eyes])
j=lambda v:json.dumps(v,separators=(',',':')).replace('.0]',']').replace('.0,',',')
js=open(G+'skeleton.js',encoding='utf-8').read().split('const SKELETON_ART')[0]+'const SKELETON_ART = {\n  scale: 2.5, cols: %d,\n  body: %s,\n  shadow: %s,\n  eyes: [\n%s\n  ],\n};\n'%(COLS,j(out['body']),j(out['shadow']),',\n'.join('    '+j(e) for e in eyes))
open(G+'skeleton.js','w',encoding='utf-8',newline='\n').write(js); print('total KB',tot//1024)

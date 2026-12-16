# 骷髏散掉的圖：拆骨頭、物理模擬、算圖、排成圖檔。共三段，依序執行（需要 tools/render_skeleton.py 用到的同一批函式 heavy / sklib）
# 1) blender -b -P die_sim.py -- A|B|C   2) blender -b -P die_render.py -- A,B,C full   3) python die_pack.py（QUAL=50）
# 模型來自 Fab（標準授權），只放算好的圖，模型檔不放進專案

# ==================== die_sim.py ====================
# 骷髏散掉：拆成一根根骨頭，用物理模擬垮下來，每格的位置存成 json，骨頭存成 blend
# blender -b -P die_sim.py -- A|B|C
import sys; sys.path.insert(0,'D:/Work/UE5/AbyssMage_temp/scripts')
from heavy import *
import numpy as np, random
from collections import Counter, defaultdict
from mathutils import Quaternion
V=sys.argv[sys.argv.index('--')+1]; O3=OUT+'die/'
# anim, 第幾格, 倒下的轉速(往後,往側,扭轉), 整體速度, 關節多久鬆開(最早,最晚), 亂數, 爆炸(位置, 力道, 往上)
CFG={'A':('Anim_walk',6,(.25,.15,.2),(0,.15,0),(.06,.34),3,None),
     'B':('Anim_walk',17,(.9,-.2,.3),(0,.3,.2),(.0,.10),11,((.10,-.60,.85),3.4,1.2)),
     'C':('Anim_Idle',8,(.5,.3,-.5),(0,.2,.1),(.0,.04),24,((-.25,-.50,.80),4.6,2.2))}[V]
SIGN=1; SK=[float(x) for x in os.environ.get('SK',{'A':'0.9,.35,.45','B':'0.6,.15,.9','C':'0.6,.55,.45'}[V]).split(',')]; TAG=os.environ.get('TAG',''); FPS=60; KIN=3; LEN=240; rnd=random.Random(CFG[5])
sc=setup(); root=build2(CFG[0],CFG[1]); arm=bpy.data.objects[root['arm']]; me=next(o for o in bpy.data.objects if o.type=='MESH' and o.name not in root['parts']); sw=bpy.data.objects[root['parts'][0]]
bd=me.data; n=len(bd.vertices); gn={g.index:g.name for g in me.vertex_groups}; par=list(range(n))
def f(a):
    while par[a]!=a: par[a]=par[par[a]]; a=par[a]
    return a
pos={}
for v in bd.vertices:
    k=tuple(round(c,3) for c in v.co)
    if k in pos: par[f(v.index)]=f(pos[k])
    else: pos[k]=v.index
for e_ in bd.edges: par[f(e_.vertices[0])]=f(e_.vertices[1])
comp=defaultdict(list)
for i in range(n): comp[f(i)].append(i)
co=np.array([v.co[:] for v in bd.vertices]); gen=(co-co.min(0))/(co.max(0)-co.min(0))
dg=bpy.context.evaluated_depsgraph_get(); full=bpy.data.meshes.new_from_object(me.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); mw=np.array(me.matrix_world)
W=np.array([v.co[:] for v in full.vertices])@mw[:3,:3].T+mw[:3,3]
pelx=W[[i for i in range(n)]].mean(0)[0]; names={}; cnt=Counter()
big=sorted(comp.values(),key=len,reverse=True)
cx=lambda vs:co[vs].mean(0)
midx=np.median([cx(v)[0] for v in big if 170<len(v)<190])
for vs in big:
    w=Counter()
    for i in vs:
        for g in bd.vertices[i].groups: w[gn[g.group]]+=g.weight
    b=(w.most_common(1) or [('none%d'%cnt['x'],0)])[0][0]; cnt['x']+=1; s=b[-2:] if b[-2:] in ('_l','_r') else ''; L=len(vs)
    if b=='head': nm='skull' if L!=676 else 'jaw'
    elif b.startswith('pelvis'): nm='pelvis' if L!=181 else 'v%02d'%cnt['v']
    elif L in (181,176,184) and b.startswith(('spine','neck')): nm='v%02d'%cnt['v']
    elif b.startswith('spine'): nm='ribs_l' if cx(vs)[0]>midx+1e-4 else 'ribs_r'
    elif b.startswith('clavicle'): nm=('scap' if L>300 else 'clav')+s
    elif b.startswith(('foot','ball')): nm='foot'+s
    elif b.startswith(('hand','thumb','index','middle','ring','pinky')): nm='hand'+s
    else: nm=b
    if nm.startswith('v'): cnt['v']+=1
    names.setdefault(nm,[]).extend(vs)
for k in [k for k in names if k.startswith('none')]: print('## drop',k,W[names[k]].mean(0)); names.pop(k)
# 太小的碎塊（牙齒之類）併到最近的大塊
for k in [k for k,v in names.items() if len(v)<60]:
    c=W[names[k]].mean(0); t=min((j for j in names if j!=k and len(names[j])>=100),key=lambda j:np.linalg.norm(W[names[j]]-c,axis=1).min()); names[t]+=names.pop(k)
print('## bodies',len(names),{k:len(v) for k,v in names.items()})
print('## slots',[(s.link,s.material and s.material.name) for s in me.material_slots]); MT=me.material_slots[0].material if len(me.material_slots) else bpy.data.materials['bone']; t=MT.node_tree
at=t.nodes.new('ShaderNodeAttribute'); at.attribute_name='gen'
for l in list(t.links):
    if l.from_socket.name=='Generated': t.links.new(at.outputs['Vector'],l.to_socket)
a=full.attributes.new('gen','FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',gen.astype(np.float32).ravel())
import bmesh
bod={}; col=sc.collection
bpy.ops.rigidbody.world_add(); rw=sc.rigidbody_world; sc.render.fps=FPS; rw.substeps_per_frame=12; rw.solver_iterations=60; rw.use_split_impulse=True; rw.point_cache.frame_end=LEN; sc.frame_start=1; sc.frame_end=LEN
def body(nm,P,mass,fr=.75,re=.12,ad=.35,ld=.05,inset=.009):
    c=P.mean(0); Q=P-c; d=np.linalg.norm(Q,axis=1,keepdims=True)+1e-9
    if nm=='skull' and SK[0]: rr=np.percentile(d,80); Q=Q*(1-SK[0]+SK[0]*rr/d); d=np.linalg.norm(Q,axis=1,keepdims=True)+1e-9      # 碰撞用的頭骨修圓一點，才滾得起來
    Q=Q*(1-np.minimum(inset/d,.35)); h=bpy.data.meshes.new('h_'+nm); bm=bmesh.new()
    for p in Q[::max(1,len(Q)//400)]: bm.verts.new(p)
    r=bmesh.ops.convex_hull(bm,input=bm.verts); bmesh.ops.delete(bm,geom=list({g for g in r['geom_interior']+r['geom_unused'] if isinstance(g,bmesh.types.BMVert)}),context='VERTS'); bm.to_mesh(h); bm.free()
    o=bpy.data.objects.new('h_'+nm,h); col.objects.link(o); o.location=c; o.hide_render=True; bpy.context.view_layer.objects.active=o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.rigidbody.object_add(type='ACTIVE')
    b=o.rigid_body; b.collision_shape='CONVEX_HULL'; b.mass=mass; b.friction=fr; b.restitution=re; b.angular_damping=ad; b.linear_damping=ld; b.use_margin=True; b.collision_margin=0.0; b.use_deactivation=True; bod[nm]=o; return o
MASS={'skull':2.5,'jaw':.5,'pelvis':2.5,'ribs':2.2,'thig':2,'calf':1.6,'uppe':1.2,'lowe':1.,'hand':.6,'foot':.9,'scap':.7,'clav':.3}
vis=[]
for nm,vs in names.items():
    S=set(vs); mh=full.copy(); bm=bmesh.new(); bm.from_mesh(mh); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.index not in S],context='VERTS'); bm.to_mesh(mh); bm.free()
    c=W[vs].mean(0); mh.transform(Matrix.Translation(-Vector(c))@me.matrix_world); o=bpy.data.objects.new('p_'+nm,mh); col.objects.link(o)
    mh.materials.clear(); mh.materials.append(MT); vis.append(nm)
    sk=nm=='skull'; body(nm,W[vs],MASS.get(nm[:5],MASS.get(nm[:4],.35)),fr=SK[2] if sk else .8,re=.25 if sk else .1,ad=SK[1] if sk else .72,ld=.03 if sk else .12)      # 頭骨是圓的，滾得比較久
sp=np.array([(sw.matrix_world@v.co)[:] for v in sw.data.vertices]); body('sword',sp,2.2,fr=.6,re=.2,ad=.3,inset=.003)
# 地板
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,-.5)); g=bpy.context.object; g.scale=(40,40,1); g.name='ground'; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); bpy.ops.rigidbody.object_add(type='PASSIVE'); g.rigid_body.friction=.9; g.rigid_body.restitution=.2; g.rigid_body.collision_shape='BOX'; g.hide_render=True
# 關節：一開始還連著，各自在不同時間鬆開
vv=sorted([k for k in names if k.startswith('v')],key=lambda k:co[names[k]].mean(0)[int(np.argmax(co.max(0)-co.min(0)))] if 0 else W[names[k]].mean(0)[2]*1-W[names[k]].mean(0)[1]*.6)
J=[('skull',vv[-1]),('jaw','skull'),(vv[0],'pelvis')]+[(b_,a_) for a_,b_ in zip(vv,vv[1:])]
near=lambda k:min(vv,key=lambda q:np.linalg.norm(W[names[q]].mean(0)-W[names[k]].mean(0)))
for s in ('_l','_r'):
    J+=[('ribs'+s,near('ribs'+s)),('scap'+s,'ribs'+s),('upperarm'+s,'scap'+s),('lowerarm'+s,'upperarm'+s),('hand'+s,'lowerarm'+s),('thigh'+s,'pelvis'),('calf'+s,'thigh'+s),('foot'+s,'calf'+s)]
    if 'clav'+s in names: J.append(('clav'+s,'ribs'+s))
J.append(('sword','hand_r')); J=[j for j in J if j[0] in bod and j[1] in bod]
PT={k:W[v] for k,v in names.items()}; PT['sword']=sp
for a_,b_ in J:
    A,B=PT[a_][::3],PT[b_][::3]; D=((A[:,None]-B[None])**2).sum(-1); i,j=np.unravel_index(D.argmin(),D.shape); p=(A[i]+B[j])/2
    e_=bpy.data.objects.new('j_'+a_,None); col.objects.link(e_); e_.location=p; bpy.context.view_layer.objects.active=e_; bpy.ops.object.select_all(action='DESELECT'); e_.select_set(True); ty='FIXED' if a_.startswith(('ribs','clav','scap','jaw','sword')) else 'POINT'
    bpy.ops.rigidbody.constraint_add(type=ty); c=e_.rigid_body_constraint; c.object1=bod[a_]; c.object2=bod[b_]; c.disable_collisions=True; tt=rnd.uniform(*CFG[4])
    if a_.startswith('v') or a_=='jaw': tt+=.06
    if a_.startswith(('ribs','clav')): tt+=.12
    if a_=='sword': tt=CFG[4][0]+.05
    if a_=='skull': tt=CFG[4][0]+.12
    if CFG[6]: tt=tt+.25 if a_.startswith(('calf','foot')) else rnd.uniform(*CFG[4])      # 腿離爆炸遠，晚一點才散
    fr=KIN+1+int(tt*FPS); c.enabled=True; c.keyframe_insert('enabled',frame=1); c.enabled=False; c.keyframe_insert('enabled',frame=fr)
# 起始速度：前幾格照著指定速度走，之後放手
om=Vector((-CFG[2][0],CFG[2][1],CFG[2][2])); lin=Vector(CFG[3])      # 面向 -Y，往後倒 = 繞 -X
for nm,o in bod.items():
    c=o.location.copy(); v=om.cross(Vector((c.x,c.y-0.05,c.z)))+lin*(c.z/1.2); wj=om+Vector([rnd.gauss(0,.5) for _ in range(3)])
    if CFG[6]:       # 被炸到：越近、越輕飛得越快，往外、往上噴
        d=c-Vector(CFG[6][0]); L=d.length; k=CFG[6][1]*math.exp(-(L/1.0)**2)*(1.2/(.6+o.rigid_body.mass))**.45*rnd.uniform(.7,1.3); u=d.normalized(); k*=.5 if nm.startswith('v') else .65 if nm.startswith('hand') else 1      # 小骨頭不要飛太遠
        v+=Vector((u.x*1.1,u.y,u.z*.5))*k+Vector((0,0,CFG[6][2]*k/CFG[6][1]*rnd.uniform(.6,1.6))); wj+=Vector([rnd.gauss(0,2.2*k) for _ in range(3)])
    o['c0']=c; o['v']=v
    if v.length<.02: continue
    e_=bpy.data.objects.new('m_'+nm,None); col.objects.link(e_); e_.location=c; e_.rotation_mode='QUATERNION'; e_.rotation_quaternion=(v*SIGN).to_track_quat('X','Z'); bpy.context.view_layer.objects.active=e_; bpy.ops.object.select_all(action='DESELECT'); e_.select_set(True)
    bpy.ops.rigidbody.constraint_add(type='MOTOR'); q=e_.rigid_body_constraint; q.object1=o; q.object2=bpy.data.objects['ground']; q.disable_collisions=False
    q.use_motor_lin=True; q.motor_lin_target_velocity=v.length; q.motor_lin_max_impulse=50
    if CFG[6]: q.use_motor_ang=True; q.motor_ang_target_velocity=rnd.gauss(0,5); q.motor_ang_max_impulse=.05
    q.enabled=True; q.keyframe_insert('enabled',frame=1); q.enabled=False; q.keyframe_insert('enabled',frame=KIN+1)
keys={}
for o in [me,arm]: bpy.data.objects.remove(o)
for fr in range(1,LEN+1):
    sc.frame_set(fr); dg=bpy.context.evaluated_depsgraph_get()
    keys[fr]={k:[list(r) for r in o.evaluated_get(dg).matrix_world] for k,o in bod.items()}
P_=lambda k,f_:np.array(keys[f_][k])[:3,3]
for k in ('skull','ribs_l','pelvis','hand_l','calf_r'): print('## vel',k,'want',Vector(bod[k]['v'])[:],'got',((P_(k,6)-P_(k,4))*30).round(2))
for fr in (1,10,20,30,40,60,90,130,170): print('##',fr,'skull',P_('skull',fr).round(2),'pelvis',P_('pelvis',fr).round(2),'foot',P_('foot_l',fr).round(2),'sword',P_('sword',fr).round(2),'maxv',round(max(np.linalg.norm(P_(k,fr)-P_(k,max(1,fr-1)))*FPS for k in bod),2))
ex=np.array([P_(k,LEN) for k in bod]); print('## spread',ex.min(0).round(2),ex.max(0).round(2))
c0={k:list(o['c0']) for k,o in bod.items()}; json.dump({'keys':keys,'c0':c0,'sword0':[list(r) for r in sw.matrix_world]},open((OUT+'try/'+V+TAG if TAG else O3+V)+'.json','w'))
sys.stdout.flush(); os._exit(0) if TAG else None
wm=sw.matrix_world.copy(); sw.parent=None; sw.matrix_world=wm; sw.name='p_sword'
for o in list(bpy.data.objects):
    if not o.name.startswith('p_'): bpy.data.objects.remove(o)
bpy.ops.rigidbody.world_remove(); bpy.ops.wm.save_as_mainfile(filepath=O3+V+'.blend'); print('## saved')

# ==================== die_render.py ====================
# 把模擬結果算成圖（每秒 30 格）：blender -b -P die_render.py -- A,B,C test|full
import sys; sys.path.insert(0,'D:/Work/UE5/AbyssMage_temp/scripts')
from sklib import *
from mathutils import Quaternion
O3=OUT+'die/'; a=sys.argv[sys.argv.index('--')+1:]; TEST=a[1]=='test'
STOP={'A':2.6,'B':2.33,'C':1.85}; NF=90; NB=46; FULL=18      # 共幾格；到第幾格其他骨頭都停了，只剩頭骨；前幾格整隻都在動
e=math.radians(30); F=Vector((0,math.cos(e),-math.sin(e))); UP=Vector((0,math.sin(e),math.cos(e))); SC=.46
def track(D,nm):
    """一根骨頭每一格的位置和角度；快停的時候平順地靜止"""
    T=[]; sk=nm=='skull'; N_=NF if sk else NB
    def at(f): a_,b_=Matrix(D['keys'][str(int(f))][nm]),Matrix(D['keys'][str(int(f)+1)][nm]); return a_.lerp(b_,f-int(f))
    for n in range(N_):
        t=(n+.5)/30; d_=.5; t1=STOP[V]-.25
        if sk and t>t1: u=min(1,(t-t1)/d_); t=t1+d_*(u-u*u/2)      # 最後半秒像被地面磨慢一樣，越滾越慢直到停住
        B=at(3+t*60); p=B.translation.copy(); r=math.hypot(p.x,p.y)
        if r>1.0 and not sk: q=(1.0+.5*math.tanh((r-1.0)/1.2))/r; p.x*=q; p.y*=q      # 飛太遠的收近一點，圖才不會太大
        T.append((p,B.to_quaternion()))
    if sk: return [Matrix.Translation(p)@q.to_matrix().to_4x4() for p,q in T],NF-1
    P,Q=T[-1]; i=NB-1; tol,ang=(3,70) if nm.startswith('v') else (1.2,14) if nm=='skull' else (2,20)
    while i>0 and (T[i-1][0]-P).length*SC*100<tol and math.degrees(2*math.acos(min(1,abs(T[i-1][1].dot(Q)))))<ang: i-=1
    i=min(i,NB-8)
    for n in range(i,NB):
        u=min(1,(n-i)/6); u=u*u*(3-2*u); T[n]=(T[n][0].lerp(P,u),T[n][1].slerp(Q,u))
    return [Matrix.Translation(p)@q.to_matrix().to_4x4() for p,q in T+[T[-1]]*(NF-NB)],i+6
for V in a[0].split(','):
    setup(); D=json.load(open(O3+V+'.json')); bpy.ops.wm.open_mainfile(filepath=O3+V+'.blend'); sc=bpy.context.scene; sc.render.use_persistent_data=True; sc.cycles.denoiser=os.environ.get('DN','OPTIX')
    P=[o for o in bpy.data.objects if o.name.startswith('p_')]; sun((.62,.35,-.95),3.3,.13); bpy.ops.mesh.primitive_plane_add(size=30); pl=bpy.context.object; pl.is_shadow_catcher=True; pl.hide_render=False
    cam(UP*.34-F*10,(math.radians(60),0,0),1.6); S0=Matrix(D['sword0']); em=[(n,n.inputs['Emission Strength'].default_value) for m_ in bpy.data.materials if m_.node_tree for n in m_.node_tree.nodes if n.type=='BSDF_PRINCIPLED']
    TR={o.name[2:]:track(D,o.name[2:]) for o in P}; print('##',V,'停下來的時間',sorted([(v[1],k) for k,v in TR.items()],reverse=True)[:8],'中位',sorted(v[1] for v in TR.values())[len(TR)//2],flush=True)
    bpy.context.view_layer.update(); RIG=[(o,o.matrix_world.copy()) for o in bpy.data.objects if o.type in ('LIGHT','CAMERA')]
    S_=[m.translation for m in TR['skull'][0]]; print('##',V,'頭骨每格移動(公分)',[round((S_[i]-S_[i-1]).length*100,1) for i in range(20,NF,3)],'離中心',round(max(math.hypot(q.x,q.y) for q in S_),2),flush=True)
    if 'dry' in a: continue
    for n in range(NF):
        for nd,s0 in em: nd.inputs['Emission Strength'].default_value=s0*max(0,1-n/10)
        for o in P:
            nm=o.name[2:]; B=TR[nm][0][n]; o.matrix_world=Matrix.Scale(SC,4)@(B if nm!='sword' else B@Matrix.Translation(-Vector(D['c0'][nm]))@S0)
        for k in ((1,) if TEST else {'A':range(8),'B':(0,2,4,6),'C':(1,3,5,7)}[V]):      # 骨頭不動，轉鏡頭和陽光，算得比較快
            R=Matrix.Rotation(math.radians(-45*k),4,'Z')
            for o,m0 in RIG: o.matrix_world=R@m0
            sc.render.resolution_x=sc.render.resolution_y=320 if n<FULL else 400; sc.cycles.samples=8 if TEST else 36; sc.render.filepath=O3+'%s%s%d_%02d.png'%('t' if TEST else '',V,k,n); bpy.ops.render.render(write_still=True)
        print('##',V,n,flush=True)

# ==================== die_pack.py ====================
# 把散掉的圖塞進每個方向一張大圖，寫出 bones.js：前段每格整張，後段只存跟最後一格不一樣的地方
# python die_pack.py [方向...]（只試算大小，不寫檔）
import numpy as np, subprocess as sp, json, os, sys
I='D:/Work/UE5/AbyssMage_temp/render/die/'; G='D:/Work/Claude-Data/類似暗黑打寶pk遊戲/'; O=G+'assets/monster/'; TRY=[int(x) for x in sys.argv[1:]]
GAIN,CON=1.22,1.2; NF=90; LATE=int(os.environ.get('LATE',27)); Q0=float(os.environ.get('Q0',1.75)); Q1=float(os.environ.get('Q1',2)); W=1024; QUAL=os.environ.get('QUAL','50')
def load(f,r): return np.frombuffer(sp.run(['ffmpeg','-v','error','-i',f,'-vf','premultiply=inplace=1,scale=%d:%d:flags=area,unpremultiply=inplace=1'%(r,r),'-f','rawvideo','-pix_fmt','rgba','-'],stdout=sp.PIPE,check=True).stdout,np.uint8).reshape(r,r,4).copy()
def blur(a,k):
    for ax in (0,1):
        p=[(0,0),(0,0)]; p[ax]=(k+1,k); c=np.cumsum(np.pad(a,p,mode='edge'),ax); n=a.shape[ax]; a=(np.take(c,range(2*k+1,n+2*k+1),ax)-np.take(c,range(0,n),ax))/(2*k+1)
    return a
def clean(f,st=20):
    """明暗加強；影子抹平、透明度分成幾階，檔案才會小"""
    m=f[...,3].astype(np.float32); m=np.clip((m-9)*255/246,0,255); m[:2]=m[-2:]=0; m[:,:2]=m[:,-2:]=0
    c=np.clip(((f[...,:3]/255.*GAIN-.4)*CON+.4)*255+.5,0,255); sh=(c.max(-1)<26)&(m<200)
    a=np.where(sh,np.round(blur(m,2)/st)*st,np.round(np.clip((m-30)*255/185,0,255)/51)*51); a[a<14]=0
    g=np.zeros_like(f); g[...,:3]=c; g[...,3]=np.clip(a,0,255); g[g[...,3]==0]=0; return g
def box(m): ys,xs=np.where(m); return (xs.min(),ys.min(),xs.max()+1,ys.max()+1) if len(xs) else None
def rects(diff,B=10):
    h,w=diff.shape; bh,bw=-(-h//B),-(-w//B); M=np.zeros((bh*B,bw*B),np.int32); M[:h,:w]=diff; M=M.reshape(bh,B,bw,B).sum((1,3))>=5
    out=[]; seen=np.zeros_like(M)
    for y,x in zip(*np.where(M)):
        if seen[y,x]: continue
        st=[(y,x)]; seen[y,x]=1; b=[x,y,x+1,y+1]
        while st:
            a,c=st.pop(); b=[min(b[0],c),min(b[1],a),max(b[2],c+1),max(b[3],a+1)]
            for i in range(max(0,a-1),min(bh,a+2)):
                for j in range(max(0,c-1),min(bw,c+2)):
                    if M[i,j] and not seen[i,j]: seen[i,j]=1; st.append((i,j))
        out.append(b)
    again=True
    while again:      # 疊在一起的、合起來比較省的就合成一塊
        again=False
        for i in range(len(out)):
            for j in range(i+1,len(out)):
                a,b=out[i],out[j]; u=[min(a[0],b[0]),min(a[1],b[1]),max(a[2],b[2]),max(a[3],b[3])]; ar=lambda r:(r[2]-r[0])*(r[3]-r[1])
                if ar(u)<=ar(a)+ar(b)+2: out[i]=u; out.pop(j); again=True; break
            if again: break
    return [(max(0,a*B-1),max(0,b*B-1),min(w,c*B+1),min(h,d*B+1)) for a,b,c,d in out]
cells=[]; tot=px=0
for d in TRY or range(8):
    R=[]; C=[]
    for v,V in enumerate(os.environ.get('KIND') or ('AB' if d%2==0 else 'AC')):
        fl=[None]*LATE; r=int(160*Q0)//2*2; q=r/160
        for n in range(LATE):
            f=clean(load(I+'%s%d_%02d.png'%(V,d,n),r)); x0,y0,x1,y1=box(f[...,3]>6); fl[n]=[0,0,x1-x0,y1-y0,round((r/2-x0)/q,1),round((r/2-y0)/q+34,1)]; R.append((f[y0:y1,x0:x1],fl[n]))
        L=[clean(load(I+'%s%d_%02d.png'%(V,d,n),int(160*Q1))) for n in range(LATE,NF)]; x0,y0,x1,y1=box(np.max([f[...,3] for f in L],0)>6); L=[f[y0:y1,x0:x1] for f in L]; E=L[-1]
        base=[0,0,x1-x0,y1-y0]; R.append((E,base)); pm=lambda f:f[...,:3].astype(np.int16)*f[...,3:].astype(np.int16).clip(0,255)//255 if 0 else (f[...,:3].astype(np.float32)*(f[...,3:]/255.)); pt=[]; ar=[]
        for f in L[:-1]:
            df=(np.abs(pm(f)-pm(E)).max(-1)>34)|(np.abs(f[...,3].astype(int)-E[...,3])>45); ps=[]
            for a,b,c,e in rects(df):
                s=f[b:e,a:c]; p=[-1,0,c-a,e-b,a,b]
                if s[...,3].max()>0: p[0]=0; R.append((s,p))
                ps.append(p)
            pt.append(ps); ar.append(sum(p[2]*p[3] for p in ps)/(E.shape[0]*E.shape[1]))
        C.append((fl,[x1-x0,y1-y0,round((80*Q1-x0)/Q1,1),round((80*Q1-y0)/Q1+34,1)],base,pt)); print(V,d,'後段每格要存的比例',' '.join('%d'%(100*a) for a in ar),'塊數',max(map(len,pt)))
    x=y=sh=0
    for s,p in sorted(R,key=lambda k:-k[0].shape[0]):
        h,w=s.shape[:2]
        if x+w>W: x=0; y+=sh+2; sh=0
        p[0],p[1]=x,y; x+=w+2; sh=max(sh,h)
    H=(y+sh+1)//2*2; S=np.zeros((H,W,4),np.uint8)
    for s,p in R: S[p[1]:p[1]+p[3],p[0]:p[0]+p[2]]=s
    nm=(I+'try.webp') if TRY else O+'bones%d.webp'%d; sp.run(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgba','-s','%dx%d'%(W,H),'-i','-','-c:v','libwebp','-quality',QUAL,'-compression_level','5','-pix_fmt','yuva420p',nm],input=S.tobytes(),check=True)
    cells.append(C); tot+=os.path.getsize(nm); px+=W*H; print(d,W,H,os.path.getsize(nm)//1024,'KB',flush=True)
j=lambda v:json.dumps(v,separators=(',',':'),default=float).replace('.0]',']').replace('.0,',',')
k=8/len(cells); print('total KB',int(tot*k)//1024,'memory MB',int(px*4*k)//2**20)
if not TRY:
    js=open(G+'bones.js',encoding='utf-8').read().split('const BONES_ART')[0]+'const BONES_ART = {\n  frames: %d, late: %d, scale: %s, lateScale: %s,\n  cells: [\n%s\n  ],\n};\n'%(NF,LATE,(int(160*Q0)//2*2)/160,Q1,',\n'.join('    [\n'+',\n'.join('      { fall: %s,\n        size: %s, base: %s,\n        moves: %s }'%(j(a),j(b),j(c),j(p)) for a,b,c,p in C)+'\n    ]' for C in cells))
    open(G+'bones.js','w',encoding='utf-8',newline='\n').write(js)

"""Pruva • Fener Koyu villagers. Run with Blender -b -t 4 -P villagers.py.
Design coordinates are millimetres, Y up, +Z toward the viewer.
"""
import bpy, json, base64, random
from array import array
from pathlib import Path
from math import sin, cos, pi, sqrt, exp, acos
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
mat = bpy.data.materials.new("Pruva")
mat.use_nodes = True
nodes = mat.node_tree.nodes
paint = nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Paint"
mat.node_tree.links.new(paint.outputs[0], nodes.get("Principled BSDF").inputs[0])

def color(c):
    if isinstance(c,tuple): return c
    return tuple((c >> s) & 255 for s in (16,8,0))

def tone(c,t):
    return tuple(min(255,round(t*v)) for v in color(c))

class Part:
    def __init__(self):
        self.v, self.f, self.rgb = [], [], []

    def grid(self,rows,c,loop=True,cap=False):
        n = len(rows[0])
        start = len(self.v)
        for i,row in enumerate(rows):
            for j,p in enumerate(row):
                self.v.append(tuple(p))
                self.rgb.extend(color(c(i,j,p) if callable(c) else c))
            if not i: continue
            for j in range(n if loop else n-1):
                a = start+(i-1)*n+j
                b = start+(i-1)*n+(j+1)%n
                self.f.append((a,b,b+n,a+n))
        if cap:
            end = len(self.v)
            self.f.extend([tuple(reversed(range(start,start+n))),tuple(range(end-n,end))])

    def bake(self,name,offset):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x*.001,-z*.001,y*.001) for x,y,z in self.v],[],self.f)
        mesh.update()
        assert not mesh.validate()
        attr = mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='POINT')
        for i,item in enumerate(attr.data):
            item.color_srgb = [v/255 for v in self.rgb[i*3:i*3+3]]+[1]
        obj = bpy.data.objects.new(name,mesh)
        obj.location.x = offset
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(mat)
        for p in mesh.polygons: p.use_smooth = len(p.vertices)<=4
        mesh.calc_loop_triangles()
        def pack(code,values):
            return base64.b64encode(array(code,values).tobytes()).decode('ascii')
        print(name,len(self.v),len(mesh.loop_triangles))
        return [pack('h',(round(k*10) for v in self.v for k in v)),
                pack('B',self.rgb),pack('H',(k for tri in mesh.loop_triangles for k in tri.vertices))]

def loft(c,profile,n=20,warp=None,cap=True):
    rows=[]
    for y,w,d,x,z in profile:
        row=[]
        for j in range(n):
            a=j*2*pi/n
            p=(x+w*sin(a),y,z+d*cos(a))
            row.append(warp(*p,a) if warp else p)
        rows.append(row)
    part.grid(rows,c,cap=cap)

def oval(c,x,y,z,w,h,d,n=12,m=7):
    loft(c,[(y+h*sin(a),w*cos(a),d*cos(a),x,z)
            for a in [(i/m-.5)*3.10 for i in range(m+1)]],n)

def cord(c,points,r,n=7,flat=1):
    # Parallel-transport a tapered cross section around each curve.
    pts=list(map(V,points))
    rows=[]
    u=V((0,0,1))
    for i,p in enumerate(pts):
        t=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        if abs(u.dot(t))>.999: u=V((1,0,0))
        v=t.cross(u).normalized()
        u=v.cross(t).normalized()
        w=r[i] if isinstance(r,list) else r
        rows.append([p+w*(u*flat*cos(j*2*pi/n)+v*sin(j*2*pi/n)) for j in range(n)])
    part.grid(rows,c,cap=True)

def arc(c,a,b,d,r,n=8,flat=1,steps=8):
    ts=[i/steps for i in range(steps+1)]
    cord(c,[V(a)*(1-t)**2+V(b)*2*t*(1-t)+V(d)*t*t for t in ts],
         [r*(.08+sin(pi*t)**.58) for t in ts],n,flat)

def baker_eye(s,cy):
    # A low upper lid covers the top of the round iris. The eye group blinks
    # around its own centre, with the lid crease just above the lash line.
    def eye(u,v,z):
        return s*(34+u),cy+v-.022*u,90.3-.303*u-.0059*u*u+z
    def lid(u):
        k=max(.001,1-(u/16.6)**2)**.82
        return -4.55*k,5.1*k*(1+.009*u)
    us=[1.5*j for j in range(-11,12)]
    def patch(rows,c):
        part.grid(rows if s>0 else rows[::-1],c,False)
    patch([[eye(u,lo+(hi-lo)*t,1.1+2.7*sin(t*pi)*(hi-lo)/10)
            for u in us for lo,hi in [lid(u)]] for t in (0,.25,.5,.75,1)],0xe9d9c5)
    # Dark brown outer rim, warm brown centre and a smaller reflected light.
    for r,c,d in [(6.65,0x291c19,4.1),(5.75,0x603b23,4.5),(3.85,0x1d1514,4.9)]:
        rows=[]
        for t in (0,.2,.4,.6,.8,1):
            row=[]
            for j in range(-10,11):
                u=r*j/10
                h=sqrt(max(.001,r*r-u*u))
                lo,hi=lid(u)
                a,b=max(lo,.35-h),min(hi,.35+h)
                v=a+(b-a)*t
                row.append(eye(u,v,d-.024*(u*u+v*v)))
            rows.append(row)
        patch(rows,c)
    oval(0xffefd8,*eye(-s*2.3,2.1,5.15),1.12,1.1,.74,8,4)
    for edge,dy,d,r,c in [(0,-.15,1.65,.69,0x9d644e),(1,.08,4,1.32,0x493025),
                         (1,2.45,2.8,1.65,0xc68869),(1,4.8,1.7,.58,0x9e6048)]:
        cord(c,[eye(u,lid(u)[edge]+dy*(1-(u/17)**2),d) for u in us],
             [r*(1-(u/17)**2)**.45 for u in us],7)

def face(baker,base,parts):
    global part
    part=parts['head']
    # Jaw, cheek, temple and forehead sections. Eye line at 126 mm.
    profile=[(0,12,17,53),(6,32,41,40),(16,47,61,26),(29,56,78,12),
             (43,64,89,3),(60,69,96,-3),(74,74,98,-6),(90,79,100,-8),
             (104,81,101,-8),(115,82,101,-9),(126,82,101,-10),
             (137,81,102,-9),(148,81,104,-8),(162,82,104,-9),
             (180,81,102,-10),(196,77,96,-11),(213,68,84,-13),
             (228,51,65,-14),(237,29,41,-14),(241,7,12,-14)]
    def depth(x,y,z,a):
        f=abs(x)
        y-=base
        if cos(a)>0:
            # Flatten the facial plane, recess the sockets, raise cheekbones.
            z += (1-cos(a))*cos(a)*49
            z -= 5*exp(-((f-35)/22)**2-((y-126)/11)**2)
            z += 4*exp(-((f-43)/22)**2-((y-100)/18)**2)
            z += 3*exp(-((f-31)/25)**2-((y-146)/10)**2)
        return x,y+base+9*exp(-(y/33)**2),z
    def complexion(i,j,p):
        x,y,z=p
        y-=base
        blush=exp(-((abs(x)-51)/21)**2-((y-97)/16)**2) if z>0 else 0
        shade=1-.095*exp(-((y-131)/13)**2)-.08*exp(-((y-186)/13)**2)-.18*exp(-(y/16)**2)
        return tone((skin[0],skin[1]-21*blush,skin[2]-12*blush),shade)
    loft(complexion,[(base+y,w+(5+10*exp(-((y-35)/50)**2))*baker,d,0,z) for y,w,d,z in profile],56,depth)
    for s in (-1,1):
        x=s*(81+6*baker)
        oval(skin,x,base+97,0,15,27,14)
        oval(rose,x+s*4,base+98,10,9,18,6)
        arc(skin,(x,base+86,15),(x+s*13,base+110,19),(x,base+110,12),3)
        # Brows follow the curved forehead. A notch in the miller's outer brow.
        brow=[(12,143,95),(18,147,96),(30,150,94),(43,151-2*baker,90),
              (53,149-3*baker,85),(61,146-3*baker,79),(69,140-3*baker,69)]
        pts=[(s*x,base+y-3*baker,z+2*baker) for x,y,z in brow]
        if baker:
            pts=[(s*x,base+y,z) for x,y,z in [(12,140,96),(18,142,97),(30,144,96),
                 (42,145,93),(53,144,89),(61,142,83),(67,138,76)]]
            cord(0x493429,pts,[2,4.7,5.1,4.8,3.7,2.6,.45],8,.74)
        elif s<0:
            cord(0x281e20,pts[:5],[2,5,5.4,4.8,3.9],8,.69)
            cord(0x2c2121,[(s*57,base+147,82)]+pts[5:],[3.6,3,.5],8,.7)
        else: cord(0x281f20,pts,[1.8,4.9,5.4,4.9,3.9,3,.5],8,.69)
        if baker:
            part=parts['eyes']
            baker_eye(s,base+125)
        else:
            # Almond-shaped eyes, dark limbal rings and reflected light.
            part=parts['eyes']
            cx=s*(34+2*baker)
            cy=base+126
            def eye(u,v,d):
                return cx+s*u,cy+v*(.92-.12*baker)+u*(.108-.09*baker),89.8-u*.32-u*u*.005+d
            us=range(-18,19,3)
            def curve(u): return max(.001,1-(u/18.1)**2)**.75
            rows=[[eye(u,(v*7.9+.4)*curve(u),4*curve(u)*(1-v*v)) for u in us]
                  for v in (-1,-.5,0,.5,1)]
            part.grid(rows if s>0 else rows[::-1],0xffefdb,False)
            for radius,col,d in [(7.9,0x27191c,4.3),(6.7,0x64402a,4.7),(4.65,0x1c1519,5)]:
                rows=[[eye(radius*k*cos(a),.6+radius*k*sin(a),d-k*k*1.2) for a in
                       [i*2*pi/20 for i in range(20)]] for k in (1,.5,.01)]
                part.grid(rows if s>0 else rows[::-1],col)
            oval(0xfffbed,*eye(-s*2.6,3.2,5.4),1.65,1.55,1.1,8,4)
            for sign,r,col in [(1,1.9,0x392123),(-1,.9,0x995744)]:
                cord(col,[eye(u,sign*curve(u)*7.6,1.2) for u in us],
                     [r*(.43+curve(u)*.68) for u in us],6)
        part=parts['head']
    # Sculpt a continuous bridge and flared nose with small inset nostrils.
    loft(skin,[(base+y+4*baker,w,d,0,z-2*baker) for y,w,d,z in [
        (79,4,6,95),(82,11,10,97),(86,15,13,98),(92,14,16,99),
        (98,11,15,97),(112,9,11,94),(131,10,9,90),(146,14,8,84)]],18)
    for s in (-1,1):
        oval(skin,s*12,base+86+4*baker,98-2*baker,7.5,6.3,8)
        oval(0x844334,s*10,base+82.5+4*baker,105-2*baker,3.8,1.8,2)
    # Cupid's bow and a slight upturn at the corners.
    mouth=[(-28,56,87),(-21,55,91),(-12,54,94),(-6,55,95),(0,54,95),
           (6,55,95),(12,54,94),(21,56,91),(28,57,87)]
    for dy,col,r,zoff in [(2,0xae675a,2.1,0),(-2.8,0xcd806e,2.7,0),(0,0x693f38,1.05,2.25)]:
        cord(col,[(x,base+y+dy+3*baker,z+zoff+.6*baker) for x,y,z in mouth],
             [r*(1-abs(x)/28.3)**.55 for x,y,z in mouth])
    hair(baker,base)

def hair(baker,base):
    rng=random.Random(357)
    dark=0x211c20 if not baker else 0x896947
    palette=[0x251e20,0x302627,0x211c1e,0x392e2c,0x2d2424]
    if baker:
        # Sandy dark blond, with shaded roots and lighter ends.
        palette=[0xa3855f,0xb39469,0x987953,0xc2a477,0xb09168]
    w=93+4*baker
    # Lower hairline wraps behind the ears, sides taper at the temples.
    def scalp(a,t):
        f=cos(a)
        low=114+77*f**1.38 if f>0 else 107+52*f
        low-=18*exp(-((abs(sin(a))-.97)/.04)**2)*max(0,2*f)
        phi=acos((low-151)/100)*(1-t)
        k=sin(phi)*(1+.019*sin(a*31+t*4))
        return w*sin(a)*k,base+151+100*cos(phi),-10+116*f*k
    part.grid([[scalp(j*2*pi/64,i/16) for j in range(64)] for i in range(17)],dark,cap=True)
    for j in range(34):
        a=(j+1)*2*pi/35
        if cos(a)>.61: continue
        path=[scalp(a+(.13 if not baker else .06)*t,t) for t in (.0,.09,.19,.34,.56,.78)]
        cord(rng.choice(palette[:3]),path,[.6,5,7,8,9,4],7,.8)
    if baker:
        # A cropped, uneven fringe.
        for j in range(-14,15):
            x=j*5.65
            z=100-.0056*x*x
            y=base+177-rng.uniform(-2,10)+.001*x*x
            arc(rng.choice(palette),(x*.69,base+234-.004*x*x,z-45),
                (x,base+213,z+14),(x-3+rng.uniform(-4,4),y,z-6),
                rng.uniform(6,9),8,.85)
    else:
        # Swept lengths fan from an off-centre part and meet the sideburns.
        for s,count in [(-1,14),(1,9)]:
            for j in range(count):
                t=j/count
                x=17+s*(48+56*t if s<0 else 28+44*t)
                start=(34+s*11*t,base+209+26*t,79-57*t)
                bend=(s*(35+46*t),base+206+(43 if s<0 else 18)*t,115-58*t)
                end=(x,base+192-37*t**3,94-.007*x*x)
                arc(rng.choice(palette),start,bend,end,10+2*t,10,.86,11)

def legs(baker):
    denim=0x30394a if baker else 0x242936
    for s in (-1,1):
        dx=133+9*baker
        z=24*s
        def leg(rows,c):
            loft(c,[(h,w,d,s*x,a+z) for h,w,d,x,a in rows],18)
        leg([(89,58,64,dx,0),(136,57,61,dx,-3),(151,65,67,dx,2),
             (165,57,62,dx,-2),(201,62,65,dx,-8),(311,68+9*baker,76,127,-17),
             (390,61+12*baker,69,122,-4),(447,65+15*baker,75,121,10),
             (471,70+12*baker,77,120,4),(490,67+16*baker,77,119,5),
             (588,77+20*baker,87+18*baker,112,0),(745,95+30*baker,109+22*baker,96,-6),
             (858,102+9*baker,123+6*baker,87,-4),(942,95+9*baker,126+8*baker,86,-6)],denim)
        leg([(103,59,66,dx,0),(141,61,65,dx,0)],tone(denim,.81))
        # Trainers, with layered outsole, toe panel, heel tab and laces.
        def shoe(c,rows):
            loft(c,[(h,w,d,s*dx,z+a) for h,w,d,a in rows],22,
                lambda x,y,u,a:(x+s*.13*(u-z),y,u))
        shoe(0x34313a,[(0,53,125,40),(7,59,134,40),(13,59,135,40)])
        shoe(0xe9e1d2,[(10,59,135,40),(28,60,136,40),(36,56,133,40)])
        shoe(0x323544 if baker else 0xeee9dc,[(33,56,132,40),(55,55,127,39),
                (68,54,115,31),(79,50,89,12),(111,51,74,-8),(124,51,70,-10)])
        shoe(0x985638 if baker else 0x49576b,[(95,52,79,-7),(109,53,76,-9)])
        for i in range(4):
            u=z+74+i*13
            y=102-i*8
            x=s*(dx+.13*(u-z))
            cord(0xf9eedc,[(x-28,y-4,u),(x,y+3,u+6),(x+28,y-4,u)],3)
    loft(denim,[(752,130,98,0,-5),(826,189+36*baker,124+12*baker,0,-5),
                (958,174+42*baker,127+11*baker,0,-8)])

def hand(x,y,z,s):
    # Palm, curled fingers with staggered knuckles, opposing thumb.
    loft(skin,[(y+h,w,d,x+s*a,z+b) for h,w,d,a,b in [
        (-82,17,34,-3,4),(-66,23,43,0,6),(-32,26,42,0,6),(0,23,33,0,0),(24,26,34,0,-2)]],12)
    for i,length in enumerate([62,74,71,59]):
        u=z+31-18*i
        cord(skin,[(x,y-61,u),(x+s*3,y-94,u+2),(x-s*4,y-65-length*.8,u+5),
                   (x-s*16,y-65-length,u+7),(x-s*20,y-68-length,u+7)],[10,10,9,7,3],9)
    cord(skin,[(x-s*6,y-27,z+32),(x-s*15,y-55,z+50),
               (x-s*26,y-77,z+51),(x-s*30,y-84,z+49)],[17,14,11,5],10)

def hoodie():
    gray=0x9fa5ad
    edge=0x787f8b
    seam=0xc4c8cc
    def folds(x,y,z,a):
        k=3*sin(a*11+y*.013)+2*sin(a*19-y*.012)
        return x+k*sin(a),y,z+k*cos(a)
    rows=[(912,171,119,0,0),(970,180,124,0,0),(984,197,139,0,0),
          (1022,201,145,0,2),(1110,185,144,0,3),(1190,180,132,0,2),
          (1280,192,133,0,1),(1370,212,141,0,0),(1433,222,124,0,-2),
          (1473,198,108,0,-6),(1510,90,83,0,-8)]
    loft(gray,rows,42,folds)
    loft(edge,[(910,173,122,0,0),(919,178,125,0,0),(969,185,130,0,0)],36)
    loft(0x22212a,[(1398,18,18,0,121),(1440,90,71,0,60),(1513,96,99,0,0),
                  (1521,76,82,0,0)],28)
    # Open hood with deep inner lining, rolled drawcord channel and raised rim.
    oval(edge,0,1415,-120,206,138,106,30,14)
    oval(0x636973,0,1511,-115,165,53,104,26,12)
    for s in (-1,1):
        path=[(0,1506,-191),(s*107,1512,-157),(s*160,1515,-87),
              (s*155,1508,5),(s*114,1491,80),(s*56,1447,124),(s*8,1395,144)]
        cord(gray,path,[48,57,55,53,37,20,6],14)
        cord(seam,[(x,y+r,z+7) for (x,y,z),r in zip(path,[47,54,51,50,35,20,5])],5)
        # Curved patch pockets.
        lines=[(968,148,133),(996,155,147),(1042,128,152),(1094,99,152),(1148,86,144)]
        def patch(x,y,z): return s*x,y,z*sqrt(1-(x/202)**2)+7
        panel=[[patch(10+(w-10)*i/10,y,z) for i in range(11)] for y,w,z in lines]
        part.grid(panel if s>0 else panel[::-1],gray,False)
        cord(edge,[row[-1] for row in panel],6)
        cord(seam,[(x,y,z+5) for x,y,z in [row[-1] for row in panel]],1.8)
        cord(edge,[(s*9,h,z+d+5) for h,w,d,x,z in rows[:8]]+[(s*8,1398,145)],5)
        arm=[(842,45,48,258,64),(905,49,51,267,52),(924,62,65,273,50),
             (951,69,70,275,39),(980,61,65,271,37),(1015,65,66,272,28),
             (1100,72,76,269,2),(1145,73,78,266,-12),(1162,66,73,262,-7),
             (1190,76,78,256,-9),(1305,78,89,241,-7),(1400,81,97,219,-7),
             (1443,64,82,204,-6),(1469,39,61,193,-5),(1479,12,16,183,-6)]
        loft(gray,[(h,w*.92,d*.96,s*x*.97,z) for h,w,d,x,z in arm],24,folds)
        loft(edge,[(841,46,50,s*250,64),(903,52,55,s*259,52)],20)
        hand(s*250,857,64,s)
    zipper=[(0,h,z+d+6) for h,w,d,x,z in rows[:8]]+[(0,1398,146)]
    cord(0x565961,zipper,5)
    cord(0xc5c2b6,[(x,y,z+4) for x,y,z in zipper],2)
    oval(0xc8c8bf,0,1392,152,8,10,6)
    cord(0x5b5e65,[(-5,1390,157),(-7,1366,163),(7,1366,163),(5,1390,157)],2.6)

def puffer():
    ivory,coffee,trim,liner=0xf5f1df,0x644536,0x49332b,0x825f51
    # Use a common seam curve around front and back. Each panel swells
    # between the stitched edges, with tighter gathers above the elastic.
    angles=[j*2*pi/80 for j in range(80)]
    def panel(a,i):
        side=sin(a)**2
        arch=side**.75*1.24
        rows=[(780,222,164,9),(810,248,184,12),(836,264,200,14),
              (892,271,211,15),(960-50*arch,276,216,16),
              (1060-75*arch,272,211,15),(1107-99*arch,267,204,14),
              (1117-105*arch,260,197,13),(1126-103*arch,268,203,13),
              (1175-70*side,273,202,10),(1210-37*side,267,188,8),
              (1221-32*side,258,179,7),(1232-30*side,266,185,6),
              (1290-14*side,267,171,4),(1344,232,141,0),
              (1374,168,116,-4),(1392,100,96,-5)]
        y,w,d,z=rows[i]
        k=(1+5*exp(-((y-821)/40)**2))*(sin(23*a+y*.021)+.45*sin(35*a-y*.038))
        k+=2*sin(a*11+y*.014)
        return (w+k)*sin(a),y+1.5*sin(9*a+i*.6),(d+k)*cos(a)+z
    for lo,hi,c in [(0,7,coffee),(7,11,ivory),(11,16,ivory)]:
        part.grid([[panel(a,i) for a in angles] for i in range(lo,hi+1)],c)
    def rib(x,y,z,a):
        return x+sin(a)*1.6*cos(40*a),y,z+cos(a)*1.6*cos(40*a)
    loft(trim,[(778,222,166,0,9),(784,230,173,0,9),(806,233,175,0,9)],160,rib)
    for s in (-1,1):
        # Raised welt pocket follows the belly instead of a flat decal.
        opening=[panel(s*.69,i) for i in range(2,7)]
        cord(trim,opening,20,10,.35)
        cord(coffee,[(x,y,z+3) for x,y,z in opening],17,10,.37)
        for x,y,z in (opening[0],opening[-1]):
            cord(trim,[(x-16,y,z+9+11*s),(x+16,y,z+9-11*s)],1.6)
        sleeve=[(776,48,55,330,62),(794,64,69,333,58),(824,69,74,336,52),
                (899,73,81,341,29),(974,81,90,342,6),(1000,73,83,339,-4),
                (1029,82,95,333,-9),(1050,77,90,329,-8),(1117,87,102,315,-7),
                (1190,92,107,298,-6),(1255,96,110,278,-3),(1310,85,97,251,-4),
                (1341,63,73,224,-2),(1343,27,40,207,-2),(1351,2,3,191,0)]
        def arm(i,j):
            h,w,d,x,z=sleeve[i]
            a=2*pi*j/32
            k=2*sin(11*a+i*1.6)+2*sin(7*a-i*.96)
            return s*x+(w+k)*sin(a),h+4*sin(3*a+.93*i),(d+k)*cos(a)+z
        split=1 if s>0 else 17
        for lo,hi,c in [(split,split+16,coffee),(split+16,split+32,ivory)]:
            part.grid([[arm(i,j) for j in range(lo,hi+1)] for i in range(len(sleeve))],c,False)
        loft(trim,[(761,51,57,s*330,63),(767,54,60,s*330,63),
                   (792,56,64,s*331,60)],64,lambda x,y,z,a:(x+sin(a)*cos(16*a),y,z+cos(a)*cos(16*a)))
        hand(s*330,775,63,s)
    # Folded hood with two curved back seams and a lined standing collar.
    hood=[(1190,52,22,0,-177),(1207,99,42,0,-183),(1245,128,59,0,-178),
          (1320,150,76,0,-159),(1380,153,77,0,-144),(1427,141,62,0,-125),
          (1440,110,44,0,-117)]
    loft(ivory,hood,40,lambda x,y,z,a:(x,y+3*sin(5*a),z+3*cos(9*a)))
    for s in (-1,1):
        cord(0xe2ddc8,[(s*w*.46,h,z-.9*d) for h,w,d,_,z in hood],2.7)
    loft(liner,[(1350,84,85,0,-5),(1410,108,110,0,-11),(1439,123,126,0,-13)],36,
         lambda x,y,z,a:(x,y-48*cos(a)+4*sin(a*7),z),cap=False)
    loft(ivory,[(1347,132,146,0,-4),(1378,156,157,0,-7),
                (1412,151,152,0,-9),(1435,141,141,0,-11),(1439,123,126,0,-13)],48,
         lambda x,y,z,a:(x,y-48*cos(a)+4*sin(a*7),z),cap=False)
    for s in (-1,1):
        oval(trim,s*66,1381,126,7,7,6)
        cord(trim,[(s*66,1381,129),(s*78,1373,134),(s*93,1378,125)],2.5)
        oval(coffee,s*94,1378,127,6,5,6)
    zipline=[(0,y,z+5) for _,y,z in (panel(0,i) for i in range(14))]
    zipline.extend([(0,1328,157),(0,1364,149),(0,1394,131)])
    cord(trim,zipline,8,10,.54)
    cord(0x987d69,[(x,y,z+4) for x,y,z in zipline],2.2)
    oval(0x896f5f,0,1391,137,8,9,6)
    cord(trim,[(-4,1389,141),(-5,1365,159),(5,1365,159),(4,1389,141)],2.3)
    # Small embroidered chest mark.
    for path in [[(68,1267),(75,1278),(85,1276),(71,1269),(88,1271),(96,1275)],
                 [(72,1264),(93,1269)]]:
        cord(coffee,[(x,y,193-.00145*x*x-(y-1267)*.24) for x,y in path],1.7)

def occlusion(parts):
    # Bake short-range ambient occlusion into the vertex paint for the game.
    vertices,faces=[],[]
    for name,p in parts.items():
        if name=='eyes': continue
        start=len(vertices)
        vertices.extend(p.v)
        faces.extend([tuple(i+start for i in f) for f in p.f])
    tree=BVHTree.FromPolygons(vertices,faces)
    directions=[]
    for i in range(64):
        h=(i+.5)/32-1
        r=sqrt(1-h*h)
        directions.append(V((r*cos(2.4*i),h,r*sin(2.4*i))))
    for name,p in parts.items():
        if name=='eyes': continue
        mesh=bpy.data.meshes.new('Normals')
        mesh.from_pydata(p.v,[],p.f)
        mesh.update()
        for i,v in enumerate(mesh.vertices):
            total=0
            origin=v.co+v.normal*.6
            for d in directions:
                dot=v.normal.dot(d)
                if dot<.05: continue
                dist=tree.ray_cast(origin,d,104)[3]
                if dist is not None: total+=dot*(1-dist/104)
            p.rgb[3*i:3*i+3]=tone(tuple(p.rgb[3*i:3*i+3]),1-min(.32,total*.024))
        bpy.data.meshes.remove(mesh)

data=[]
for baker in (False,True):
    title,height,weight=('Fırıncı',1660,98) if baker else ('Değirmenci',1780,66)
    skin=color(0xe4a383 if baker else 0xdda07d)
    rose=0xba6752
    parts={k:Part() for k in ['legs','body','head','eyes']}
    part=parts['legs']
    legs(baker)
    part=parts['body']
    base=height-251
    r=74 if baker else 59
    loft(lambda i,j,p:tone(skin,[.78,.85,.77,.62,.61][i]),
         [(base+h,w,d,0,z) for h,w,d,z in [
             (-97,r+25,94,-8),(-56,r+10,84,-5),(-18,r,76,-6),(49,r-3,71,-12),(75,r-6,67,-13)]],24)
    if baker: puffer()
    else: hoodie()
    face(baker,base,parts)
    occlusion(parts)
    top=max(y for p in parts.values() for x,y,z in p.v)
    for p in parts.values():
        p.v=[(x,y*height/top,z) for x,y,z in p.v]
    data.append(dict(name=title,height=height/1000,kg=weight,
                     eye=(base+126)*height/top/1000,
                     parts={k:p.bake(title+' • '+k,baker-.5) for k,p in parts.items()}))
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Pruva-Koyluler.blend'),compress=True)
(root.parent/'models'/'villagers.json').write_text(json.dumps(data,separators=(',',':')),encoding='utf8')


"""Great white, in metres. Author in Three.js axes (+Y up, +Z snout)."""
import bpy, base64, json, struct
from pathlib import Path
from math import sin, cos, pi
from mathutils import Vector

root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
slate, deep, flank, tip = 0x455f73, 0x32485a, 0x688193, 0x2c3e4d
cream, pearl, ink, gill = 0xeef2f0, 0xc6d6d9, 0x060a10, 0x192935
gum, throat, ivory = 0x843e42, 0x371822, 0xfff9df
verts, faces, colors = [], [], []
def point(x,y,z):
    verts.append((x,-z,y))
    return len(verts)-1

def face(c,*ids):
    ids = tuple(dict.fromkeys(ids))
    if len(ids)>2:
        faces.append(ids)
        colors.append(c)

def join(a,b,paints):
    for i,c in enumerate(paints):
        j=(i+1)%len(a)
        face(c,a[i],a[j],b[j],b[i])

# Longitudinal stations: z, half beam, half depth, centre lift, colour boundary.
body = [
 (1.36,.321,.322,.018,-.028),(1.22,.364,.379,.014,-.065),
 (1.08,.393,.421,.012,-.041),(.93,.418,.46,.008,-.105),
 (.78,.435,.484,.006,-.077),(.62,.45,.502,0,-.14),
 (.42,.458,.515,0,-.105),(.15,.451,.51,0,-.156),
 (-.12,.424,.478,0,-.102),(-.35,.381,.425,0,-.109),
 (-.61,.326,.36,.004,-.05),(-.84,.26,.286,.016,-.078),
 (-1.07,.19,.221,.026,-.043),(-1.3,.129,.168,.033,-.058),
 (-1.51,.092,.123,.045,-.026),(-1.69,.074,.103,.059,-.02),
 (-1.82,.054,.087,.086,-.016),(-1.94,.025,.046,.115,-.01)]
def section(z,w,h,y,r):
    return [(0,y+h),(.36*w,y+.93*h),(.68*w,y+.73*h),(.9*w,y+.44*h),
            (.986*w,y+.16*h),(w,y+r*.34),(.993*w,y+r),
            (.90*w,y-.47*h),(.68*w,y-.74*h),(.37*w,y-.93*h),(0,y-h)]
paint=[deep,deep,slate,slate,slate,flank,pearl,cream,cream,cream]
def ring(s,z,profile):
    return [point(s*x,y,z) for x,y in profile]

def fin(stations,axis=(1,0,0),under=deep):
    # Tapered airfoil sections from leading to trailing edge.
    last=None
    for i,(lead,trail,r) in enumerate(stations):
        a,b=Vector(lead),Vector(trail)
        row=[point(*(a.lerp(b,u)+Vector(axis)*(r*v))) for u,v in
             [(0,0),(.27,1),(.71,.62),(1,0),(.71,-.62),(.27,-1)]]
        if last:
            join(last,row,[tip]*6 if i==len(stations)-1 else [slate,deep,deep,under,under,under])
        else: face(deep,*row)
        last=row
    face(tip,*last)

def bead(x,y,z,rx,ry,rz,c):
    last=None
    for j in range(7):
        a=pi*j/6
        row=[point(x+rx*cos(a),y+ry*sin(a)*cos(i*pi/6),z+rz*sin(a)*sin(i*pi/6)) for i in range(12 if j not in (0,6) else 1)]
        if len(row)==1: row*=12
        if last: join(last,row,[c]*12)
        last=row

for s in (-1,1):
    rows=[ring(s,p[0],section(*p)) for p in body]
    for a,b in zip(rows,rows[1:]): join(a,b,paint)
    face(deep,*rows[-1])
    # Split the forward rings into a projecting nose and a shorter lower jaw.
    first=section(*body[0])
    up,lo=rows[0][:7],rows[0][6:]
    lips=[(*first[6],1.36,*first[6],1.36)]
    for z,w,top,u,l,bottom in [
        (1.48,.299,.276,-.041,-.108,-.297),
        (1.61,.256,.219,-.056,-.189,-.274),
        (1.72,.189,.166,-.065,-.206,-.259),
        (1.79,.11,.119,-.061,-.211,-.248),
        (1.82,0,.083,-.056,-.21,-.243)]:
        h=top-u
        upper=[(0,top),(.37*w,u+.94*h),(.7*w,u+.78*h),(.94*w,u+.54*h),
               (1.03*w,u+.31*h),(1.01*w,u+.14*h),(w,u)]
        lower=[(.94*w,l),(.85*w,(l+bottom)*.5),(.55*w,bottom+.008),(0,bottom)]
        uz=z if w else 1.9
        nxt=ring(s,uz,upper) if w else [point(0,y,uz-.08*(1-(y-u)/h)**2) for x,y in upper]
        low=ring(s,z-.048,lower[:2]+[(.72*w,bottom+.016)]+lower[2:])
        join(up,nxt,[deep,slate,slate,flank,pearl,cream])
        join(lo,low,[pearl,cream,cream,cream])
        up,lo=nxt,low
        lips.append((w,u,z,.94*w,l,z-.048))
    last=None
    for x,u,z,q,l,k in lips:
        row=[point(s*x,u,z),point(.95*s*x,u-.009,z-.012),
             point(.68*s*x,(u+l)*.5,z-.14),point(.94*s*q,l+.009,k-.01),point(s*q,l,k)]
        if last: join(last,row,[gum,throat,throat,gum])
        last=row
    for a,b in zip(lips,lips[1:]):
        for j in range(3):
            for offset,direction in [(0,-1),(3,1)]:
                def tooth(t,depth):
                    p=[v+(w-v)*t for v,w in zip(a,b)]
                    x,y,z=p[offset:offset+3]
                    return point(s*x*(1-.045*depth),y+direction*depth*min(.069,(p[1]-p[4])*.46),z-.006*depth)
                face(ivory,tooth((j+.03)/3,0),tooth((j+.96)/3,0),tooth((j+.58)/3,1))
    bead(s*.293,.076,1.485,.036,.047,.051,tip)
    bead(s*.308,.077,1.49,.03,.039,.041,ink)
    bead(s*.335,.091,1.498,.005,.007,.007,0xc6e5ef)
    bead(s*.175,.009,1.739,.012,.009,.023,gill)
    for i in range(5):
        z=1.17-i*.083
        last=None
        for j in range(5):
            t=j/4
            k=z-.036*sin(pi*t)
            p,q=next((p,q) for p,q in zip(body,body[1:]) if p[0]>=k>=q[0])
            profile=section(*(v+(w-v)*(p[0]-k)/(p[0]-q[0]) for v,w in zip(p,q)))
            y=.16-(.335-i*.014)*t
            radius=next(a+(b-a)*(h-y)/(h-l) for (a,h),(b,l) in zip(profile,profile[1:]) if h>=y>=l)
            x=s*(radius+.006)
            row=[point(x,y,k),point(x,y,k+.005+.016*sin(pi*t))]
            if last: join(last,row,[gill])
            last=row
    fin([((s*.32,-.15,.817),(s*.32,-.22,.19),.078),
         ((s*.57,-.169,.64),(s*.57,-.218,.136),.066),
         ((s*.93,-.223,.319),(s*.93,-.253,-.016),.044),
         ((s*1.19,-.304,.015),(s*1.19,-.305,-.136),.022),
         ((s*1.31,-.36,-.184),(s*1.31,-.36,-.222),.006)],(0,1,0),pearl)
    fin([((s*.123,-.253,-.635),(s*.123,-.166,-1.04),.043),
         ((s*.268,-.311,-.868),(s*.268,-.29,-1.04),.024),
         ((s*.338,-.337,-1.13),(s*.338,-.336,-1.16),.005)],(0,1,0),pearl)
    fin([((s*.054,.052,-1.23),(s*.054,.073,-1.87),.041),
         ((s*.14,.053,-1.54),(s*.14,.07,-1.82),.019),
         ((s*.18,.062,-1.72),(s*.18,.065,-1.765),.004)],(0,1,0))

def vertical(rows):
    fin([((0,y,a),(0,y,b),r) for y,a,b,r in rows])
vertical([(.38,.422,-.442,.092),(.55,.306,-.303,.08),(.79,.12,-.225,.056),
          (1.019,-.094,-.233,.028),(1.11,-.214,-.254,.009)])
vertical([(.146,-1.13,-1.46,.044),(.243,-1.22,-1.38,.029),(.335,-1.337,-1.37,.006)])
vertical([(-.088,-1.27,-1.56,.035),(-.154,-1.34,-1.49,.024),(-.234,-1.46,-1.49,.006)])
vertical([(.06,-1.64,-1.99,.079),(.26,-1.77,-2.01,.069),(.53,-1.936,-2.104,.046),
          (.773,-2.119,-2.235,.026),(.926,-2.275,-2.3,.006)])
vertical([(.06,-1.64,-1.99,.079),(-.147,-1.797,-2.022,.054),
          (-.404,-2.01,-2.101,.032),(-.561,-2.172,-2.205,.007)])

mesh=bpy.data.meshes.new('Carcharodon carcharias')
mesh.from_pydata(verts,[],faces)
palette=list(dict.fromkeys(colors))
for c in palette:
    m=bpy.data.materials.new('%06X'%c)
    m.diffuse_color=(*[((c>>k&255)/255)**2.2 for k in (16,8,0)],1)
    mesh.materials.append(m)
for f,c in zip(mesh.polygons,colors): f.material_index=palette.index(c)
obj=bpy.data.objects.new('Büyük beyaz',mesh)
bpy.context.collection.objects.link(obj)
import bmesh
bm=bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0001)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(mesh)
bm.free()
mesh.update()
mesh.calc_loop_triangles()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.shading.color_type='MATERIAL'
            space.overlay.show_overlays=False
            space.region_3d.view_rotation=(.5,.5,.5,.5)
            space.region_3d.view_distance=5
            space.region_3d.view_perspective='ORTHO'
def pack(fmt,values):
    return base64.b64encode(struct.pack('<%d%s'%(len(values),fmt),*values)).decode()
xyz=[round(d*1000) for p in mesh.vertices for d in (p.co.x,p.co.z,-p.co.y)]
tri=[i for f in mesh.loop_triangles for i in f.vertices]
ids=[f.material_index for f in mesh.loop_triangles]
assert 0<=min(tri)<=max(tri)<len(mesh.vertices)<65535
assert -32768<=min(xyz)<=max(xyz)<=32767 and max(ids)<len(palette)<=256
data=dict(scale=1000,palette=palette,xyz=pack('h',xyz),tri=pack('H',tri),color=pack('B',ids))
path=root.parent/'models/shark.json'
path.write_text(json.dumps(data,separators=(',',':')))
bpy.context.preferences.filepaths.save_version=0
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Pruva-Kopekbaligi.blend'),compress=True)
check=json.loads(path.read_text())
xyz=struct.unpack('<%dh'%len(xyz),base64.b64decode(check['xyz']))
bounds=[(min(xyz[k::3]),max(xyz[k::3])) for k in range(3)]
assert bounds[2]==(-2300,1900)
print('Shark:',len(xyz)//3,'vertices,',len(ids),'triangles, bounds mm',bounds)

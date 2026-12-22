"""Floating grocer. Author in game metres, with forward along negative z."""
import array
import base64
import json
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector, Quaternion

root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
white, coral, blue, aqua = 0xfffcf3, 0xe85a24, 0x1976b8, 0x20c9c0
navy, rubber, steel, pane = 0x112a40, 0x17212a, 0xb5cbd2, 0x124565
wood, cream, light = 0xa35532, 0xffe4b4, 0xffdc83
parts = {key: [] for key in ('hull', 'interior', 'glass', 'radar')}
pivot = (0, 10.24, -1.7)
part = 'hull'


def face(c, *points):
    parts[part].append((c, points))


def join(c, a, b):
    for i in range(len(a)):
        face(c, a[i-1], a[i], b[i], b[i-1])


def solid(c, a, b):
    face(c, *reversed(a))
    join(c, a, b)
    face(c, *b)


def slab(c, y, h, plan):
    solid(c, *[[(x, level, z) for x, z in plan] for level in (y-h/2, y+h/2)])


def box(c, x, y, z, w, h, d):
    slab(c, y, h, [(x+i*w/2, z+j*d/2) for i,j in [(-1,1),(1,1),(1,-1),(-1,-1)]])


def rod(c, a, b, r=.04, n=5):
    axis = (Vector(b)-Vector(a)).normalized()
    u = axis.orthogonal().normalized()*r
    v = axis.cross(u)
    offsets = [cos(tau*i/n)*u+sin(tau*i/n)*v for i in range(n)]
    solid(c, *[[tuple(Vector(p)+q) for q in offsets] for p in (a,b)])


def globe(c, x, y, z, w, h, d, n=5, rows=2):
    rings = []
    for j in range(1, rows):
        a = tau*j/(2*rows)
        rings.append([(x+w*sin(a)*cos(tau*i/n), y-h*cos(a), z+d*sin(a)*sin(tau*i/n)) for i in range(n)])
    for i in range(n):
        face(c, (x,y-h,z), rings[0][i-1], rings[0][i])
        face(c, (x,y+h,z), rings[-1][i], rings[-1][i-1])
    for a,b in zip(rings,rings[1:]):
        join(c,b,a)


def rail(a, b, count, h=.93, paint=steel):
    a,b = Vector(a),Vector(b)
    for i in range(count+1):
        p = a.lerp(b,i/count)
        rod(paint,p,p+Vector((0,h,0)),.034,4)
    for dy in (h*.47,h):
        off = Vector((0,dy,0))
        rod(paint,a+off,b+off,.036,5)


# Sheer, flare and hard chines. The last two stations form a swim platform.
stations = [(-17,.05,3.7),(-15,1.96,3.35),(-12,3.52,2.91),(-9,4.19,2.38),
            (-6,4.46,2.12),(-3,4.46,2.12),(5,4.46,2.12),(9,4.46,2.12),
            (11,4.42,1.94),(13,4.31,1.51),(17,4.12,1.51)]


def contour(y, scale, rake):
    return [(s*w*scale, top if y is None else y, z+rake*max(0,(-z-9)/8))
            for s,seq in [(1,stations),(-1,reversed(stations))] for z,w,top in seq]


keel = contour(-1.48,.67,3.55)
water = contour(0,.94,2.32)
stripe = contour(.17,.95,2.19)
rim = contour(None,1,0)
face(navy,*reversed(keel))
join(navy,keel,water)
join(white,water,stripe)
for i in range(len(rim)):
    a,b,c,d = stripe[i-1],stripe[i],rim[i],rim[i-1]
    lo,hi = sorted([a[2],b[2]])
    if i in (1,len(rim)-1):
        # Open the bow panel around the hawse, then inset its backing.
        s = 1 if i==1 else -1
        def hawse(u,v,depth=0):
            p = Vector(stripe[0]).lerp(Vector(stripe[1]),u)
            q = Vector(rim[0]).lerp(Vector(rim[1]),u)
            x,y,z = p.lerp(q,v)
            return (s*(x-depth),y,z)
        corners = [(0,0),(1,0),(1,1),(0,1)]
        opening = [(.27,.35),(.84,.35),(.9,.71),(.32,.71)]
        outer = [hawse(*p) for p in opening]
        inner = [hawse(*p,.19) for p in opening]
        join(coral,[hawse(*p) for p in corners],outer)
        join(steel,outer,inner)
        face(rubber,*inner)
        for u,v in [(.58,.67),(.39,.51),(.77,.51)]:
            rod(steel,hawse(.58,.41,.045),hawse(u,v,.045),.058)
    elif (lo,hi) in [(-9,-6),(5,9)]:
        if a[2]>b[2]:
            a,b,c,d = b,a,d,c
        orange = lo == -9
        face(coral if orange else white,a,b,d)
        face(white if orange else coral,b,c,d)
    else:
        face(coral if hi<=-9 or lo>=9 else white,a,b,c,d)
# Close the gunwales against the deck and follow the flare down to the stem.
for s in (-1,1):
    for (z,w,y),(zz,ww,yy) in zip(stations,stations[1:]):
        def inboard(z,w,y):
            if z<=-9:
                return (s*w*.96,2.47,z+.73*max(0,(-z-9)/8))
            return (s*min(w-.02,4.05),1.55,z)
        face(white,(s*w,y,z),(s*ww,yy,zz),inboard(zz,ww,yy),inboard(z,w,y))
nose = [(x*.96,z+.73*(-z-9)/8) for x,y,z in rim if z<=-9]
slab(white,2.41,.12,nose)
for s in (-1,1):
    for i in range(4):
        a,b = rim[i:i+2]
        rod(white,(s*a[0],a[1],a[2]),(s*b[0],b[1],b[2]),.075)
        if i<3:
            rail((s*a[0],a[1],a[2]),(s*b[0],b[1],b[2]),1,.61)
    for i in range(10):
        z = -7.2+i*1.79
        for c,r,x in [(steel,1,4.408),(navy,.81,4.424)]:
            face(c,*[(s*(x+.041*r*sin(j*tau/10)),1.39+r*.36*sin(j*tau/10),z+r*(.53*cos(j*tau/10)-.15*sin(j*tau/10)))
                     for j in range(10)])
    for c,y in [(blue,.67),(aqua,.82)]:
        def stripe_point(z,h):
            return (s*(4.26+.115*(y+h-.17)-max(0,-z-6)*.085),y+h,z)
        wave = [(-8,.38),(-6,.19),(-4,0),(4,0),(8,.32)]
        for (z1,h1),(z2,h2) in zip(wave,wave[1:]):
            face(c,stripe_point(z1,h1),stripe_point(z2,h2),stripe_point(z2,h2+.108),stripe_point(z1,h1+.108))
    for z in (-5.8,1.8,7.9,10.6):
        rod(rubber,(s*4.43,.57,z+.18),(s*4.43,2.02,z-.18),.17,8)
        rod(steel,(s*4.43,2,z-.18),(s*4.18,2.3,z-.32))
    for z in (-11.7,14.4,16.32):
        x = s*(2.83 if z<0 else 3.87)
        y = 2.47 if z<0 else 1.55
        rod(navy,(x,y,z),(x,y+.24,z),.12,8)
        box(steel,x,y+.25,z,.29,.075,.52)
    rail((s*4.09,1.55,11),(s*4.02,1.55,16.8),5)
    rail((s*4.02,1.55,16.8),(s*1.86,1.55,16.8),2)
for i in range(13):
    rod(rubber if i%2 else 0x303841,(0,.42+i*.215,-14.98-i*.15),
        (0,.61+i*.215,-15.11-i*.15),.19,10)

box(wood,0,1.445,13,8.23,.16,8)
for i in range(31):
    box([0xdf975c,0xe8aa6a,0xd98b52][i%3],0,1.535,9.14+i*.257,8.21,.03,.243)
box(cream,0,1.46,0,8.32,.18,18.1)
box(white,0,2,-9.39,6.7,.94,.61)
# Salon with chamfered corners and a recessed aft entry
plan = [(4.25,9),(4.25,-7.8),(3.32,-9.7),(-3.32,-9.7),(-4.25,-7.8),(-4.25,9)]
slab(white,4.54,.35,plan)
slab(blue,4.73,.065,plan)
box(white,0,4.51,10.22,6.04,.40,2.46)
box(blue,0,4.73,10.22,6.06,.065,2.46)
for s in (-1,1):
    x = 4.2*s
    box(white,x,2.12,.58,.14,.48,16.9)
    box(navy,x,2.39,.58,.15,.08,16.9)
    box(white,s*2.96,2.99,9,2.57,2.91,.18)
    box(blue,s*2.96,2.45,9.11,2.57,.12,.08)
    box(white,s*2.85,2.97,11.12,.19,2.91,.22)
    box(white,s*1.66,2.95,9.1,.13,2.8,.17)
    box(steel,s*.087,2.89,9.13,.085,2.68,.12)
    box(navy,s*.23,2.76,9.19,.055,.68,.085)
    for j in range(7):
        box(white,x,3.34,-7.8+j*2.8,.16,2.1,.126)
    rod(white,(x,2.31,7.36),(x,4.43,8.93),.21,6)
    rod(white,(x,2.3,-7.74),(x,4.43,-6.4),.18,6)
    rod(white,(x,2.31,-7.8),(s*3.32,2.4,-9.7),.12)
    box(white,s*3.32,3.4,-9.7,.16,2.09,.16)
    part = 'glass'
    face(pane,(x,2.4,9),(x,2.4,-7.8),(x,4.4,-7.8),(x,4.4,9))
    face(pane,(x,2.4,-7.8),(s*3.32,2.4,-9.7),(s*3.32,4.4,-9.7),(x,4.4,-7.8))
    face(0x419ba6,(0,1.56,9),(s*1.62,1.56,9),(s*1.62,4.31,9),(0,4.31,9))
    part = 'hull'
    # Twin stair flights, outboard of the covered porch
    for i in range(16):
        box(white,s*3.64,1.69+i*.205,13.36-i*.30,1.16,.105,.33)
    for dx in (-.53,.53):
        xx=s*(3.64+dx)
        rod(blue,(xx,1.55,13.52),(xx,4.67,8.84),.096)
        rail((xx,1.78,13.36),(xx,4.84,8.86),4)
part = 'glass'
face(pane,(-3.32,2.45,-9.7),(3.32,2.45,-9.7),(3.32,4.39,-9.7),(-3.32,4.39,-9.7))
part = 'interior'
box(light,0,4.21,9.17,3.45,.2,.21)
for x in (-2.9,-1,1,2.9):
    box(light,x,4.33,0,.16,.08,17.4)
for x in (-1.9,1.9):
    box(light,x,4.28,10.18,.36,.09,1.69)
    # Chilled aisles facing the side glazing
    s = 1 if x>0 else -1
    for z in (-5.48,.02,5.52):
        box(cream,x,2.67,z,.85,2.23,4.25)
        for i in range(4):
            y = 1.94+i*.46
            box(white,x+s*.46,y,z,.69,.085,4.26)
            for j in range(8):
                col = [0xf99b24,0xd73e38,white,0x81bf51,aqua,cream][(j+i)%6]
                box(col,x+s*.56,y+.2,z-1.78+j*.51,.33,.32,.43)
    for j,c in enumerate([0xff8113,0xffdf34,0x83bd35,0x2f9a49,0xee3422,0xffac21]):
        z = -6+j*2.54
        box(wood,s*3.48,2.14,z,.92,1.14,2.23)
        box(cream,s*3.48,2.72,z,1,.13,2.32)
        for k in range(10):
            globe(c,s*(3.28+.38*(k%2)),2.92+.14*(k%2),z-.88+.438*(k//2),
                  .21,.105 if j==1 else .215,.245 if j==1 else .21)
box(steel,0,2.83,-8.25,3.35,2.56,1.05)
for i in range(3):
    box(navy,0,2.14+i*.69,-7.69,2.82,.56,.09)
    box(light,0,2.33+i*.69,-7.625,2.51,.047,.05)
    for j in range(5):
        globe(0xdf8b31,j*.51-1,2.08+i*.69,-7.61,.23,.115,.16)
box(wood,0,2.04,-6.38,2.6,.98,.82)
box(cream,0,2.56,-6.38,2.74,.12,.95)
part = 'hull'

# Raked windscreen, rounded visor and upper promenade
bridge = [(3.55,-2),(3.55,-7.6),(2.34,-9.9),(-2.34,-9.9),(-3.55,-7.6),(-3.55,-2)]
slab(white,5.2,.92,bridge)
lower = [(x,5.64,z) for x,z in bridge]
upper = [(x*.93,7.03,z+.66 if z<-3 else z) for x,z in bridge]
part = 'glass'
join(pane,lower,upper)
part = 'hull'
for a,b in zip(lower,upper):
    rod(white,a,b,.093)
box(navy,0,5.63,-8.51,4.1,.34,1.02)
visor = [(3.89,-1.62),(3.89,-7.45),(3.42,-8.94),(2.28,-10.07),(0,-10.47),
         (-2.28,-10.07),(-3.42,-8.94),(-3.89,-7.45),(-3.89,-1.62)]
slab(white,7.04,.16,visor)
solid(blue,[(x,7.1,z) for x,z in visor],[(x*.89,7.42,z*.9-.45) for x,z in visor])
box(0x4b9965,0,4.78,3.52,8.18,.044,10.9)
box(0x4b9965,0,4.78,10.17,5.75,.044,2.38)
rail((-2.87,4.8,11.33),(2.87,4.8,11.33),4,1,white)
for s in (-1,1):
    rail((s*4.1,4.8,-2),(s*4.1,4.8,8.58),7,1,white)
    rail((s*2.87,4.8,9),(s*2.87,4.8,11.33),2,1,white)
    for z in (-.55,6.98):
        box(white,s*2,5.05,z,2.96,.51,.95)
        box(aqua,s*2,5.39,z,2.86,.18,.92)
        box(white,s*2,5.6,z-.44 if z<0 else z+.44,2.98,.74,.19)
    box(white,s*1.86,5.53,1.21,1.89,.1,.81)
    rod(steel,(s*1.86,4.8,1.21),(s*1.86,5.5,1.21),.09)
    for z in (-1.8,3.42,8.38):
        rod(white,(s*3.57,4.8,z),(s*3.19,7.73,z),.074)
        if s==1:
            rod(white,(-3.19,7.73,z),(3.19,7.73,z),.084)
    rod(white,(s*3.19,7.73,-1.8),(s*3.19,7.73,8.38),.089)
    box(blue,s*3.19,7.65,3.29,.15,.11,10.24)
    def section(i):
        a = tau*i/32
        return [(s*3.84+.28*sin(b),6.57+(1.49+.28*cos(b))*cos(a),
                 3.42+(1.49+.28*cos(b))*sin(a)) for b in (tau*j/7 for j in range(7))]
    for i in range(32):
        join(white if i%8 in (3,4) else coral,section(i),section(i+1))
    rod(white,(s*2.55,7.29,-3.76),(s*2.55,7.98,-3.76),.19)
    globe(white,s*2.55,8.31,-3.76,.56,.61,.56,10,6)
    rod(white,(0,7.59,-1.7),(s*1.79,9.14,-1.7),.064)
    globe(0xf72a24 if s<0 else 0x18eb83,s*2.06,9.34,-1.7,.14,.21,.14,8,4)
    def cord(i):
        u = i/19
        return (s*2.86*u,9.77-3.95*u-.55*sin(u*tau/2),-1.7+13*u)
    for i in range(19):
        a,b=cord(i),cord(i+1)
        rod(navy,a,b,.017,3)
        face([coral,white,blue,0xffbd2d,aqua][i%5],a,b,(a[0],a[1]-.64,a[2]+.28))
rod(white,(0,4.78,-1.7),(0,10.15,-1.7),.126,9)
rod(white,(-2.11,9.13,-1.7),(2.11,9.13,-1.7),.093)
part = 'radar'
box(white,0,0,0,3.08,.23,.42)
box(blue,0,.13,0,3.09,.047,.43)
rod(navy,(0,-.28,0),(0,0,0),.21,9)

scale = 1000
data = dict(scale=scale, pivot=pivot)
materials = {}


def pack(fmt, values):
    return base64.b64encode(array.array(fmt,values)).decode()


for name, polygons in parts.items():
    coords, faces, colors = {}, [], []
    for color, points in polygons:
        ids = []
        for p in points:
            key = tuple(round(d*scale) for d in p)
            ids.append(coords.setdefault(key,len(coords)))
        faces.append(ids)
        colors.append(color)
    assert len(coords)<65535 and all(-32768<=d<=32767 for p in coords for d in p)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x/scale,-z/scale,y/scale) for x,y,z in coords],[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    if name=='radar':
        obj.location = (pivot[0],-pivot[2],pivot[1])
    palette = list(dict.fromkeys(colors))
    for c in palette:
        key = (c,name=='glass')
        if key not in materials:
            mat = bpy.data.materials.new('%06x'%c)
            mat.diffuse_color = (*[((c>>i&255)/255)**2.2 for i in (16,8,0)],.42 if key[1] else 1)
            materials[key] = mat
        mesh.materials.append(materials[key])
    for f,c in zip(mesh.polygons,colors):
        f.material_index = palette.index(c)
    mesh.calc_loop_triangles()
    data[name] = dict(palette=palette,xyz=pack('h',(d for p in coords for d in p)),
                      tri=pack('H',(i for f in mesh.loop_triangles for i in f.vertices)),
                      color=pack('B',(f.material_index for f in mesh.loop_triangles)))
    print(name,len(coords),len(mesh.loop_triangles))

for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'MATERIAL'
            view.overlay.show_overlays = False
            view.region_3d.view_rotation = Quaternion((0,0,1),1.01) @ Quaternion((1,0,0),1.22)
            view.region_3d.view_location = (0,0,3.7)
            view.region_3d.view_distance = 36
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.filepaths.file_preview_type = 'NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Pruva-Market-Gemisi.blend'),compress=True)
(root.parent/'models/market-ship.json').write_text(json.dumps(data,separators=(',',':')))

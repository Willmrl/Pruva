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
white, coral, blue, aqua = 0xfffcf3, 0xf36122, 0x1069ae, 0x20c9c0
navy, rubber, steel, pane = 0x112a40, 0x17212a, 0xb5cbd2, 0x124565
wood, cream, light = 0xa35532, 0xffe4b4, 0xffdc83
parts = {key: [] for key in ('hull', 'interior', 'glass', 'radar')}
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
stations = [(-17,.05,3.7),(-15,2.08,3.43),(-12,3.61,2.98),(-9,4.19,2.38),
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
    for i in range(9):
        z = -5.36+i*1.79
        for c,r,x in [(steel,1,4.408),(navy,.81,4.424)]:
            face(c,*[(s*(x+.041*r*sin(j*tau/10)),1.39+r*.36*sin(j*tau/10),z+r*(.53*cos(j*tau/10)-.15*sin(j*tau/10)))
                     for j in range(10)])
    for c,y in [(blue,.67),(aqua,.82)]:
        def stripe_point(z,h):
            return (s*(4.253+.115*(y+h-.17)),y+h,z)
        wave = [(-5.99,.19),(-4,0),(4,0),(8,.32)]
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

# Market deck. Export the fixture footprints and the actual product sockets together.
fixtures, signs, stock = [], [], []
teak, oak, mint, enamel = 0xcd804c, 0x874329, 0x008984, 0x073957
pivot = (0, 11.06, -5.35)


def block(level, x, z, w, d):
    fixtures.append([level,x,z,w,d])


def sign(text,x,y,z,w,h,angle=0,color=enamel):
    signs.append([text,x,y,z,w,h,angle,color])


def stairs(x,start,end,low,high,width,count):
    step, rise = (start-end)/count, (high-low)/count
    for i in range(count):
        z, y = start-(i+.5)*step, low+(i+1)*rise
        box(white,x,y-rise*.5-.017,z,width,rise-.027,step)
        box(teak,x,y-.017,z,width,.034,step+.014)
        box(cream,x,y+.004,z+step*.42,width-.06,.008,.036)
    for side in (-1,1):
        xx = x+side*(width/2-.035)
        rod(blue,(xx,low-.08,start),(xx,high-.08,end),.105)
        rail((xx,low+.09,start),(xx,high+.09,end),5,1,white)


# Teak boarding platform, twin flights and sheltered entrance.
box(wood,0,1.445,13,8.23,.16,8)
for i in range(32):
    box([0xdf975c,0xe8aa6a,0xd98b52][i%3],0,1.535,9.125+i*.25,8.21,.03,.238)
plan = [(4.25,9),(4.25,-7.8),(3.39,-9.76),(2.51,-10.04),(-2.51,-10.04),(-3.39,-9.76),(-4.25,-7.8),(-4.25,9)]
slab(white,4.54,.34,plan)
slab(blue,4.735,.05,plan)
slab(teak,4.78,.04,plan)
for c,y,h in [(white,4.54,.34),(blue,4.735,.05),(teak,4.78,.04)]:
    box(c,0,y,10.22,5.5,h,2.44)
box(navy,0,4.26,11.39,5.48,.52,.15)
sign('DENİZCİK  MARKETÇİK  GEMİCİK',0,4.26,11.47,5.44,.49,0,coral)
box(mint,0,1.562,9.9,2.65,.024,1.6)
for s in (-1,1):
    stairs(3.47*s,13.85,9,1.55,4.8,1.42,17)
    box(white,s*2.62,2.97,11.1,.16,2.86,.21)
    box(white,s*2.78,2.96,9,2.90,2.82,.16)
    for i in range(9):
        box(teak,s*(1.49+.135*i),2.93,9.12,.097,2.74,.09)
    box(mint,s*1.32,2.95,9.07,.11,2.80,.22)
    box(navy,s*1.31,2.94,9.17,.13,2.75,.036)
    box(light,s*1.31,2.94,9.2,.039,2.68,.02)
    sign('↑  ÜST GÜVERTE',s*2.06,3.17,9.18,1.22,.25)
    box(white,s*4.19,1.97,.57,.22,.87,16.9)
    box(navy,s*4.2,2.39,.57,.25,.09,16.9)
    for j in range(7):
        box(white,s*4.18,3.4,-7.8+j*2.8,.16,2.03,.13)
    for z in (-7.8,7.5):
        rod(white,(s*4.22,2.34,z),(s*4.22,4.43,z+1.35),.16,6)
    box(enamel,s*4.255,3.99,.15,.1,.64,16.05)
    sign('DENİZCİK  MARKETÇİK  GEMİCİK',s*4.316,3.98,.15,10,.62,s*90,coral)
    for z in (-6.35,6.65):
        rod(coral,(s*4.3,3.99,z),(s*4.35,3.99,z),.28,12)
        rod(white,(s*4.35,3.99,z),(s*4.37,3.99,z),.17,12)
    part = 'glass'
    face(pane,(s*4.2,2.4,9),(s*4.2,2.4,-7.8),(s*4.2,4.4,-7.8),(s*4.2,4.4,9))
    part = 'hull'
    # Solid return all the way from the side glazing to the bow deck.
    # The raised foredeck meets the lower sill at z=-9.
    corner=[(4.2,-7.8),(3.32,-9.7),(2.48,-9.98),(0,-9.98)]
    for (x,z),(xx,zz) in zip(corner,corner[1:]):
        face(white,(s*x,1.52,z),(s*xx,1.52,zz),(s*xx,4.4,zz),(s*x,4.4,z))
        for y,r,c in [(2.59,.05,steel),(4.24,.064,enamel)]:
            rod(c,(s*x,y,z),(s*xx,y,zz),r,8)
    # Marine louvres on the two sloping cheeks.
    for i in range(6):
        y=3.15+i*.091
        rod(enamel,(s*4.002,y,-8.28),(s*3.57,y,-9.21),.037,6)
    rod(white,(s*4.19,1.54,-7.8),(s*4.19,4.39,-7.8),.12,8)
    rod(white,(s*3.32,2.43,-9.7),(s*3.32,4.4,-9.7),.085,8)
box(mint,0,4.1,9,3,.48,.24)
sign('MARKET',0,4.09,9.14,2.53,.44,0,mint)
sign('ÇIKIŞ',0,4.09,8.87,1.56,.44,180,mint)
# Continuous inner bulkhead closes the two narrow gaps alongside the bakery.
box(white,0,2.96,-7.84,8.31,2.86,.16)
block(0,0,-7.84,8.31,.16)
for side in (-1,1):
    x=side*3.51
    box(enamel,x,1.68,-7.735,1.18,.24,.065)
    box(wood,x,2.27,-7.726,1.18,.94,.08)
    for i in range(8):
        box(teak,side*(2.99+.146*i),2.27,-7.67,.119,.93,.05)
    box(teak,x,2.76,-7.705,1.18,.065,.15)
    rod(steel,(x,3.4,-7.78),(x,3.4,-7.68),.389,24)
    rod(enamel,(x,3.4,-7.68),(x,3.4,-7.655),.338,24)
    for j in range(8):
        xx=x+.363*cos(tau*j/8)
        yy=3.4+.363*sin(tau*j/8)
        rod(navy,(xx,yy,-7.68),(xx,yy,-7.663),.013,6)
    for dx,dy in [(-.23,0),(.23,0),(0,.24)]:
        rod(cream,(x,3.3,-7.63),(x+dx,3.4+dy,-7.63),.022,7)
    rod(cream,(x-.11,3.48,-7.63),(x+.11,3.48,-7.63),.019,6)
    for sign_x in (-1,1):
        rod(cream,(x+sign_x*.23,3.4,-7.63),(x+sign_x*.17,3.39,-7.63),.022,6)
part = 'interior'
box(0x92969b,0,1.44,0,8.34,.18,18.04)
for i in range(10):
    for j in range(22):
        box([0xf2ead5,0xebe3d1][(i+j)%2],(i-4.5)*.82,1.54,(j-10.5)*.818,.81,.02,.81)
for x in (-3,-.93,.93,3):
    for z in (-6,-2,2,6,10):
        if z==10 and abs(x)>2: continue
        box(enamel,x,4.334,z,.23,.09,3.53 if z<10 else 1.88)
        box(0xfff9cc,x,4.28,z,.155,.032,3.42 if z<10 else 1.79)
for z in (-8,-4,0,4,8):
    box(white,0,4.31,z,8.32,.13,.17)
    for x in (-2,2):
        rod(steel,(x,4.24,z),(x,4.21,z),.13,8)
        rod(light,(x,4.21,z),(x,4.19,z),.098,8)


def rack(x,z,length,title,rows,side=0):
    # A double-sided gondola, or a wall cooler with a single open side.
    depth = .9 if not side else .66
    block(0,x,z,depth,length)
    color = mint if side else enamel
    box(color,x,1.72,z,depth-.018,.32,length-.145)
    box(0x415964 if side else oak,x-side*.28,2.57,z,.08,1.67,length)
    for end in (-1,1):
        box(color,x,2.61,z+end*(length/2-.036),depth,1.91,.072)
        if not side:
            for j in range(6):
                box(teak,x+(j-2.5)*.137,2.49,z+end*length/2,.11,1.56,.052)
            sign(title,x,3.411,z+end*(length/2+.023),.875,.27,0 if end>0 else 180,color)
    for i,row in enumerate(rows):
        y = 1.9+i*.378
        box(white,x,y-.034,z,depth+.025,.068,length-.145)
        for s in ([side] if side else [-1,1]):
            edge=x+s*(depth/2+.02)
            box(coral if not side else aqua,edge,y-.052,z,.023,.048,length)
            for j in range(12):
                zz = z+(j-5.5)*(length-.2)/12
                if j%3==1:
                    box(cream,edge+s*.014,y-.048,zz,.014,.069,.17)
                    for k in range(6):
                        box(navy,edge+s*.023,y-.047,zz+.02+k*.009,.005,.037,.004)
                    box(mint,edge+s*.023,y-.046,zz-.037,.005,.025,.05)
                stock.append([row[(j//3)%len(row)],x+s*(depth/2-.14),y,zz,90*s])
    box(color,x,3.445,z,depth+.008,.235,length+.004)
    for s in ([side] if side else [-1,1]):
        sign(title,x+s*(depth/2+.01),3.445,z,1.85,.216,90*s,color)
        box(light,x+s*(depth/2-.06),3.315,z,.078,.02,length-.13)


rack(-1.49,4.24,3.48,'İÇECEK',[['water','soda'],['orange','water'],['cherry','orange'],['soda','cherry']])
rack(1.49,4.24,3.48,'ATIŞTIRMALIK',[['corn','nuts'],['cocoa','corn'],['nuts','chips'],['chips','cocoa']])
rack(-1.49,-1.63,3.48,'KİLER',[['rice','flour'],['olive','rice'],['pasta','olive'],['flour','pasta']])
rack(1.49,-1.63,3.48,'KAHVALTI',[['oats','honey'],['jam','oats'],['honey','tea'],['tea','jam']])
for s in (-1,1):
    rack(s*3.72,-1.63,3.6,'SOĞUK DOLAP',[['milk','ayran'],['yogurt','milk'],['ayran','cheese'],['cheese','yogurt']],-s)
    # Four separate slatted orchard bins under each panoramic window.
    for j,fruit in enumerate(['apple','pear','lemon','orangeFruit'] if s<0 else ['tomato','melon','apple','lemon']):
        z = 2.52+j*1.02
        x = s*3.68
        block(0,x,z,.82,1)
        box(oak,x,2,z,.79,.9,.99)
        for k in range(5):
            box(teak,x,1.69+.18*k,z,.82,.14,1)
        box(wood,x,2.49,z,.82,.08,1)
        box(teak,x-s*.39,2.575,z,.08,.12,1)
        for k in range(2):
            for l in range(4):
                stock.append([fruit,x+s*(k-.5)*.31,2.53,z+(l-1.5)*.23,-s*90])
    sign('MANAV',s*4,3.46,4,2.11,.32,-s*90,0x3c8541)
    box(white,s*4.025,3.46,4,.045,.37,2.19)
# Bread wall, awning and checkout with a belt, scanner and till.
block(0,0,-7.57,5.8,1.17)
box(oak,0,2.77,-7.9,5.8,2.44,.48)
for i in range(3):
    y = 2.06+i*.43
    box(teak,0,y-.045,-7.4,5.8,.09,.82)
    box(light,0,y+.32,-7.14,5.73,.022,.055)
    for j in range(13):
        stock.append([['loaf','roll','loaf'][i],(j-6)*.43,y,-7.27,0])
for i in range(19):
    c=cream if i%2 else coral
    box(c,(i-9)*.32,3.88,-7.43,.32,.13,1.24)
    box(c,(i-9)*.32,3.72,-6.85,.32,.25,.085)
sign('TAZE  FIRIN',0,3.48,-6.99,2.54,.39,0,oak)
box(oak,0,3.48,-7.28,2.64,.42,.55)
block(0,2.47,7.58,2.29,.91)
box(mint,2.47,2.01,7.58,2.18,.92,.83)
box(white,2.47,2.51,7.58,2.29,.11,.91)
box(rubber,2.85,2.575,7.58,1.35,.036,.67)
box(navy,1.77,2.68,7.58,.56,.26,.56)
box(steel,1.77,2.92,7.58,.075,.41,.075)
box(rubber,1.77,3.06,7.58,.48,.32,.07)
sign('KASA  01',1.77,3.06,7.621,.43,.245)
sign('KASA  01',2.47,2.13,7.15,1.28,.34,180,mint)
for i in range(3):
    box([coral,cream,blue][i],1.61+i*.15,2.815,7.77,.1,.025,.1)
for i in range(8):
    box(coral,-2.65,1.68+.07*i,7.51,.75,.22,.51)
    box(cream,-2.65,1.79+.07*i,7.51,.78,.03,.54)
block(0,-2.65,7.51,.78,.54)

# Promenade, companionway, helm and full-height cabin door.
part = 'hull'
for i in range(33):
    box([0xde995c,0xe2a466,0xd38c51][i%3],0,4.804,8.825-i*.32,8.36,.012,.303)
rail((-2.68,4.8,11.33),(2.68,4.8,11.33),5,1,white)
for s in (-1,1):
    rail((s*4.16,4.8,-2),(s*4.16,4.8,9),9,1,white)
    rail((s*2.68,4.8,9),(s*2.68,4.8,11.33),2,1,white)
    # Oversized orange flotation rings and small boarding lifebuoys.
    for x,y,z,r,tube,n in [(s*4.14,6.32,3.25,1.34,.255,32),(s*2.3,2.8,11.26,.32,.075,24)]:
        def section(i):
            a = tau*i/n
            return [(x+tube*sin(b),y+(r+tube*cos(b))*cos(a),z+(r+tube*cos(b))*sin(a))
                    if n==32 else (x+(r+tube*cos(b))*cos(a),y+(r+tube*cos(b))*sin(a),z+tube*sin(b))
                    for b in (tau*j/8 for j in range(8))]
        for i in range(n):
            join(white if i%(n//4) in (2,3) else coral,section(i),section(i+1))
    # Swept roof supports and blue perimeter piping.
    for z in (-1.65,3.25,8.56):
        rod(white,(s*4,4.8,z),(s*3.34,7.54,z),.079,7)
    rod(blue,(s*3.34,7.54,-1.65),(s*3.34,7.54,8.56),.126,8)
    for j in range(17):
        def cord(u):
            return (s*3.34,8.68-1.14*u-.92*sin(u*tau/2),-1.65+10.21*u)
        a,b=cord(j/17),cord((j+1)/17)
        rod(navy,a,b,.014,4)
        face([coral,white,blue,0xffbe23,aqua][j%5],a,b,(a[0],a[1]-.42,a[2]+.25))
rod(blue,(-3.34,7.54,8.56),(3.34,7.54,8.56),.104)
# Port cafe seating, contrasting bolsters, pedestal tables and a striped sunshade.
# Framed fabric canopy. The inner spar spans between two end beams.
for z in (-1.64,3.43,8.52):
    rod(white,(-3.34,7.405,z),(-.32,7.405,z),.055,8)
rod(blue,(-.32,7.49,-1.65),(-.32,7.49,8.56),.078,8)
for i in range(10):
    z=-1.65+(i+.5)*1.021
    box([cream,0x169da7][i%2],-1.83,7.49,z,3.02,.07,1.021)
for center in (1.12,5.83):
    for s in (-1,1):
        z=center+s*1.29
        block(1,-2.33,z,2.5,.79)
        # Recessed plinth, bench, then inset back. No shared exterior planes.
        box(navy,-2.33,4.89,z,2.32,.17,.66)
        box(white,-2.33,5.112,z,2.5,.276,.79)
        box(teak,-2.33,5.261,z,2.46,.022,.765)
        box(mint,-2.33,5.56,z+s*.297,2.43,.576,.154)
        for j in range(3):
            x=-3.14+j*.81
            box(aqua,x,5.35,z-s*.08,.785,.156,.59)
            box(0x129b99,x,5.628,z+s*.18,.785,.394,.08)
        box(cream,-3.06,5.596,z+s*.04,.49,.336,.175)
    rod(steel,(-2.33,4.8,center),(-2.33,5.55,center),.09)
    box(cream,-2.33,5.57,center,1.76,.1,.75)
    block(1,-2.33,center,1.76,.75)
    for s in (-1,1):
        rod(coral,(-2.33+s*.38,5.63,center),(-2.33+s*.38,5.82,center),.09,9)
stairs(2.52,4.93,-1.65,4.8,7.62,1.57,17)
sign('↑  SEYİR TERASI',2.54,5.06,4.628,1.34,.2)
bridge = [(3.64,-1.65),(3.64,-7.65),(2.4,-9.88),(-2.4,-9.88),(-3.64,-7.65),(-3.64,-1.65)]
visor = [(3.89,-1.65),(3.89,-7.45),(3.42,-8.94),(2.28,-10.07),(0,-10.47),
         (-2.28,-10.07),(-3.42,-8.94),(-3.89,-7.45),(-3.89,-1.65)]
slab(white,7.33,.22,visor)
slab(blue,7.505,.13,visor)
slab(0x65b7b1,7.595,.05,visor)
for s in (-1,1):
    box(white,s*2.31,6.05,-1.72,2.66,2.5,.14)
    box(mint,s*.98,6,-1.64,.13,2.4,.16)
    sign('KÖPRÜÜSTÜ',s*1.33,6.34,-1.55,.52,.18)
box(enamel,0,7.04,-1.67,2.03,.35,.2)
sign('KAPTAN KÖŞKÜ',0,7.04,-1.55,2,.29)
for a,b in zip(bridge,bridge[1:]):
    x,z=a
    xx,zz=b
    def sill(p,y):
        return (p[0],y,p[1])
    def lintel(p):
        return (p[0]*.94,7.26,p[1]+(.32 if p[1]<-3 else 0))
    face(white,sill(a,4.73),sill(b,4.73),sill(b,5.67),sill(a,5.67))
    rod(enamel,sill(a,5.67),sill(b,5.67),.065)
    part = 'glass'
    face(pane,sill(a,5.67),sill(b,5.67),lintel(b),lintel(a))
    part = 'hull'
    rod(white,sill(a,5.63),lintel(a),.083)
    rod(white,sill(b,5.63),lintel(b),.083)
    if abs(z-zz)>5:
        rod(white,((x+xx)/2,5.63,(z+zz)/2),((x+xx)*.47,7.28,(z+zz)/2+.16),.08)
    rail(lintel(a)[:1]+(7.62,lintel(a)[2]),lintel(b)[:1]+(7.62,lintel(b)[2]),4,1,white)
rail((-3.42,7.62,-1.65),(1.69,7.62,-1.65),5,1,white)
# Engine telegraphs, timber console, radar displays, helm and chart desk.
part = 'interior'
block(1,0,-8.73,4.62,1.46)
box(navy,0,5.23,-8.73,4.62,.86,1.46)
box(teak,0,5.68,-8.73,4.68,.12,1.5)
for s in (-1,1):
    x=s*1.22
    box(navy,x,5.963,-8.56,.98,.57,.18)
    box(mint,x,5.963,-8.46,.89,.46,.024)
    if s<0:
        # Port radar display with range circles, sweep arm and contacts.
        for r in (.075,.138,.199):
            for j in range(24):
                def ping(k):
                    return (x+r*cos(k*tau/24),5.963+r*sin(k*tau/24),-8.443)
                rod(aqua,ping(j),ping(j+1),.004,4)
        rod(cream,(x,5.963,-8.44),(x+.129,6.108,-8.44),.008,4)
        for dx,dy in [(.136,.04),(-.06,-.132),(-.101,.054)]:
            box(light,x+dx,5.963+dy,-8.434,.021,.018,.009)
        for j in range(7):
            box(aqua,x-.343,5.8+.052*j,-8.44,.12 if j%2==0 else .08,.013,.012)
    else:
        for j,h in enumerate((.16,.22,.18,.28,.31,.27,.24,.18,.09,.12,.17,.28)):
            box(light if h>.26 else aqua,x-.38+j*.068,5.81+h/2,-8.441,.046,h,.01)
        box(white,x,5.79,-8.44,.84,.012,.01)
    for i in range(7):
        rod([light,coral,mint][i%3],(x-.4+i*.13,5.75,-8.2),(x-.4+i*.13,5.8,-8.2),.044)
    rod(steel,(s*1.98,5.7,-8.26),(s*1.98,5.99,-8.16),.035)
    globe(coral,s*1.98,5.99,-8.16,.083,.083,.083,8,4)
rod(steel,(0,5.63,-8.3),(0,5.8,-7.86),.085,9)
for i in range(24):
    def spoke(j,r):
        return (r*cos(j*tau/24),5.8+r*sin(j*tau/24),-7.86)
    rod(wood,spoke(i,.34),spoke(i+1,.34),.039,7)
    if i%4==0: rod(steel,spoke(i,0),spoke(i,.41),.028)
block(1,-2.69,-4.26,1.19,2.86)
box(teak,-2.69,5.26,-4.26,1.19,.92,2.86)
box(cream,-2.69,5.75,-4.26,1.23,.06,2.93)
box(aqua,-2.69,5.79,-4.26,1.04,.02,1.61)
for z in (-4.72,-4.04,-3.85):
    globe(0x85ab4b,-2.74,5.801,z,.27,.025,.16,7)
for z in (-3.47,-4.68,-5.89):
    block(1,2.66,z,1.03,1)
    box(navy,2.66,5.18,z,1.03,.76,1)
    box(aqua,2.66,5.57,z,1.03,.13,1)
    box(mint,3.08,5.94,z,.13,.61,.97)
part = 'hull'
# Aft ensign and two mooring drums on the foredeck.
rod(steel,(-2.55,4.8,11.21),(-2.55,7.12,11.21),.048,8)
globe(light,-2.55,7.12,11.21,.08,.08,.08,7,4)
for j in range(10):
    def flag(k,dy):
        return (-2.55+.14*sin(k*.85),6.98+dy-.018*k+.046*sin(.68*k),11.21+k*.126)
    for a,b,c in [(0,-.29,coral),(-.29,-.44,white),(-.44,-.77,blue)]:
        face(c,flag(j,a),flag(j+1,a),flag(j+1,b),flag(j,b))
for s in (-1,1):
    rod(navy,(s*.83,2.46,-12.68),(s*.83,2.92,-12.68),.34,12)
    for i in range(5):
        rod(teak,(s*.83,2.51+i*.068,-12.68),(s*.83,2.57+i*.068,-12.68),.38,12)
    rod(steel,(s*.83,2.91,-12.68),(s*.83,2.98,-12.68),.41,12)
# Radar mast, twin radomes, navigation lights and forward observation rail.
block(2,0,-5.35,1.03,1.03)
rod(white,(0,7.62,-5.35),(0,8.5,-5.35),.5,12)
rod(white,(0,8.5,-5.35),(0,10.98,-5.35),.16,9)
rod(white,(-2.08,9.65,-5.35),(2.08,9.65,-5.35),.077)
for s in (-1,1):
    rod(white,(0,8.51,-5.35),(s*1.91,9.65,-5.35),.066)
    globe(coral if s<0 else aqua,s*2.08,9.81,-5.35,.13,.19,.13,8,4)
    block(2,s*2.43,-5.35,1.21,1.21)
    rod(white,(s*2.43,7.62,-5.35),(s*2.43,8.4,-5.35),.26,10)
    globe(white,s*2.43,8.68,-5.35,.57,.65,.57,12,7)
    rod(blue,(s*2.43,8.56,-5.35),(s*2.43,8.62,-5.35),.58,12)
    rod(white,(s*3.34,7.62,-1.65),(s*3.34,8.68,-1.65),.03)
# Linked groceries in Blender. The game uses the same prototypes as instanced meshes.
products = {
    'water':('Su','bottle',0x4fbde4), 'soda':('Maden suyu','bottle',0x198657),
    'orange':('Portakal suyu','carton',0xff9126), 'cherry':('Vişne suyu','carton',0xb02157),
    'corn':('Mısır','can',0xf29f17), 'nuts':('Fındık','pack',0x853833),
    'cocoa':('Kakao','pack',0x6a3321), 'chips':('Cips','pack',0xe63732),
    'rice':('Pirinç','pack',0x1a8a95), 'flour':('Un','pack',0xd76025),
    'olive':('Zeytin','jar',0x597536), 'pasta':('Makarna','pack',0xe8ad28),
    'oats':('Yulaf','pack',0xa66339), 'honey':('Bal','jar',0xf4a11e),
    'jam':('Çilek reçeli','jar',0xb72b43), 'tea':('Çay','pack',0xbb3038),
    'milk':('Süt','carton',0x2881c9), 'ayran':('Ayran','bottle',0xe9f8ff),
    'yogurt':('Yoğurt','can',0x358ca4), 'cheese':('Peynir','can',0x3d9135),
    'apple':('Elma','fruit',0xf22f24), 'pear':('Armut','fruit',0x9fc732),
    'lemon':('Limon','fruit',0xffde26), 'orangeFruit':('Portakal','fruit',0xff8410),
    'tomato':('Domates','fruit',0xe6311a), 'melon':('Kavun','fruit',0xc7bb52),
    'loaf':('Ekmek','bread',0xd88731), 'roll':('Sandviç ekmeği','bread',0xf3b959)
}
for key,(title,shape,c) in products.items():
    part = key
    parts[key] = []
    if shape=='fruit':
        h = .126 if key in ('pear','melon') else .095
        globe(c,0,h,0,.106,h,.105,9,6)
        rod(wood,(0,h*1.84,0),(.014,h*2.17,0),.009)
        globe(0x568127,.034,h*2,.01,.044,.014,.024)
    elif shape=='bread':
        h = .096 if key=='loaf' else .074
        globe(c,0,h,0,.196,h,.121,12,6)
        for i in (-1,0,1):
            rod(cream,(i*.083-.025,h*1.8,-.046),(i*.083+.025,h*1.8,.046),.017)
    else:
        if shape in ('can','jar','bottle'):
            h=.218 if shape=='bottle' else .18
            rod(c,(0,.001,0),(0,h,0),.09,12)
            rod(steel,(0,.004,0),(0,.014,0),.091,12)
            if shape=='bottle':
                globe(c,0,h,0,.09,.063,.09,12,4)
                rod(c,(0,h,0),(0,.311,0),.04,9)
                rod(blue,(0,.306,0),(0,.334,0),.05,9)
            else:
                rod(steel if shape=='can' else light,(0,h,0),(0,h+.022,0),.093,12)
        else:
            box(c,0,.133,0,.205,.266,.174)
            box(cream,0,.035,0,.206,.028,.175)
            if shape=='carton':
                solid(white,[(x*.101,.266,z*.086) for x,z in [(-1,1),(1,1),(1,-1),(-1,-1)]],
                            [(x*.101,.323,z*.01) for x,z in [(-1,1),(1,1),(1,-1),(-1,-1)]])
                box(c,0,.33,0,.203,.02,.02)
            else:
                box(light,0,.274,0,.21,.022,.173)
        # White label with its own UV rectangle in the runtime material.
        face(0xfefdfb,(-.078,.056,.092),(.078,.056,.092),(.078,.165,.092),(-.078,.165,.092))
part = 'radar'
box(white,0,0,0,3.08,.23,.42)
box(blue,0,.13,0,3.09,.047,.43)
rod(navy,(0,-.28,0),(0,0,0),.21,9)

scale = 1000
data = dict(scale=scale, pivot=pivot, fixtures=fixtures, signs=signs, products=products, stock=stock)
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
    if name in products:
        for key,x,y,z,angle in stock:
            if key==name:
                item=bpy.data.objects.new(name,mesh)
                item.location=(x,-z,y)
                item.rotation_euler.z=angle*tau/360
                bpy.context.collection.objects.link(item)
        bpy.data.objects.remove(obj)
    else:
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

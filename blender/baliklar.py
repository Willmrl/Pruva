"""Pruva fish library. Run with Blender -b -P blender/baliklar.py."""
import bpy, math, json, os, base64, array
from math import sin,cos,pi,sqrt
root=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
# Stable save order. Game weight range, body depth, thickness, tail fork, palette, markings.
data=[
('İstavrit',.18,.51,13,8,85,'246580 85c7cf f7bc39','line'),
('Çipura',.43,1.47,21,9,59,'465570 c9d3c3 e7a725','brow'),
('Levrek',.76,3.46,15,10,49,'245563 a4cbc0 507e82','split'),
('Mercan',.51,2.72,19,9,52,'ae384b ff9e89 ed4941','pearl'),
('Palamut',1.23,5.67,15,11,99,'163159 62a8c5 245484','slash'),
('Hamsi',.02,.09,8,5,79,'174b73 83c2d6 7f9db1','silver'),
('Sardalya',.05,.19,11,6,81,'136576 92d6c9 509698','dots'),
('Uskumru',.21,.72,12,9,90,'106980 65c6c6 407ea2','wave'),
('Lüfer',.45,3.8,14,9,78,'175570 8fc2ca 367492','fang'),
('Barbun',.12,.61,14,8,54,'bf3c2a ff8d64 ffbc40','beard'),
('Tekir',.09,.42,12,7,66,'af4644 ffb788 e35030','gold'),
('Kefal',.44,2.9,13,10,47,'3c5057 abc4b7 6d9081','grey'),
('Karagöz',.22,1.56,23,9,60,'495169 c9d4dc 49536a','two'),
('Sargoz',.28,2.18,22,8,62,'476175 d5dcce 53637a','bars'),
('İspari',.08,.4,19,8,61,'887245 f3d68c f2ae28','ring'),
('Melanur',.2,.84,16,8,81,'345b76 a9d1e0 527597','saddle'),
('Sinagrit',1.1,6.8,19,11,64,'614364 ec9978 c74e47','blue'),
('Lagos',1.4,7.6,18,13,8,'644231 ad8353 e5a531','marble'),
('Orfoz',1.8,8.9,21,14,0,'533531 986049 d67b3e','spots'),
('Kılıç balığı',3.6,13,11,9,108,'294f83 72aace 3865a2','sword'),
('Zargana',.16,.89,5,4,64,'127169 69d2ae 279780','beak'),
('Kalkan',1.2,6.8,31,5,10,'594337 a98b59 785335','flat'),
('Dülger',.55,3.2,27,8,19,'666342 c2b15f d69f39','sun'),
('Aslan balığı',.26,1.27,20,10,9,'7b2522 f8c496 bc3020','lion'),
('Lambuka',1.3,7.2,17,9,100,'047c86 b7dd38 ffc327','mahi')]
materials={}
out=[]
for index,(name,lo,hi,H,W,F,pal,mark) in enumerate(data):
    H/=100; W/=100; F/=100
    dark,mid,fin=[int(c,16) for c in pal.split()]
    belly,ink,gold=0xfff3d9,0x101f31,0xffcc4c
    verts=[];faces=[];colors=[]
    def v(x,y,z):
        verts.append((x,-z,y))
        return len(verts)-1
    def face(c,*ids):
        faces.append(ids);colors.append(c)
    def sheet(c,*pts):
        ids=[v(*p) for p in pts]
        for j in range(1,len(ids)-1):face(c,ids[0],ids[j],ids[j+1])
    def disk(c,x,y,z,rx,ry):
        a=v(x,y,z)
        edge=[v(x+rx*cos(i*pi/7),y+ry*sin(i*pi/7),z) for i in range(14)]
        for j in range(14):face(c,a,edge[j],edge[(j+1)%14])
    def profile(t):
        power=.36 if mark in ['mahi','flat','spots','marble','sun'] else .64
        r=sin(pi*t**.8)**power*(1-.26*t)+.14*t**5
        return (.44-.89*t,H*r*1.12,W*r*1.12,H*(.1*sin(t*pi)-.08*cos(t*2*pi)))
    def body(t,a):
        x,h,w,y=profile(t)
        return (x,y+h*sin(a),w*cos(a))
    def pigment(i,j):
        q=sin((j+.5)*pi/10)
        c=dark if q>.69 else mid if q>-.43 else belly
        if mark in ['line','gold','silver'] and j in [0,9]:c=fin if mark!='silver' else belly
        if mark=='grey' and j%5==0:c=dark
        if mark=='brow' and i==3 and q>.33:c=gold
        if mark in ['bars','two','ring','saddle'] and (i==16 or mark=='two' and i==5 or mark=='bars' and i in [5,8,11,14]):c=ink if q>-.54 else c
        if mark=='lion' and (i+round(q*1.5))%3!=0:c=dark
        if mark in ['wave','slash'] and q>.05 and (i+round(2*q if mark=='slash' else 1.4*sin(q*6)))%3==0:c=ink
        if mark=='flat':c=mid if cos((j+.5)*pi/10)>0 else belly
        return c
    rings=[[v(*body(i/20,j*pi/10)) for j in range(20)] for i in range(21)]
    for i in range(20):
        for j in range(20):
            k=(j+1)%20
            face(pigment(i,j),rings[i][j],rings[i+1][j],rings[i+1][k],rings[i][k])
    face(fin,*rings[-1])
    # Radial caudal fin with swept tips and alternating rays.
    span=.095+H*.24+.086*F
    if mark=='beak':span=.086
    for j in range(-9,9):
        def tip(n):
            u=n/9
            return (-.64+F*.122*(1-abs(u)**1.45)+.044*(1-F)*u*u,span*u-.08*H,0)
        sheet(dark if j%5==0 else fin,(-.399,-.08*H,0),tip(j),tip(j+1))
    for s in [-1,1]:
        for i in range(4,18):
            if mark=='beak' and i<14:continue
            if mark in ['split','grey','fang','sword'] and i in [8,9]:continue
            if s<0 and i<12 and mark!='flat':continue
            def ray(k):
                x,h,w,y=profile(k/20)
                l=.012+.066*(1-(k-4)%7/7)
                if mark in ['flat','mahi']:l=.046
                if mark in ['lion','sun'] and k<13:l=.195-k*.006
                if mark=='sword' and k<8:l=.21-(k-4)*.053
                return (x,y+s*h*.62,0),(x-.024,y+s*(h+l),0)
            a,b=ray(i);c,d=ray(i+1)
            sheet(dark if i%4==0 else fin,a,b,d,c)
            if mark in ['sun','lion']:sheet(dark,a,(b[0]-.04,b[1]+s*.081,0),(a[0]-.009,a[1],0))
        if mark in ['beak','sword']:
            sheet(dark,(.36,.024,0),(.75,.004,0),(.36,-.009,0))
            if mark=='beak':sheet(mid,(.37,-.019,0),(.72,-.009,0),(.38,-.006,0))
        if mark in ['beard','gold']:
            sheet(belly,(.37,-.059,s*.024),(.29,-.19,s*.045),(.356,-.05,s*.032))
        if mark!='flat':
            sheet(fin,(.16,0,s*W*1.03),(-.066,-.098,s*W*1.61),(.069,-.046,s*W*1.19))
            sheet(fin,(.075,-H*.77,s*.02),(-.039,-H*1.29,s*.064),(-.026,-H*.7,s*.04))
            if mark=='lion':
                for j in range(7):sheet(fin,(.14,0,s*W),(-.135+j*.026,-.21+j*.016,s*.224),(.12,-.045,s*W))
        if mark=='flat' and s<0:continue
        for row in ([-1,1] if mark=='flat' else [1]):
            e=min(.034,H*.216)
            for r,c,o in [(1.26,ink,0),(1,gold,.002),(.72,ink,.004),(.23,0xffffff,.006)]:
                disk(c,.307+(.007 if r<.3 else 0),row*.224*H+(.006 if r<.3 else 0),s*(W*.88+o),r*e,r*e)
        sheet(ink,(.443,-.08*H,s*.006),(.353,-.18*H,s*.81*W),(.359,-.235*H,s*.8*W))
        for j in range(-3,3):
            def g(k):
                a=k*.235
                return (.208-.034*cos(a),H*sin(a),s*(W*1.08*cos(a)+.003))
            p=g(j);q=g(j+1)
            sheet(dark,p,q,(q[0]+.009,q[1],q[2]),(p[0]+.009,p[1],p[2]))
        if mark=='sun':
            disk(gold,-.047,0,s*W*1.1,.085,.085)
            disk(ink,-.047,0,s*W*1.13,.063,.063)
        if mark in ['pearl','blue','dots','marble','spots','flat','mahi']:
            for j in range(7 if mark=='dots' else 26):
                t=.34+(j%7)*.079+.021*sin(j*4)
                x,h,w,y=profile(t)
                a=.34 if mark=='dots' else .72*sin(j*2.34)
                c={'pearl':belly,'blue':0x2283b4,'mahi':0x067eae,'dots':ink,'flat':dark,'spots':0xffbf67,'marble':dark}[mark]
                r=.009 if mark not in ['marble','spots','flat'] else .012+.009*cos(j)
                disk(c,x,y+h*sin(a),s*(w*cos(a)+.004),r,r*.86)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location=((index%5-2)*1.65,0,(2-index//5)*1.03)
    palette=list(dict.fromkeys(colors))
    for c in palette:
        if c not in materials:
            m=bpy.data.materials.new('%06X'%c)
            m.diffuse_color=(*[((c>>k&255)/255)**2.2 for k in [16,8,0]],1)
            materials[c]=m
        mesh.materials.append(materials[c])
    for f,c in zip(mesh.polygons,colors):f.material_index=palette.index(c)
    mesh.calc_loop_triangles()
    def pack(fmt,seq):return base64.b64encode(array.array(fmt,seq)).decode()
    out.append(dict(name=name,min=lo,max=hi,palette=palette,
        xyz=pack('h',(round(d*10000) for p in mesh.vertices for d in [p.co.x,p.co.z,-p.co.y])),
        tri=pack('H',(i for f in mesh.loop_triangles for i in f.vertices)),
        color=pack('B',(f.material_index for f in mesh.loop_triangles))))
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.shading.color_type='MATERIAL'
            space.overlay.show_overlays=False
            space.region_3d.view_rotation=(.707107,.707107,0,0)
            space.region_3d.view_distance=8
            space.region_3d.view_perspective='ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root,'Pruva-Baliklar.blend'),compress=True)
with open(os.path.join(root,'../models/fish.json'),'w') as file:json.dump(out,file,separators=(',',':'))



"""Blender source for the four satellite islands. Run node blender/islets.mjs first."""
import os,random
root=os.path.dirname(os.path.abspath(__file__))
def source(name):return open(os.path.join(root,name),encoding='utf8').read()
exec(source('koy.py').split('lots=[')[0])
rng=random.Random(470)
pi=math.pi
sn,cs=math.sin,math.cos
isles=json.loads(source('islets.json'))
hits=[]
def start(name,x,z,h):
    global b,X,C,B,S,ox,oz,oy
    ox,oz,oy=x,z,h
    b=Builder(name)
    X,C,B,S=b.box,b.cyl,b.beam,b.sphere
def end():bake(b,ox,oy,oz)
def post(x,y,r,h):
    hits.append(['round',ox+x,oz-y,r,oy-.4,oy+h])
sand,cream,ochre,shade,marble,bronze=[mat(i) for i in (0xd6b88d,0xffebc8,0xbd8f66,0x887359,0xefe0bb,0x347a76)]
def column(x,y,n,full=True):
    X(ochre,x,y,.08,1.35,1.35,.29)
    for z,r,h,c in [(.26,.66,.13,cream),(.4,.55,.16,sand),(.51,.59,.09,marble)]:
        C(c,x,y,z,r,r,h,16)
    for j in range(n):
        r=.455-j*.013
        C([marble,sand,cream,marble][j%4],x,y,.89+j*.69,r,r-.012,.684,16)
        for k in range(12):
            a=pi*k/6
            C(marble,x+(r-.02)*sn(a),y+(r-.02)*cs(a),.884+j*.69,.056,.048,.66,5)
    z=.54+n*.69
    if full:
        C(cream,x,y,z+.1,.42,.6,.2,16)
        X(sand,x,y,z+.28,1.23,1.23,.18)
        X(cream,x,y,z+.43,1.37,1.37,.13)
        for s in [-1,1]:
            C(marble,x+s*.45,y,z+.2,.153,.153,1.24,12,rot_x=pi/2)
            C(ochre,x+s*.45,y,z+.2,.083,.083,1.27,12,rot_x=pi/2)
    hits.append(['box',ox+x,oz-y,1.38,1.38,oy-.4,oy+.58])
    post(x,y,.54,z+(.5 if full else 0))
def sprigs(x,y,z):
    for j in range(21):
        S(rng.choice([green,mat(0x366447),mat(0x859a45)]),x+rng.uniform(-.44,.44),y+.13*sn(j),z-rng.random()**2*1.51,.156,.136,.209,5,3)
def pavement(r):
    for i in range(-r,r+1):
        for j in range(-r,r+1):
            if i*i+j*j>r*r or rng.random()<.16:continue
            X(rng.choice([sand,marble,ochre]),i*.83,j*.83,-.06,.815,.816,.185,rot_z=.018*sn(i+j))
start('Ruzgar Mabedi',-108,-46,6.3)
pavement(6)
for j in range(9):
    a=j*pi/6
    column(3.83*cs(a),3.83*sn(a),[1,3,5,5,5,5,2,4,1][j],2<=j<=5)
    if 2<=j<5:
        u=a+pi/12
        X(sand,3.7*cs(u),3.7*sn(u),4.77,1.04,2.04,.57,rot_z=u)
        X(cream,3.7*cs(u),3.7*sn(u),5.11,1.21,2.07,.14,rot_z=u)
for r,h,c in [(1.35,.13,ochre),(1.16,.24,marble),(.98,.36,bronze)]:
    C(c,0,0,h,r,r,.145,24)
post(0,0,1.38,.52)
for j in range(8):
    a=j*pi/4
    X(ivory,.51*sn(a),.51*cs(a),.44,.11,.74,.021,rot_z=-a)
sprigs(-1.86,2.75,5.19)
end()
start('Mermerli Gecit',-99,-112,9.9)
pavement(6)
for s in [-1,1]:
    for j in range(-2,3):
        if j==-1 and s==-1:continue # radar
        column(s*3.2,j*2.48,2 if j==-1 else 6,j!=-1)
    for j in [0,1]:
        X(ochre,s*3.2,1.24+j*2.48,5.47,1.05,2.46,.58)
        X(marble,s*3.2,1.24+j*2.48,5.83,1.26,2.46,.14)
post(-3.57,-2.48,.55,1.13)
for y in [-4.96,4.96]:
    X(sand,0,y,5.5,7.75,1.19,.65)
    X(cream,0,y,5.93,8.11,1.41,.21)
    for i in range(-8,9):
        X(ochre,i*.451,y,5.52,.21,1.224,.46)
        X(marble,i*.45,y,5.18,.29,1.264,.1)
    for s in [-1,1]:
        X(cream,s*2,y,6.78,4.38,1.39,.24,rot_y=s*.36)
        for j in range(9):
            h=1.36-j*.155
            X(sand,s*(.21+j*.418),y,6.03+h/2,.416,1,h)
    C(bronze,0,y,6.64,.51,.51,1.08,20,rot_x=pi/2)
    C(honey,0,y,6.64,.32,.32,1.13,16,rot_x=pi/2)
    sprigs(2.68,y-.68,6.12)
end()
start('Eski Ocak',-165,-153,15.6)
for j in range(16):
    a=j*pi/8
    X([shade,ochre,sand][j%3],1.23*cs(a),1.23*sn(a),.18,.44,.455,.46,rot_z=a)
    if j%2==0:
        B(wood,(cs(a),sn(a),.11),(0,0,.59),.13)
        C([red,honey,gold][j%3],.34*cs(a),.34*sn(a),.74,.32,.015,rng.uniform(.81,1.41),6)
post(0,0,1.34,1.21)
for s in [-1,1]:
    for j in range(-2,3):
        X(sand,3.15*s,j*.76,.31,.77,.75,.63)
        X(marble,3.15*s,j*.76,.69,.86,.75,.14)
    hits.append(['box',ox+3.15*s,oz,.86,3.8,oy,oy+.76])
    column(4.8*s,4.42,3 if s>0 else 1,False)
end()
start('Kamp Sundurmasi',-190,-190,21)
for s in [-1,1]:
    for k in [-1,1]:
        X(wood,2.5*s,2.5*k,1.76,.23,.23,3.52)
        X(sand,2.5*s,2.5*k,.25,.49,.49,.55)
        post(2.5*s,2.5*k,.17,3.6)
        B(oak,(s*2.5,k*2.5,2.49),(s*1.61,k*2.5,3.38),.09)
    X(wood,0,s*2.5,3.45,6,.21,.23)
    for j in range(23):
        X([sea,sea,ivory,ivory][j%4],s*1.56,(j-11)*.27,4.1,3.47,.272,.13,rot_y=s*.42)
    for k in [-1,1]:
        B(wood,(0,k*3.03,4.76),(3.14*s,k*3.03,3.35),.09)
X(oak,0,0,4.82,.18,6.42,.18)
X(wood,0,1.94,.55,3.37,.68,1.1)
X(oak,0,1.94,1.13,3.64,.84,.09)
hits.append(['box',ox,oz-1.94,3.4,.72,oy,oy+1.18])
end()

def tuft(c,x,y,z,a,d,h,angle=0):
    transform=Matrix.Translation((x,y,z))@Euler((0,.14*sn(angle),angle)).to_matrix().to_4x4()@Matrix.Diagonal((a,d,h,1))
    bmesh.ops.create_icosphere(b._bm(c),subdivisions=1,radius=1,matrix=transform)
    hits.append(['leaf',ox+x,oy+z,oz-y,a*.86,h*.86,d*.86])
for idx,data in enumerate(isles):
    tiles={}
    for x,h,z,l,slim in data['items']:
        if h<.97 or (x+190)**2+(z+190)**2<13**2 or (x+99)**2+(z+112)**2<8**2:continue
        if -83<x<-68 and -114<z<-89:continue
        tiles.setdefault((round(x/42),round(z/42)),[]).append((x,h,z,l,slim))
    kept=[]
    for (tx,tz),items in tiles.items():
        start('Koruluk %d %d %d'%(idx,tx,tz),tx*42,tz*42,data['h'])
        for xx,hh,zz,l,slim in items:
            if any((xx-u)**2+(zz-v)**2<17 for u,v in kept):continue
            kept.append((xx,zz))
            x,y,h=xx-ox,oz-zz,hh-oy
            L=min(13,4.6+l*.73)
            a=rng.random()*6.28
            r=L*(.022 if slim else .032)
            C(mat(0x68412a),x,y,h+.24*L,r*1.31,r*.58,L*.72,8)
            hits.append(['round',xx,zz,r,hh-1,hh+.59*L])
            if slim:
                for j,c in enumerate([0x194335,0x22573c,0x356c45,0x49794a]):
                    w=L*(.104-j*.017)
                    tuft(mat(c),x+.08*sn(j),y+.06*cs(j),h+L*(.34+j*.171),w,w,L*.246,a)
            else:
                tone=rng.choice([[0x285736,0x397448,0x609246],[0x154d3e,0x26654b,0x468450],[0x425d34,0x607f3b,0x85994f]])
                for j in range(5):
                    u=a+1.257*j
                    dx,dy=L*.21*cs(u),L*.21*sn(u)
                    top=h+L*rng.uniform(.62,.79)
                    p=(x+dx,y+dy,top)
                    B(wood,(x,y,h+.31*L),p,r*.53)
                    hits.append(['branch',xx,hh+.31*L,zz,xx+dx,oy+top,zz-dy,r*.53])
                    tuft(mat(tone[j%2]),*p,.23*L,.206*L,.151*L,u)
                    tuft(mat(tone[1+j%2]),x+dx*.85,y+dy*.85,top+.084*L,.18*L,.19*L,.127*L,u)
                tuft(mat(tone[2]),x,y,h+.834*L,.30*L,.296*L,.164*L,a)
        if b.parts:end()
    print('island',idx,len(kept))
with open(os.path.join(MODELS_DIR,'islets.json'),'w') as out:json.dump([groups,hits],out,separators=(',',':'))
coast=[item['mesh'] for item in isles]
exec("import numpy as np\nfor name,(verts,cols) in zip(['Ruzgar','Mermer','Ocak','Kamp'],coast):"+source('koy.py').split('],coast):')[1].split('bpy.ops.wm.save_as_mainfile')[0].replace('(-53,89,9)','(-143,122,9)').replace('distance=96','distance=225'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SCRIPT_DIR,'Fener-Adaciklari.blend'),compress=True)


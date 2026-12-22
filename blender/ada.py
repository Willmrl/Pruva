# Local Blender coordinates: north = +Y. Collision primitives exported with each site.
import random
rng=random.Random(321)
pi=math.pi
sn,cs=math.sin,math.cos
with open(os.path.join(SCRIPT_DIR,'relief.json')) as f: grid=json.load(f)
# Continue the quay collision list started in koy.py.
def ground(x,z):
    i,j=int(x//1),int(z//1)
    return sum(grid[j+157+v][i+105+u]*abs(1-u-x+i)*abs(1-v-z+j) for u in range(2) for v in range(2))
def site(name,x,z,y):
    global b,X,C,S,B,ox,oz,oy
    ox,oz,oy=x,z,y
    b=Builder(name)
    X,C,S,B=b.box,b.cyl,b.sphere,b.beam
def finish():bake(b,ox,oy,oz)
def floor(x,y):return ground(ox+x,oz-y)-oy
def hit(x,y,w,d,h,base=-3):
    hits.append(['box',ox+x,oz-y,w,d,oy+base,oy+h])
def deck(w,d):
    hits.append(['deck',ox,oz,w,d,oy])
    for i in range(int(w*4)):
        x=-w/2+.125+.25*i
        X([oak,honey,plank,plank][i%4],x,0,-.09,.244,d,.18)
    for s in [-1,1]:
        X(wood,s*(w/2-.2),0,-.31,.27,d,.29)
        for y in [-d/2+.22,0,d/2-.22]:
            X(wood,s*(w/2-.2),y,-2.25,.29,.29,4.35)
plank,stone,cream,tile,leaf,pink,rose,olive,lilac=[mat(c) for c in [0xca905f,0xc39e78,0xfff6dd,0xb73f24,0x245f43,0xe83271,0xff7693,0x749546,0x935abb]]
def tub(x,y,h):
    hits.append(['round',ox+x,oz-y,.44,oy+h-.2,oy+h+1.05])
    C(tile,x,y,h+.3,.22,.36,.6,10)
    C(oak,x,y,h+.56,.39,.39,.13,10)
    for j in range(8):
        S([leaf,pink,green,rose][j%4],x+.24*sn(j*2.4),y+.24*cs(j*2.4),h+.74+.1*sn(j),.19,.17,.22,6,4)
site('Yel Degirmeni',-66,-122,9.04)
C(stone,0,0,-1.01,3.76,3.68,2.02,32)
C(cream,0,0,4.08,3.02,2.26,8.16,32)
hits.append(['round',ox,oz,3.82,oy-2.2,oy+1.15])
hits.append(['round',ox,oz,3.05,oy,oy+18])
for h,r,c in [(.33,3.07,stone),(.65,3,ivory),(7.93,2.44,sea),(8.18,2.66,wood)]:
    C(c,0,0,h,r,r,.23,32)
for i in range(9):
    r=2.96-i*.31
    C([tile,red,tile][i%3],0,0,8.4+i*.29,r,r-.34,.38,28)
S(gold,0,0,11.04,.21,.21,.31)
for i in range(8):
    a=i*pi/4
    for h,r,w,l in [(4.66,2.61,.73,1.21),(1.32,2.92,1.37,2.58)]:
        if h<2 and i:continue
        for c,dr,dw,dh in [(stone,0,.25,.26),(sea,.1,0,0),(ink if h>2 else blue,.17,-.16,-.15)]:
            X(c,(r+dr)*sn(a),-(r+dr)*cs(a),h,w+dw,.21,l+dh,rot_z=a)
        X(ivory,r*sn(a),-r*cs(a),h-l/2,w+.42,.85,.14,rot_z=a)
        for s in [-1,1]:
            X(oak,(r+.29)*sn(a)+s*.14*cs(a),-(r+.29)*cs(a)+s*.14*sn(a),h,.045,.055,l-.14,rot_z=a)
for s in [-1,1]:tub(1.33*s,-2.89,0)
letters(b,'YEL   /   1894',-3.07,3.03,.32)
finish()
site('Meltem',-66,-118.28,16.16)
C(wood,0,.5,0,.27,.27,2,16,rot_x=pi/2)
C(gold,0,-.52,0,.32,.32,.22,16,rot_x=pi/2)
for i in range(8):
    a=i*pi/4
    def p(r,w=0,d=0):return (r*cs(a)-w*sn(a),d,r*sn(a)+w*cs(a))
    B(wood,p(0),p(5.81),.075)
    B(oak,p(2),p(5.57,1.43),.037)
    B(oak,p(5.57,1.43),p(5.57),.044)
    B(wood,p(5.8),p(5.8*cs(pi/4),5.8*sn(pi/4)),.016)
    for j in range(13):
        X(sea if j==11 else cream,*p(2.14+.27*j,.055*j+.065,-.035),.274,.053,.11*j+.13,rot_y=-a)
finish()
site('Begonvil Terasi',-31,-108,9.14)
deck(8,7)
for s in [-1,1]:
    for x in [-3.35,0,3.35]:
        X(sea,x,s*2.94,1.54,.2,.2,3.08)
        hit(x,s*2.94,.2,.2,3.1)
        for h in [.23,2.84]:X(ivory,x,s*2.94,h,.29,.29,.27)
        B(sea,(x,s*2.94,2.22),(x,s*2.08,3.09),.085)
    X(sea,0,s*2.94,3.1,7.95,.24,.25)
    tub(-3.32,s*2.34,0)
    for i in range(52):
        x=rng.uniform(-3.88,3.88)
        S(rng.choice([pink,rose,leaf,green,pink]),x,s*rng.uniform(2.73,3.4),3.24+.17*sn(x*3)+rng.random()*.4,.38,.35,.34,6,4)
    for j in range(12):
        S([green,leaf,pink][j%3],-3.46+.14*cs(j),s*3.06,1.34+j*.16,.24,.23,.3,6,4)
    X(blue,0,s*1.93,.49,3.2,.57,.14)
    X(sea,0,s*2.19,.88,3.2,.11,.53)
    hit(0,s*2,3.2,.66,1.13)
    for x in [-1.23,1.23]:X(wood,x,s*1.93,.22,.17,.46,.44)
for i in range(17):X(ivory,(i-8)*.48,0,3.3,.18,7.37,.19)
for j in range(9):X(sea,3.85,j*.83-3.32,.51,.13,.13,1.02)
X(oak,3.85,0,1.06,.21,7,.15)
hit(3.85,0,.17,7,1.13)
C(wood,0,0,.44,.24,.16,.88)
C(ivory,0,0,.91,.96,.96,.12,24)
hit(0,0,1.6,1.6,.97)
for j in range(5):
    x,y=.66*sn(j*1.26),.66*cs(j*1.26)
    C(blue,x,y,1,.14,.14,.045)
    C(red,x,y,1.11,.055,.08,.19)
finish()

site('Kuzey Su Kemeri',-54,-129,9.07)
for i in range(4):
    x=i*4.4-6.6
    hit(x,0,1.17,1.34,5.8)
    for j in range(14):
        w=1.4 if j in [6,12,13] else 1.09
        X([stone,ivory,mat(0xd8b38c)][(i+j)%3],x,0,-3.2+j*.48,w,1.32,.473)
    for j in range(5):X(stone,x,0,3.41+j*.47,1.12,1.24,.46)
    if i==3:break
    for j in range(15):
        a=(j+.5)*pi/15
        X(ivory if j%2 else stone,x+2.2+1.91*cs(a),0,3.18+1.91*sn(a),.73,1.44,.392,rot_y=-a)
    for j in range(6):
        X(stone,x+.37+j*.734,0,5.61,.729,1.43,.43)
        X(ivory,x+.37+j*.734,0,5.89,.729,1.59,.16)
    for j in range(22):
        S(rng.choice([leaf,green,olive]),x+rng.uniform(-.75,.75),-.73,5.97-rng.random()**2*2.5,.21,.16,.31,6,4)
finish()
site('Mandalina Bahcesi',-75,-99,8)
for x in [-2,2]:
    for y in [-5,0,5,10]:
        h=floor(x,y)
        C(wood,x,y,h+.96,.23,.12,2.65,8)
        hits.append(['round',ox+x,oz-y,.22,oy+h-.55,oy+h+2.45])
        for j in range(6):
            a=j*1.047
            u,v=x+.83*sn(a),y+.83*cs(a)
            B(wood,(x,y,h+1.2),(u,v,h+2.66),.087)
            S([olive,green,leaf][j%3],u,v,h+2.86,.97,.97,.94,7,5)
            for k in [-.25,.25]:
                S(mat(0xff9022),x+1.69*sn(a+k),y+1.69*cs(a+k),h+2.65+rng.random()*.56,.14,.14,.14,6,4)
        S(green,x,y,h+3.64,1.22,1.24,.86)
        hits.append(['leaf',ox+x,oy+h+3.12,oz-y,1.69,1.17,1.69])
finish()
# Curved flagstone footpaths
site('Ada Patikalari',-54,-106,8)
for points in [[(-58,-111),(-58,-116),(-63,-118),(-66,-118)], [(-58,-116),(-59,-122),(-54,-126),(-54,-135)], [(-46,-108),(-40,-109),(-35,-108)], [(-41,-109),(-37,-116),(-43,-124),(-51,-126)], [(-63,-99),(-72,-101),(-75,-100),(-75,-110),(-70,-116),(-66,-118)], [(-46,-96),(-40,-92),(-34,-95),(-32,-104)]]:
    for (x,z),(u,v) in zip(points,points[1:]):
        a=math.atan2(z-v,u-x)
        n=math.ceil(math.hypot(u-x,v-z)/.76)
        for j in range(n):
            for k in [-1,1]:
                t=(j+.5)/n
                xx=x+(u-x)*t-.38*k*sn(a)
                yy=z+(v-z)*t-.38*k*cs(a)
                pitch=math.atan(ground(xx-.5*cs(a),yy+.5*sn(a))-ground(xx+.5*cs(a),yy-.5*sn(a)))
                X(rng.choice([ivory,stone,mat(0xe9c89d)]),xx-ox,oz-yy,ground(xx,yy)-oy-.055,.69,.71,.18,rot_y=pitch,rot_z=a+rng.uniform(-.06,.06))
finish()
site('Lavanta ve sahil',-52,-103,6)
for x,z in [(-37,-87),(-62,-84),(-44,-119),(-70,-114),(-30,-117),(-39,-98),(-59,-124),(-70,-89)]:
    for j in range(39):
        u=x-ox+rng.uniform(-2.6,2.6)
        v=oz-z+rng.uniform(-1.27,1.27)
        h=floor(u,v)
        S(olive,u,v,h+.11,.26,.25,.31,5,3)
        for k in [-1,1]:S(rng.choice([lilac,mat(0xc39ceb)]),u+.11*k,v,h+.38+rng.random()*.19,.067,.067,.22,5,3)
finish()
site('Kumsal',-25,-101,1)
for x,z in [(-16,-96),(-15,-102),(-13,-111),(-16,-124),(-32,-132)]:
    u,v=x-ox,oz-z
    h=floor(u,v)
    C(wood,u,v,h+1.08,.056,.05,2.84)
    hits.append(['round',x,z,.06,oy+h-.24,oy+h+2.52])
    for j in range(16):
        a=j*pi/8
        for k in range(4):
            r=.2+.38*k
            X(ivory if j%2 else [red,sea,blue][abs(z)%3],u+r*sn(a),v+r*cs(a),h+2.61-.34*r,.42*r,.43,.08,rot_x=-.33,rot_z=-a)
    S(gold,u,v,h+2.66,.095,.095,.13)
    for side in [-1,1]:
        yy=v+side*.92
        hh=floor(u,yy)
        for j in range(7):
            color=ivory if j%2 else sea
            X(color,u+.42,yy+.1*(j-3),hh+.29,1.39,.101,.06)
            X(color,u-.59,yy+.1*(j-3),hh+.53,.82,.101,.06,rot_y=.66)
        for k in [-1,1]:
            B(oak,(u-.95,yy+k*.37,hh+.8),(u+.12,yy+k*.37,hh-.25),.047)
            B(oak,(u-.49,yy+k*.37,hh-.17),(u+.29,yy+k*.37,hh+.29),.047)
            B(oak,(u-.29,yy+k*.37,hh+.27),(u+1.11,yy+k*.37,hh+.27),.045)
            B(oak,(u+.91,yy+k*.37,hh+.27),(u+.91,yy+k*.37,hh-.39),.048)
        hits.append(['deck',ox+u+.42,oz-yy,1.39,.7,oy+hh+.32])
        hits.append(['box',ox+u-.65,oz-yy,.72,.74,oy+hh-.1,oy+hh+.88])
finish()
with open(os.path.join(MODELS_DIR,'fener-hits.json'),'w') as f:json.dump(hits,f)



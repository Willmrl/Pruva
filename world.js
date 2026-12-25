import {villagers} from './villagers.js'
import {weather as wx,setShelf,height as waterLevel} from './swell.js'
import {radar,unlocked} from './market.js'
import {waterfront} from './waterfront.js'
import {village,pine} from './bay.js'
import {terrainFace,solid,solidRock,surfaceAt,solidCyl,solidCone,solidEllipsoid} from './terrain.js'
import {cottage,landmark,port,lookout,square,windmill,mills} from './town.js'
import * as T from 'three'
import {kit,V,random,pick,surface,tau} from './mesh.js'
export const land = []
export const splashSites=[]
export const obstacles=[]
// Expand only the passages between groups. Keep the port and its spawn fixed.
const spacing=10
const homeIslands=[
  [-55,-107,44,9,'Fener Koyu'], [106,-116,20,17,'Taşkemer'],
  [-220,56,67,34,'Çamlı Ada'],[195,108,58,17,'Mercan Adası'],
  [5,272,51,29,'Yelken Adası'],[-316,-294,101,64,'Kuzeyburnu'],
  [71,-370,66,38,'İkizler'],[374,-232,92,51,'Sarp Ada'],
  [-380,320,97,49,'Günbatımı'],[388,347,81,42,'Kırlangıç'],
  [-12,498,59,28,'Güney Feneri']
]
const [homeX,homeZ]=homeIslands[0]
export const seaBounds={x:homeX*(1-spacing),z:homeZ*(1-spacing),radius:600*spacing}
function relocate([x,z,...rest]){
  let anchor,nearest=Infinity
  for(const [ax,az] of homeIslands){
    const distance=Math.hypot(x-ax,z-az)
    if(distance<nearest){anchor=[ax,az];nearest=distance}
  }
  return [x+(anchor[0]-homeX)*(spacing-1), z+(anchor[1]-homeZ)*(spacing-1), ...rest]
}
export const marks=homeIslands.map(relocate)
const islets = [
  [-108,-46,21,7],[-99,-112,33,29],[-165,-153,52,52],[-190,-190,70,69],
  [63,-96,12,13],[166,-152,41,44],[205,-177,48,66],[289,-6,44,33],
  [-174,205,29,9],[-266,161,24,14],[82,215,18,6],[261,188,29,15],
  [178,39,15,9],[-89,394,23,26],[-400,-57,34,27],[-380,11,44,19],
  [-450,-242,29,23],[158,-334,42,25],[216,-420,36,41],[-67,-291,27,29],
  [456,135,24,17],[-259,402,31,12],[-472,178,31,21],[462,-75,40,25],
  [308,454,45,25],[-80,-520,41,32],[-197,-460,29,28],[-181,484,38,23]
].map(relocate)
function outline(x,z,r,h,name){
  const phase=random(0,tau)
  const radius=a=>r*(1+.075*Math.sin(3*a+phase)+.062*Math.cos(5*a+phase)+.038*Math.sin(9*a-phase))
  const point=(a,k,y)=>V(x+Math.sin(a)*radius(a)*k,y,z+Math.cos(a)*radius(a)*k)
  const coast=Array.from({length:72},(_,i)=>point(i*tau/72,1,0))
  const island={x,z,r,h,radius,coast,name}
  land.push(island)
  return {island,point}
}
function tree(b,x,y,z,h,bay=false,grove=false){
  const slim=random()<.32
  const tint=pick(slim?[0x275e42,0x1b664e,0x204b3a]:[0x296851,0x397e50,0x527b3e,0x26604e,0x467548])
  const angle=slim?random(0,6):0
  if(grove)return
  if(bay){
    if((z < -114 && x > -73 && x < -41)||(x > -37 && z < -99 && z > -116)||(x < -71 && z < -91 && z > -112))return
    if(Math.hypot(x+55,z+107)>27 && Math.sin(x*7+z*11)>.15)pine(b,x,y,z,9+h*.64,slim)
    return
  }
  if(Math.hypot(x+190,z+190)<12.75||Math.hypot(x+103,z+109.52)<3)return
  solidCyl(x,z,h*.047,y-.4,y+h*.44,'wood')
  b.cyl(0x654431,x,y+h*.22,z,h*.047,h*.44)
  if(slim){
    solidEllipsoid(x,y+h*.55,z,h*.139*.9,h*.6*.9,h*.139*.9,'grass')
    b.rock(tint,x,y+h*.55,z,h*.139,h*.6,h*.139,0,angle)
  }else{
    const c=tint
    solidCone(x,z,h*.32*.97,y+h*.175,y+h*.825,'grass')
    solidCone(x,z,h*.25*.97,y+h*.445,y+h*1.035,'grass')
    solidCone(x,z,h*.145*.97,y+h*.77,y+h*1.13,'grass')
    b.cone(c,x,y+h*.5,z,h*.32,h*.65)
    b.cone(c,x,y+h*.74,z,h*.25,h*.59)
    b.cone(0x509153,x,y+h*.95,z,h*.145,h*.36)
  }
}
function tower(b,x,y,z){
  lookout(b,x,y,z)
  const white=0xfff6d5, red=0xd23722, iron=0x17374a
  b.cyl(white,x,y+1,z,4.55,2)
  for(let i=0;i<5;i++) b.add(new T.CylinderGeometry(3.55-(i+1)*.273,3.55-i*.273,4.01,16),i%2?red:white,x,y+4+4*i,z)
  b.cyl(iron,x,y+22.3,z,3.74,.62)
  b.cyl(white,x,y+22.75,z,3.33,.36)
  b.cyl(0xffc74c,x,y+24.7,z,2.03,3.5)
  b.cone(red,x,y+27.64,z,2.91,2.75)
  b.cyl(iron,x,y+29.55,z,.09,2.33)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    b.cyl(iron,x+2*Math.sin(a),y+24.62,z+2*Math.cos(a),.114,3.61)
    b.cyl(iron,x+3.34*Math.sin(a),y+23.44,z+3.34*Math.cos(a),.045,1.07)
  }
  b.add(new T.TorusGeometry(3.36,.049,5,24),iron,x,y+23.96,z,1,1,1,Math.PI/2)
  for(let i=0;i<4;i++) b.box(iron,x,y+4+i*4,z+3.42-i*.28,.72,1.45,.25)
}
function lock(mesh){
  mesh.updateMatrix()
  mesh.matrixAutoUpdate=false
}
function buildIsland(scene,[x,z,r,peak,name],index){
  // A smooth sandy fringe and a flatter upper terrace leave continuous routes inland.
  const h=Math.min(peak,r*.3)
  const b=kit()
  const {island,point}=outline(x,z,r,h,name)
  const ground=surface()
  const n=64
  const grass=index%4===3?[0xbabc55,0xa6b453,0xc1c25b]:[0x8fb94f,0x99c552,0x8bb34a]
  const sand=[0xffdfa5,0xf4d298,0xeec68f]
  const gravel=[0xc19f7e,0xe1bf95,0xd1b38d]
  const levels=[[1.045,-1.1],[.985,.21],[.93,.76],[.85,1.2],[.76,h*.31+.9],[.66,h*.65+.45],[.55,h*.89],[.46,h],[.3,h],[.16,h],[0,h]]
  let previous
  for(const [k,elevation] of levels){
    const ring=Array.from({length:n},(_,j)=>{
      const angle=j*tau/n
      const p=point(angle,k,elevation)
      if(index===0 && p.z>-89) p.y=Math.min(p.y,1.45+Math.max(0,-p.z-69)*.375)
      return p
    })
    if(previous)for(let i=0;i<n;i++){
      const j=(i+1)%n
      const path=i%16===0 || i%16===15
      const colors=k<=.16?[grass[0]]:k>=.85||path?sand:k>=.66&&i>19&&i<43?gravel:grass
      terrainFace(ground,previous[i],previous[j],ring[i],pick(colors))
      terrainFace(ground,ring[i],previous[j],ring[j],pick(colors))
    }
    previous=ring
  }
  // Leave a band of darker saturated sand above the water line.
  const beach=ground.geometry(),colors=beach.attributes.color
  for(let i=0;i<colors.count;i++){
    const wet=1-T.MathUtils.smoothstep(beach.attributes.position.getY(i),.04,.97)
    colors.setXYZ(i,colors.getX(i)*(1-.49*wet),colors.getY(i)*(1-.44*wet),colors.getZ(i)*(1-.36*wet))
  }
  b.add(beach,null,0,0,0)
  const lighthouse=[0,4,10].includes(index)
  const town=[0,2,3,6,8,9].includes(index)
  island.town=town
  if(lighthouse){
    const tx=x+(index===0?11.5:r*.17),tz=z+r*.15
    if(index===0)lookout(b,tx,h,tz,true)
    else tower(b,tx,h,tz)
    island.tower={x:tx,z:tz}
  }
  if(index===0)village(b)
  else if(town){
    for(const side of [-1,1])for(let i=-1;i<=1;i++){
      if(side===1 && lighthouse)continue
      const px=x+side*r*.235,pz=z+i*r*.19
      cottage(b,px,h,pz,Math.min(1.36,r/47))
      if(r>65)cottage(b,x+side*r*.355,h-.35,pz,1.03)
    }
  }
  if(index===0)square(b,x,z,h)
  else if(index===4||index===9)windmill(b,scene,x-r*.2,z,h)
  else if(!lighthouse&&r>=28&&(index<11||index>14))landmark(b,x,z,h,index)
  // Keep the cardinal trails and the village square free of trunks and boulders.
  const blockedPath=p=>Math.abs(p.x-x)<2.55||Math.abs(p.z-z)<2.55||
    (index===0&&p.z>-92&&Math.abs(p.x+51)<21)
  for(let i=0;i<r*.66;i++){
    const a=random(0,tau)
    const p=point(a,random(.73,.94),0)
    if(blockedPath(p))continue
    const y=surfaceAt(p.x,p.z)
    const w=random(.36,Math.min(3.5,.065*r))
    const rise=random(.52,1.29)*w
    b.rock(pick(gravel),p.x,y-.1,p.z,w,rise,w,0,a)
    if(rise>.4&&y<.94){
      const sx=p.x+Math.sin(a)*w*.88,sz=p.z+Math.cos(a)*w*.88
      const groundY=surfaceAt(sx,sz)
      if(groundY<.5)splashSites.push({x:sx,z:sz,level:Math.max(groundY,-.17),angle:a,next:0})
    }
    if(rise>.14)solidRock(p.x,y-.1,p.z,w,rise,w,0,a)
  }
  for(let i=0;i<r*1.95;i++){
    const a=random(0,tau), dist=Math.sqrt(random())*.79
    const p=point(a,dist,0)
    if(blockedPath(p)||dist<.2 || (town&&dist<.46))continue
    if(lighthouse&&Math.hypot(p.x-island.tower.x,p.z-island.tower.z)<7)continue
    if(r<20&&random()<.69)continue
    tree(b,p.x,surfaceAt(p.x,p.z)-.26,p.z,random(.77,1.62)*Math.min(6.7,r*.144),index===0,index>=11&&index<=14)
  }
  const detail=kit()
  for(let i=0;i<Math.floor(r*5);i++){
    const a=random(0,tau),p=point(a,random(.29,.82),0)
    if(blockedPath(p))continue
    const y=surfaceAt(p.x,p.z)
    const size=random(.07,.26)
    detail.rock(pick([0x629538,0x739f3a,0x678e48]),p.x,y,p.z,size*1.3,size*1.55,size)
    if(i%3===0)detail.rock(pick([0xffba1f,0xffedce,0xe7829e]),p.x,y+size*1.36,p.z,.076,.089,.081)
  }
  island.mesh=b.mesh()
  island.detail=detail.mesh()
  island.detail.castShadow=false
  lock(island.mesh)
  lock(island.detail)
  scene.add(island.mesh,island.detail)
}
function harbour(scene){
  const b=kit()
  port(b,obstacles)
  for(let i=0;i<17;i++){
    const angle=i/16*Math.PI
    const x=marks[1][0]-22+21*Math.cos(angle)
    const z=marks[1][1]+10-10*Math.cos(angle)
    const rock=[x,5+18*Math.sin(angle),z,5.45,6.4,7.8,.5*Math.sin(i),i*.81,angle*.15]
    b.rock(pick([0xd3b890,0xb5a089,0xcdb396]),...rock)
    solidRock(...rock)
    if(i%2===0) tree(b,x,9+18*Math.sin(angle),z,random(3,6))
  }
  const mesh=b.mesh()
  lock(mesh)
  scene.add(mesh)
}
function coastalEffects(scene){
  const group=new T.Group()
  scene.add(group)
  scene.userData.mirrorCull.push(group)

  // The two open frusta share one mesh geometry and a feathered light profile.
  const cone=new T.CylinderGeometry(15,.56,174,48,1,true).translate(0,87,0)
  const intensity={value:0},clock={value:0},sunset={value:0},glow={value:0}
  const beamMaterial=new T.ShaderMaterial({
    name:'LighthouseBeam',transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,uniforms:{intensity},
    vertexShader:`
      varying float axis;
      varying vec3 eye,surface;
      void main(){
        axis=uv.y;
        vec4 p=modelViewMatrix*vec4(position,1.);
        eye=-p.xyz;
        surface=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform float intensity;
      varying float axis;
      varying vec3 eye,surface;
      void main(){
        float facing=abs(dot(normalize(surface),normalize(eye)));
        float edge=smoothstep(.025,.86,facing);
        float fade=smoothstep(0.,.018,axis)*(1.-smoothstep(.08,1.,axis));
        float density=fade*edge*edge/(1.+axis*2.1);
        gl_FragColor=vec4(1.15,.85,.44,intensity*density);
      }`
  })
  const beams=[0,4,10].map(index=>{
    const {tower,h}=land[index],beamGroup=new T.Group()
    beamGroup.position.set(tower.x,h+24.7,tower.z)
    for(const side of [-1,1]){
      const beam=new T.Mesh(cone,beamMaterial)
      beam.rotation.z=side*Math.PI/2
      beamGroup.add(beam)
    }
    group.add(beamGroup)
    return beamGroup
  })
  const seeds=new Float32Array(600*3)
  for(let i=0;i<seeds.length;i++)seeds[i]=Math.random()
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(seeds,3))
  const motes=new T.Points(geometry,new T.ShaderMaterial({
    name:'CoastalMotes',transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{clock,sunset,glow},
    vertexShader:`
      uniform float clock;
      varying float opacity;
      void main(){
        vec3 box=vec3(40.,14.,40.);
        float phase=position.x*51.+position.z*33.;
        vec3 drift=vec3(clock*.17+.46*sin(phase+clock*.55),.56*sin(phase+clock*.72),.31*cos(phase+clock*.41));
        vec3 p=mod(position*box+drift-cameraPosition+.5*box,box)-.5*box;
        float d=length(p);
        opacity=smoothstep(.7,2.7,d)*(1.-smoothstep(9.,20.,d))*(1.-smoothstep(5.,7.,abs(p.y)));
        opacity*=.6+.4*sin(phase+clock*1.38);
        gl_PointSize=clamp((14.+position.y*18.)/max(1.,d),1.4,7.);
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
      }`,
    fragmentShader:`
      uniform float sunset,glow;
      varying float opacity;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float falloff=max(0.,1.-dot(p,p));
        vec3 tint=mix(vec3(1.,.88,.53),vec3(1.,.59,.24),sunset);
        gl_FragColor=vec4(tint,opacity*glow*falloff*falloff);
      }`
  }))
  motes.frustumCulled=false
  group.add(motes)
  function update(t,dusk,strength,hdrActive){
    intensity.value=(hdrActive?.52:.34)*T.MathUtils.smoothstep(strength,.08,1)
    for(let i=0;i<beams.length;i++){
      const beamGroup=beams[i]
      beamGroup.visible=strength>.08
      if(beamGroup.visible)beamGroup.rotation.y=t*.55+i*2.1
    }
    motes.visible=wx.rain<.35
    clock.value=t
    sunset.value=dusk
    glow.value=(hdrActive?.61:.47)*(1-.88*wx.mist)*(1-wx.rain/.35)
  }
  return {group,update}
}

export function createWorld(scene){
  ;[...marks,...islets].forEach((data,i)=>buildIsland(scene,data,i))
  harbour(scene)
  waterfront(scene)
  const updateVillagers=villagers(scene)
  mills.push(scene.getObjectByName("Meltem"))
  const radarBox=scene.getObjectByName('Radar')
  const radarSolid=solid(radar.x,radar.z,.76,1.18,9.9,11)
  radarSolid.enabled=radarBox.visible=!unlocked()
  solid(-63,-60.44,3.9,1.16,1.54,2.61,false,'wood')
  for(const s of [-1,1])solidCyl(-63+s*1.86,-60.44,.075,1.54,4.28,'wood')
  for(const [x,z] of [[-197,-192],[-190,-198],[-183,-194]])solid(x,z,4.32,4.6,21,23.6)
  for(const s of [-1,1]){
    solid(-190+3*s,-184.02,.7,3.24,21,21.69,false,'wood')
    solid(-190+5*s,-187,.166,.166,21,25.62,true,'wood')
    for(let j=0;j<3;j++){
      const base=21.1+j*.7
      solid(-190+(5.6+j*.22)*s,-186,.94,.92,base,base+.78,false,'wood')
    }
  }
  solidCyl(-190,-184,1,21,21.69,'wood')
  for(let j=0;j<15;j++){
    const a=j*tau/15
    solidEllipsoid(-190+1.26*Math.cos(a),21.19,-184-1.26*Math.sin(a),.32,.26,.32,'stone')
  }
  const campLight=new T.PointLight(0xff8c36,0,10)
  campLight.visible=true
  campLight.position.set(-190,22.54,-184)
  scene.add(campLight)
  const distant=kit()
  for(let i=0;i<86;i++){
    const a=tau*i/86, r=random(854,1010)
    distant.rock(0x517e95,r*Math.cos(a),-40,r*Math.sin(a),random(80,190),random(64,135),115,.15,a)
  }
  const mountains=distant.mesh()
  mountains.material=new T.MeshBasicMaterial({color:0x769db1,fog:false})
  mountains.castShadow=false
  scene.add(mountains)
  const clouds=kit()
  for(let i=0;i<42;i++){
    const a=random(0,tau),h=random(121,240)
    const x=620*Math.cos(a),z=620*Math.sin(a)
    for(let j=-4;j<=4;j++){
      const k=random(10,32)*(1.4-Math.abs(j)/5)
      clouds.rock(0xfff9ed,x+Math.cos(a+1.57)*j*18,h+k*.45,z+Math.sin(a+1.57)*j*18,32,k,24,0,i)
    }
  }
  const cloud=clouds.mesh()
  cloud.material=new T.MeshLambertMaterial({color:0xfff7e6,flatShading:true,emissive:0x746662})
  cloud.castShadow=false
  scene.add(cloud)
  const buoys=[]
  for(const [x,z] of [[-14,-37],[31,-36],[48,-76],[-10,-88],[-129,30],[117,123],[44,161],[-47,-180]].map(relocate)){
    const b=kit(),paint=x>0?0x039d7a:0xf23818
    b.cyl(paint,0,.16,0,1.02,.56)
    b.cyl(0xfff2cf,0,.49,0,.84,.18)
    b.cone(paint,0,1.41,0,.73,1.88)
    b.cyl(0x233e4b,0,2.17,0,.095,1.3)
    b.cyl(paint,0,2.87,0,.29,.42)
    b.rock(0xffda80,0,3.18,0,.17,.19,.17)
    const buoy=b.mesh()
    buoy.position.set(x,0,z)
    scene.add(buoy)
    buoys.push(buoy)
  }
  const yachts=[]
  for(const [x,z,angle] of [[-24,-58,-.51],[36,-91,1.17],[-88,65,.52],[108,163,-1.2],[214,-257,1.57],[-158,-203,1.13]].map(relocate)){
    const b=kit()
    b.rock(0xf7ecda,0,.51,0,1.72,1.08,5.2)
    b.rock(0x235476,0,.15,0,1.85,.7,5.55)
    b.box(0xe3aa61,0,1.25,.61,1.94,.39,4)
    b.cyl(0x664635,0,6.5,0,.083,12.1)
    const canvas=surface()
    for(const side of [-1,1]){
      const tip=V(.1,side<0?10.4:12.23,side*.13)
      const start=V(.1,2,side*.13)
      const end=V(1.3,2,side*4.48)
      const belly=V(1.26,5.27,side*1.63)
      canvas.tri(tip,start,belly,0xfff9ec)
      canvas.tri(tip,belly,end,0xfff1c9)
      canvas.tri(start,end,belly,0xfff8ec)
      canvas.tri(start,end,V(1.3,1.62,side*4.48),0xf96036)
    }
    b.add(canvas.geometry(),null,0,0,0)
    const yacht=b.mesh()
    yacht.position.set(x,0,z)
    yacht.rotation.y=angle
    scene.add(yacht)
    yachts.push(yacht)
    obstacles.push({x,z,w:3+Math.abs(Math.sin(angle))*5,d:3+Math.abs(Math.cos(angle))*5})
  }
  const wing=new T.BoxGeometry(1.18,.075,.34).translate(.59,0,0)
  const wingPaint=new T.MeshStandardMaterial({color:0xfff9ed})
  const flockMesh=new T.InstancedMesh(wing,wingPaint,44)
  flockMesh.frustumCulled=false
  flockMesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(flockMesh)
  flockMesh.updateMatrixWorld()
  const wingPose=new T.Object3D()
  scene.userData.islands=land
  scene.userData.mirrorCull=[...land.map(a=>a.detail),flockMesh]
  const halo=document.createElement('canvas')
  halo.width=halo.height=128
  const ctx=halo.getContext('2d')
  const glow=ctx.createRadialGradient(64,64,0,64,64,64)
  glow.addColorStop(0,'#fffce9')
  glow.addColorStop(.13,'#ffe28bcc')
  glow.addColorStop(.43,'#ffb35b57')
  glow.addColorStop(1,'#ff963100')
  ctx.fillStyle=glow
  ctx.fillRect(0,0,128,128)
  const glowMap=new T.CanvasTexture(halo)
  const lights=[]
  function light(x,y,z,scale){
    const light=new T.Sprite(new T.SpriteMaterial({map:glowMap,depthWrite:false,blending:T.AdditiveBlending,fog:false}))
    light.position.set(x,y,z)
    light.scale.set(scale,scale,1)
    lights.push(light)
    scene.add(light)
  }
  for(const i of [0,4,10]){
    const {tower,h}=land[i]
    light(tower.x,h+24.7,tower.z+2.1,19)
  }
  for(const s of [-1,1])for(let i=0;i<2;i++)light(-50+s*(i?13:3.61),4.83,i?-59.5:-61.5,5)
  let coastFX
  function setEffects(level){
    if(level==='extreme')coastFX??=coastalEffects(scene)
    if(coastFX)coastFX.group.visible=level==='extreme'
  }
  let range=800,detailRange=68,liveRange=600
  function setViewDistance(level){
    range={near:500,medium:800,far:1200,extreme:1800}[level]
    detailRange={near:40,medium:68,far:105,extreme:160}[level]
    liveRange=level==='extreme'?950:600
  }
  function update(t,dusk,camera,hdrActive){
    const {x,z}=camera.position
    const limit=range/(1+wx.mist*range/80)
    const detail=detailRange*(1-.65*wx.mist)
    for(const a of land){
      const d2=(x-a.x)**2+(z-a.z)**2
      a.mesh.visible=d2<(limit+a.r)**2
      a.detail.visible=d2<(detail+a.r)**2
    }
    for(const a of scene.userData.staticMeshes){
      a.mesh.visible=(x-a.x)**2+(z-a.z)**2<(limit+a.r)**2
    }
    updateVillagers(t,camera,detail)
    radarSolid.enabled=radarBox.visible=!unlocked()
    campLight.intensity=campLight.position.distanceToSquared(camera.position)<1800?7+2*Math.sin(t*9)+Math.sin(t*15):0
    scene.userData.updateRoom(camera.position)
    // The decorative horizon must never turn into a navigable mountain range.
    mountains.position.set(camera.position.x,0,camera.position.z)
    cloud.position.copy(mountains.position)
    const strength=Math.max(dusk,wx.gale,wx.mist)
    if(coastFX?.group.visible)coastFX.update(t,dusk,strength,hdrActive)
    lights.forEach((l,i)=>{
      const pulse=i<3?.95+.44*Math.sin(2*t+i):.74
      const visibility=Math.exp(-wx.mist*l.position.distanceTo(camera.position)*.021)
      l.material.opacity=strength*visibility*pulse*(hdrActive?1.08:1)
      l.material.color.setScalar(hdrActive?1.45:1)
    })
    cloud.material.emissive.setRGB(.32+.36*dusk,.27-.12*dusk,.18-.066*dusk)
    mountains.material.color.setRGB(.42-.056*dusk,.68-.49*dusk,.82-.61*dusk)
    mountains.material.color.lerp(scene.fog.color,Math.min(1,wx.rain+wx.mist*2))
    cloud.visible=wx.cover<.52
    for(const mill of mills)mill.rotation.z=t*.48
    cloud.rotation.y=t*.001
    yachts.forEach((m,i)=>{
      if((x-m.position.x)**2+(z-m.position.z)**2>liveRange*liveRange)return
      m.rotation.z=.064*Math.cos(1.33*t+i)
      m.position.y=waterLevel(m.position.x,m.position.z,t)*.84
    })
    buoys.forEach((m,i)=>{
      if((x-m.position.x)**2+(z-m.position.z)**2>liveRange*liveRange)return
      m.position.y=waterLevel(m.position.x,m.position.z,t)
      m.rotation.z=.12*Math.cos(t*2+i*3)
    })
    flockMesh.visible=wx.rain<.5
    if(!flockMesh.visible)return
    for(let i=0;i<22;i++){
      const a=t*.19+i*3.92
      wingPose.position.set(Math.cos(a)*(28+i*2)+6,12+i*.86+Math.sin(a*4),-55+Math.sin(a)*34)
      const flap=.22+.38*Math.sin(t*4+i)*Math.max(0,Math.sin(t*.82+i))
      for(let side=0;side<2;side++){
        wingPose.rotation.set(0,side*Math.PI-a,flap)
        wingPose.updateMatrix()
        flockMesh.setMatrixAt(i*2+side,wingPose.matrix)
      }
    }
    flockMesh.instanceMatrix.needsUpdate=true
  }
  return {update,setViewDistance,setEffects,villagers:updateVillagers}
}
// Rasterise the same 64-sided rings used to build the sand mesh.
// Red: distance from waterline, green: beach elevation, blue: shallow shelf.
export const coastSize=1024
export function shoreline(){
  const n=1024, data=new Uint8Array(n*n*4)
  const texture=new T.DataTexture(data,n,n)
  texture.magFilter=texture.minFilter=T.LinearFilter
  const center=new T.Vector2(Infinity,Infinity)
  function update({x,z}){
    if(Math.max(Math.abs(x-center.x),Math.abs(z-center.y))<280)return
    const sx=Math.round(x)-center.x,sz=Math.round(z)-center.y
    center.set(Math.round(x),Math.round(z))
    // Whole-texel shifts preserve the overlap. Clear and redraw only fresh strips.
    let rowStart=0,rowEnd=0,colStart=0,colEnd=n
    if(Math.abs(sx)<n&&Math.abs(sz)<n){
      const offset=4*(sz*n+sx)
      data.copyWithin(Math.max(0,-offset),Math.max(0,offset))
      rowStart=Math.max(0,-sz)
      rowEnd=Math.min(n,n-sz)
      colStart=sx>0?n-sx:0
      colEnd=sx>0?n:-sx
      data.fill(0,0,4*n*rowStart)
      data.fill(0,4*n*rowEnd)
      if(sx)for(let j=rowStart;j<rowEnd;j++)data.fill(0,4*(j*n+colStart),4*(j*n+colEnd))
    }else data.fill(0)
    for(const island of land){
      const r=island.r*1.21+60
      const cx=island.x-center.x,cz=island.z-center.y
      if(Math.max(Math.abs(cx),Math.abs(cz))>512+r)continue
      const ring=Array.from({length:65},(_,i)=>island.radius(i*tau/64))
      const xmin=Math.max(0,Math.floor(cx-r+512)),xmax=Math.min(n,Math.ceil(cx+r+512))
      const jmin=Math.max(0,Math.floor(cz-r+512)),jmax=Math.min(n,Math.ceil(cz+r+512))
      const r2=r*r
      for(let j=jmin;j<jmax;j++){
        const retained=j>=rowStart&&j<rowEnd
        const start=retained?Math.max(xmin,colStart):xmin
        const end=retained?Math.min(xmax,colEnd):xmax
        const dz=j-511.5-cz
        for(let i=start;i<end;i++){
          const dx=i-511.5-cx,d2=dx*dx+dz*dz
          if(d2>r2)continue
          const d=Math.sqrt(d2)
          const u=(Math.atan2(dx,dz)*64/tau+64)%64,k=Math.floor(u)
          const radius=ring[k]+(ring[k+1]-ring[k])*(u-k)
          const q=d/radius, gap=d-radius*.9946
          if(gap>60)continue
          const h=q>.985?.21-(q-.985)*21.833:q>.93?.21+(.985-q)*10:.76+(.93-q)*5.5
          const off=4*(j*n+i)
          data[off]=Math.max(data[off],Math.min(255,Math.round(204-10*gap)))
          data[off+1]=Math.max(data[off+1],Math.min(255,Math.round(128+100*h)))
          data[off+2]=Math.max(data[off+2],Math.round(255*Math.max(0,1-Math.max(0,gap)/60)**2))
        }
      }
    }
    setShelf(data,center)
    texture.needsUpdate=true
  }
  return {texture,center,update}
}



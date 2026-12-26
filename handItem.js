import * as T from 'three'
import {kit,V} from './mesh.js'
import {species,createFish} from './fish.js'
import {BAKERY_PRODUCTS,buildBakeryItemMesh} from './bakery.js'
import ship from './models/market-ship.json'

const {damp,clamp}=T.MathUtils
const navy=0x112535,ivory=0xfdf5ce,skin=0xd7a882,sleeve=0xffac1b
const productInertia={bottle:1.4,jar:1.26,carton:1.2,bread:1.25,can:.95,fruit:.85}

export function buildProductMesh(code,forWorld=false){
  if(code==='bread')code='loaf'
  const entry=ship.products[code]
  if(!Array.isArray(entry))return new T.Group()
  const [,kind,paint]=entry
  const b=kit()
  if(kind==='bread'){
    b.rock(paint,0,.02,0,.135,.068,.078,.05,.18,0)
    b.box(0xf4d299,-.04,.068,0,.016,.012,.092,0,.3,0)
    b.box(0xf4d299,.01,.071,0,.016,.012,.096,0,.3,0)
    b.box(0xf4d299,.055,.064,0,.016,.012,.082,0,.3,0)
  }else if(kind==='bottle'){
    b.cyl(paint,0,-.01,0,.044,.15)
    b.cyl(0xf8fbff,0,.082,0,.032,.042)
    b.cyl(paint,0,.112,0,.018,.044)
    b.cyl(0x0c344c,0,.14,0,.021,.02)
    b.cyl(0xfff6dc,0,0,0,.046,.056)
  }else if(kind==='carton'){
    b.box(0xf9f7f0,0,.01,0,.076,.165,.076)
    b.box(paint,0,.005,0,.079,.074,.079)
    b.box(0xffd272,0,.056,0,.078,.018,.078)
    b.box(0xf9f7f0,0,.104,0,.074,.032,.042,.45,0,0)
    b.box(0xf9f7f0,0,.118,0,.074,.016,.012)
  }else if(kind==='jar'){
    b.cyl(paint,0,0,0,.052,.118)
    b.cyl(0xfff5db,0,.002,0,.054,.044)
    b.cyl(0xdfe9ef,0,.066,0,.042,.018)
    b.cyl(0xdca950,0,.082,0,.046,.022)
  }else if(kind==='can'){
    b.cyl(0xdce6ec,0,0,0,.05,.11)
    b.cyl(paint,0,0,0,.0515,.082)
    b.cyl(0xffd272,0,.02,0,.052,.018)
    b.cyl(0xc2d0d9,0,.057,0,.051,.008)
    b.cyl(0xc2d0d9,0,-.057,0,.051,.008)
  }else if(kind==='fruit'){
    const melon=code==='melon'
    const pear=code==='pear'
    const lemon=code==='lemon'
    const sx=melon?.095:lemon?.072:.062
    const sy=melon?.088:pear?.08:.06
    const sz=melon?.092:lemon?.052:.062
    b.rock(paint,0,.01,0,sx,sy,sz,.12,.3,0)
    if(pear)b.rock(paint,0,.058,0,.038,.045,.038)
    b.cyl(0x5b3b1e,0,sy+.018,0,.007,.026,0,0,.22)
    b.rock(0x3f9c4b,.024,sy+.022,0,.028,.01,.016,.2,.4,.35)
  }else{
    // Grocery package / box
    b.box(0xfcf7eb,0,.015,0,.105,.15,.046)
    b.box(paint,0,-.01,0,.108,.075,.048)
    b.box(0xffcd68,0,.052,0,.107,.028,.048)
  }
  const m=b.mesh()
  if(forWorld)m.geometry.center()
  else m.rotation.set(.1,-.38,.08)
  return m
}

function bakeryInHand(code){
  const mesh=buildBakeryItemMesh(code,false)
  if(!mesh)return null
  // Rest the base on the palm, including layered desserts built from the bottom up.
  const bounds=new T.Box3().setFromObject(mesh)
  const size=bounds.getSize(new T.Vector3())
  const scale=clamp(.22/Math.max(size.x,size.z),.88,1.18)
  const flat=code==='simit'||code==='pide'
  mesh.scale.multiplyScalar(scale)
  mesh.rotation.set(flat?.43:code==='sutlac'?.14:.24,-.25,.06)
  mesh.position.set(-.015,-.025-bounds.min.y*scale,-.018)
  return mesh
}

function fishScale(type,weight){
  if(!Number.isFinite(weight))return 1
  const energy=clamp((weight-type.min)/Math.max(.01,type.max-type.min),0,1)
  return clamp(.64+.16*Math.sqrt(Math.max(0,weight))+.24*energy,.72,1.35)
}

export function buildFishMesh(index,weight,forWorld=false){
  const type=species[index]
  if(!type)return new T.Group()
  const fish=createFish(type)
  fish.visible=true
  fish.geometry.center()
  const size=fish.geometry.boundingBox.getSize(new T.Vector3())
  const span=Math.max(size.x,size.y,size.z,.1)
  fish.scale.setScalar(.36/span)
  // The tail is at -X in every species. Bend only the rear third, keeping
  // the centre of the body aligned with the physics origin.
  const p=fish.geometry.attributes.position
  const tail=new T.BufferAttribute(new Float32Array(p.count*3),3)
  for(let i=0;i<p.count;i++){
    const u=clamp((-p.getX(i)/span-.15)/.35,0,1)
    tail.setZ(i,span*.12*u*u)
  }
  fish.geometry.morphTargetsRelative=true
  fish.geometry.morphAttributes.position=[tail]
  fish.updateMorphTargets()
  const wrap=new T.Group()
  wrap.scale.setScalar(fishScale(type,weight))
  if(!forWorld){
    fish.rotation.set(.08,Math.PI*.14,.18)
    wrap.position.set(-.035,.045,0)
  }
  wrap.add(fish)
  return wrap
}

// Shared by the rod and the hand, with independent state for each view.
// Turns are radians since the last frame. Velocities are world metres/sec.
export function createViewInertia(){
  const posOff=V(),posVel=V(),rotOff=V(),rotVel=V()
  const posTarget=V(),rotTarget=V(),motion=V(),inverse=new T.Quaternion()
  let mode='spring',lastVy=0
  function setPhysicsMode(value){
    mode=value==='lerp'?'lerp':'spring'
    if(mode==='lerp'){posVel.setScalar(0);rotVel.setScalar(0)}
  }
  function reset(){
    lastVy=0
    for(const v of [posOff,posVel,rotOff,rotVel])v.setScalar(0)
  }
  function update(dt,cam,mass,{dYaw=0,dPitch=0,vx=0,vy=0,vz=0}={}){
    const step=clamp(dt,0,.1)
    if(!step)return
    const yaw=clamp(dYaw/step,-5,5),pitch=clamp(dPitch/step,-4,4)
    const vertical=clamp(vy,-7,7),change=clamp(vertical-lastVy,-8,8)
    lastVy=vertical
    motion.set(vx,0,vz).clampLength(0,8)
    if(vx||vz)motion.applyQuaternion(inverse.copy(cam.quaternion).invert())
    const gain=Math.sqrt(mass)
    posTarget.set(.014*yaw-.003*motion.x,-.012*pitch-.006*vertical,-.004*motion.z+.003*Math.abs(yaw)).multiplyScalar(gain)
    rotTarget.set(-.029*pitch-.011*vertical,-.032*yaw,-.026*yaw+.007*motion.x).multiplyScalar(gain)
    if(mode==='lerp'){
      const alpha=damp(0,1,11/gain,step)
      posOff.lerp(posTarget,alpha)
      rotOff.lerp(rotTarget,alpha)
      return
    }
    posVel.y-=change*.063*gain
    rotVel.x-=change*.12*gain
    // Semi-implicit Euler with short steps keeps the underdamped spring
    // stable even on frames that take 100 ms.
    const n=Math.ceil(step*120),h=step/n,k=310/mass,c=19/gain
    for(let i=0;i<n;i++){
      posVel.multiplyScalar(1-c*h).addScaledVector(posTarget,k*h).addScaledVector(posOff,-k*h)
      rotVel.multiplyScalar(1-c*h).addScaledVector(rotTarget,k*h).addScaledVector(rotOff,-k*h)
      posOff.addScaledVector(posVel,h)
      rotOff.addScaledVector(rotVel,h)
    }
  }
  return {posOff,rotOff,update,reset,setPhysicsMode,getPhysicsMode:()=>mode}
}

export function createHandView(){
  const rig=new T.Scene()
  const lens=new T.PerspectiveCamera(68,1,.015,6)
  const fill=new T.HemisphereLight(0xfff6ed,0xbbd9ed,1.68)
  const key=new T.DirectionalLight(0xffedd1,2.05)
  key.position.set(-2,4,2.2)
  rig.add(fill,key)

  const holder=new T.Group()
  holder.visible=false
  rig.add(holder)

  // Stylized sailor hand + sleeve matching angler.js aesthetic
  const h=kit()
  h.beam(V(.04,-.06,.07),V(.21,-.24,.23),.082,sleeve)
  h.beam(V(.036,-.058,.064),V(.078,-.102,.105),.076,navy)
  h.beam(V(.078,-.102,.105),V(.092,-.116,.122),.083,ivory)
  h.rock(skin,.012,-.038,.012,.062,.054,.074,.1,-.12,0)
  for(let i=0;i<4;i++){
    h.rock(skin,-.035,-.014,-.038+i*.026,.028,.024,.02,.15,0,.12)
  }
  h.rock(skin,.032,.01,-.026,.028,.021,.052,.22,-.42,0)
  holder.add(h.mesh())

  const mount=new T.Group()
  mount.position.set(-.018,.045,-.012)
  holder.add(mount)

  const cache=new Map()
  const swayPhysics=createViewInertia()
  let activeId=null,activeMesh=null,clearAfterUse=false
  let equipBlend=0,useTime=0,charge=0,massFactor=1

  function setItem(item){
    let id=typeof item==='string'?item:item?.id
    const bakery=id?.startsWith('bakery:')||item?.category==='bakery'
    const code=bakery?(item.code||id?.slice(7)):null
    if(bakery)id=Object.hasOwn(BAKERY_PRODUCTS,code)?'bakery:'+code:null
    // The last bite clears the slot immediately. Finish its animation in the view.
    clearAfterUse=!id&&useTime>0
    if(clearAfterUse)return
    const weight=Number.isFinite(item?.weight)?item.weight:undefined
    if(id!==activeId){
      if(activeMesh)activeMesh.visible=false
      activeId=id
      activeMesh=cache.get(id)
      equipBlend=useTime=charge=0
      swayPhysics.reset()
      if(!activeMesh){
        if(id?.startsWith('bakery:'))activeMesh=bakeryInHand(code)
        else if(id?.startsWith('grocery:'))activeMesh=buildProductMesh(id.slice(8))
        else if(id?.startsWith('fish:'))activeMesh=buildFishMesh(Number(id.slice(5)),weight)
        if(!activeMesh||(!activeMesh.isMesh&&!activeMesh.children.length)){
          activeMesh=null
          holder.visible=false
          return
        }
        mount.add(activeMesh)
        cache.set(id,activeMesh)
      }
      activeMesh.visible=true
    }
    if(!activeMesh)return
    if(bakery){
      const kg=weight>0?weight:BAKERY_PRODUCTS[code].weight
      massFactor=clamp(kg*1.45,.85,1.35)
    }else if(id.startsWith('fish:')){
      const type=species[Number(id.slice(5))]
      activeMesh.scale.setScalar(fishScale(type,weight))
      massFactor=clamp(.85+.32*Math.sqrt(Math.max(0,weight??1)),.85,1.9)
    }else{
      const code=id.slice(8),kind=code==='bread'?'bread':ship.products[code]?.[1]
      massFactor=code==='melon'?1.8:productInertia[kind]??1
    }
  }

  function setThrowCharge(value){charge=clamp(value,0,1)}

  function triggerUse(){
    if(activeMesh)useTime=.52
  }

  function update(dt,t,cam,stride,visible,inertia){
    const step=clamp(dt,0,.1)
    if(useTime>0)useTime=Math.max(0,useTime-step)
    if(clearAfterUse&&!useTime)setItem(null)
    holder.visible=!!(visible&&activeMesh)
    if(!holder.visible)return
    lens.aspect=cam.aspect
    lens.fov=cam.fov
    lens.updateProjectionMatrix()
    equipBlend=damp(equipBlend,1,13,step)

    const width=Math.min(1,cam.aspect*.85)
    const rise=(1-equipBlend)*-.26
    const eatU=useTime>0?Math.sin((useTime/.52)*Math.PI):0
    const sway=stride||0
    swayPhysics.update(step,cam,massFactor,inertia)
    const {posOff,rotOff}=swayPhysics
    const tension=Math.max(0,charge-.8)*5*Math.sin(t*68)
    holder.position.set(
      .275*width-eatU*.16+.015*sway-.045*charge+.002*tension,
      -.235+rise+eatU*.12+.008*Math.sin(t*2.2)+.016*Math.abs(sway)+.095*charge,
      -.45+eatU*.1+.11*charge
    ).add(posOff)
    holder.rotation.set(
      .12+eatU*.42-(1-equipBlend)*.55+.47*charge+rotOff.x,
      -.12-eatU*.38-.22*charge+rotOff.y,
      -.06+eatU*.22+.02*sway-.16*charge+.01*tension+rotOff.z,
      'YXZ'
    )
    if(activeId.startsWith('fish:')){
      const phase=t*8/Math.sqrt(massFactor)
      activeMesh.rotation.z=Math.sin(phase)*.13
      activeMesh.children[0].morphTargetInfluences[0]=Math.sin(phase*2)*.68
    }
  }

  function draw(renderer,dusk){
    if(!holder.visible)return
    fill.intensity=1.76-.58*dusk
    key.color.set(0xfff3dc).lerp(new T.Color(0xff8833),dusk)
    renderer.autoClear=false
    renderer.clearDepth()
    renderer.render(rig,lens)
    renderer.autoClear=true
  }

  const {setPhysicsMode,getPhysicsMode}=swayPhysics
  return {setItem,setPhysicsMode,setThrowCharge,triggerUse,update,draw,getPhysicsMode,get active(){return !!holder.visible}}
}

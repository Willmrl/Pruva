import * as T from 'three'
import {kit,V} from './mesh.js'
import {species,createFish} from './fish.js'
import ship from './models/market-ship.json'

const {damp,clamp}=T.MathUtils
const navy=0x112535,ivory=0xfdf5ce,skin=0xd7a882,sleeve=0xffac1b

function buildProductMesh(code){
  const entry=ship.products[code]
  if(!entry)return new T.Group()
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
  m.rotation.set(.1,-.38,.08)
  return m
}

function buildFishMesh(index){
  const type=species[index]
  if(!type)return new T.Group()
  const fish=createFish(type)
  fish.visible=true
  fish.geometry.computeBoundingBox()
  const size=fish.geometry.boundingBox.getSize(new T.Vector3())
  const span=Math.max(size.x,size.y,size.z,.1)
  const scale=.36/span
  fish.scale.setScalar(scale)
  const wrap=new T.Group()
  fish.rotation.set(.08,Math.PI*.14,.18)
  fish.position.set(-.035,.045,0)
  wrap.add(fish)
  return wrap
}

export function createHandView(){
  const rig=new T.Scene()
  const lens=new T.PerspectiveCamera(68,1,.015,6)
  const fill=new T.HemisphereLight(0xfff6ed,0xbbd9ed,1.68)
  const key=new T.DirectionalLight(0xffedd1,2.05)
  key.position.set(-2,4,2.2)
  rig.add(fill,key)

  const holder=new T.Group()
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
  let activeId=null,activeMesh=null
  let equipBlend=0,useTime=0

  function setItem(id){
    if(id===activeId)return
    if(activeMesh)activeMesh.visible=false
    activeId=id||null
    activeMesh=null
    if(!activeId||activeId==='rod')return
    if(!cache.has(activeId)){
      let mesh=null
      if(activeId.startsWith('grocery:'))mesh=buildProductMesh(activeId.slice(8))
      else if(activeId.startsWith('fish:'))mesh=buildFishMesh(Number(activeId.slice(5)))
      if(mesh){
        mount.add(mesh)
        cache.set(activeId,mesh)
      }
    }
    activeMesh=cache.get(activeId)||null
    if(activeMesh){
      activeMesh.visible=true
      equipBlend=0
      useTime=0
    }
  }

  function triggerUse(){
    if(activeMesh)useTime=.52
  }

  function update(dt,t,cam,stride,visible){
    holder.visible=!!(visible&&activeMesh)
    if(!holder.visible)return
    const step=clamp(dt,0,.1)
    lens.aspect=cam.aspect
    lens.fov=cam.fov
    lens.updateProjectionMatrix()
    equipBlend=damp(equipBlend,1,13,step)
    if(useTime>0)useTime=Math.max(0,useTime-step)

    const width=Math.min(1,cam.aspect*.85)
    const rise=(1-equipBlend)*-.26
    const eatU=useTime>0?Math.sin((useTime/.52)*Math.PI):0
    const sway=stride||0
    holder.position.set(
      .275*width-eatU*.16+.015*sway,
      -.235+rise+eatU*.12+.008*Math.sin(t*2.2)+.016*Math.abs(sway),
      -.45+eatU*.1
    )
    holder.rotation.set(
      .12+eatU*.42-(1-equipBlend)*.55,
      -.12-eatU*.38,
      -.06+eatU*.22+.02*sway,
      'YXZ'
    )
    if(activeId&&activeId.startsWith('fish:')){
      activeMesh.rotation.z=Math.sin(t*7.5)*.14
    }else if(activeMesh){
      activeMesh.rotation.z=0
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

  return {setItem,triggerUse,update,draw,get active(){return !!holder.visible}}
}

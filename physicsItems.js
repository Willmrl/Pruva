import * as T from 'three'
import {buildProductMesh,buildFishMesh} from './handItem.js'
import {BAKERY_PRODUCTS,buildBakeryItemMesh} from './bakery.js'
import {height} from './ocean.js'
import {species} from './fish.js'
import ship from './models/market-ship.json'

const {clamp,damp,randFloat}=T.MathUtils
const masses={bottle:.65,jar:.52,can:.35,fruit:.2,bread:.42,carton:.75,pack:.3}
const presets={
  calm:{fishBounce:.38,fruitBounce:.48,bounce:.30,fishFriction:.34,friction:.62,
    linear:.24,angular:.36,throwBoost:1,flopMin:.75,flopMax:1.5},
  chaotic:{fishBounce:.72,fruitBounce:.60,bounce:.60,fishFriction:.20,friction:.20,
    linear:.10,angular:.12,throwBoost:1.25,flopMin:.45,flopMax:.95}
}
const zero={x:0,y:0,z:0}
const alongX=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-Math.PI/2)

// Measure the unposed visual once at spawn. Fish run along local X, while
// product cylinders stand on Y. The group origin is the centre of both.
function describeItem(id,weight){
  if(typeof id!=='string')return null
  const fish=id.startsWith('fish:'),bakery=id.startsWith('bakery:')
  const speciesIndex=fish?Number(id.slice(5)):null
  const code=bakery?id.slice(7):id.startsWith('grocery:')?id.slice(8):null
  const category=fish?'fish':bakery?'bakery':'grocery'
  const validWeight=Number.isFinite(weight)&&weight>0
  let name,kind,mass,mesh
  if(bakery){
    const bakeryMeta=Object.hasOwn(BAKERY_PRODUCTS,code)?BAKERY_PRODUCTS[code]:null
    if(!bakeryMeta)return null
    name=bakeryMeta.name
    kind='bakery'
    if(!validWeight)weight=bakeryMeta.weight
    mass=clamp(weight*1.1,.16,2.5)
    mesh=buildBakeryItemMesh(code,true)
  }else if(fish){
    const type=species[speciesIndex]
    if(!type||id.length===5)return null
    name=type.name
    kind='fish'
    if(!validWeight)weight=(type.min+type.max)/2
    mass=clamp(weight*.7,.35,6)
    mesh=buildFishMesh(speciesIndex,weight,true)
  }else{
    const product=ship.products[code==='bread'?'loaf':code]
    if(!Array.isArray(product))return null
    ;[name,kind]=product
    if(!validWeight)weight=code==='melon'?1.65:masses[kind]??.3
    mass=clamp(weight,.1,6)
    mesh=buildProductMesh(code,true)
  }
  const halfExtents=new T.Box3().setFromObject(mesh).getSize(new T.Vector3()).multiplyScalar(.5)
  const {x,y,z}=halfExtents
  let shape='cuboid',radius=Math.max(x,z),halfHeight=y
  if(fish){
    shape='capsule'
    radius=Math.max(.02,(y+z)/2)
    halfHeight=Math.max(.01,x-radius)
  }else if(bakery&&(code==='simit'||code==='sutlac')){
    shape='cylinder'
    halfHeight=Math.max(.02,y)
  }else if(kind==='fruit'||(bakery&&code==='pogaca')){
    shape='ball'
    radius=(x+y+z)/3
  }else if(bakery){
    halfExtents.clampScalar(.025,Infinity)
  }else if(['bottle','jar','can'].includes(kind))shape='cylinder'
  return {id,name,category,code,speciesIndex,kind,weight,mass,shape,halfExtents,radius,halfHeight,mesh}
}

function metadata({uid,id,name,weight,category,speciesIndex,code}){
  return {uid,id,name,weight,category,speciesIndex,code}
}

export function createPhysicsItems(scene,physics,stepSound){
  const {world,RAPIER}=physics,C=RAPIER.ColliderDesc
  const items=new Map(),ray=new T.Raycaster(),center=new T.Vector2()
  const localUp=new T.Vector3(),inverse=new T.Quaternion(),rotation=new T.Quaternion()
  const pos=new T.Vector3(),vel=new T.Vector3(),spin=new T.Vector3(),impulse=new T.Vector3()
  const hits=[]
  let mode='calm',nextUid=1,highlighted=null,eye=null,time=0
  ray.far=2.85

  function colliderFor({shape,radius,halfHeight,halfExtents}){
    if(shape==='capsule')return C.capsule(halfHeight,radius).setRotation(alongX)
    if(shape==='ball')return C.ball(radius)
    if(shape==='cylinder')return C.cylinder(halfHeight,radius)
    return C.cuboid(halfExtents.x,halfExtents.y,halfExtents.z)
  }
  function flopDelay(){
    const {flopMin,flopMax}=presets[mode]
    return randFloat(flopMin,flopMax)
  }
  function tune({body,collider,kind}){
    const p=presets[mode],fish=kind==='fish'
    collider.setRestitution(fish?p.fishBounce:kind==='fruit'?p.fruitBounce:p.bounce)
    collider.setFriction(fish?p.fishFriction:p.friction)
    body.setLinearDamping(p.linear)
    body.setAngularDamping(p.angular)
  }
  function setMode(value){
    const next=value==='chaotic'?'chaotic':'calm'
    if(next===mode)return
    mode=next
    for(const item of items.values()){
      tune(item)
      if(item.kind==='fish')item.nextFlop=flopDelay()
    }
  }
  function takeByUid(uid){
    const item=items.get(uid)
    if(!item)return null
    if(highlighted===uid)highlighted=null
    items.delete(uid)
    world.removeRigidBody(item.body)
    item.group.removeFromParent()
    // kit() and createFish() share materials, but each mesh owns its geometry.
    item.mesh.traverse(node=>node.geometry?.dispose())
    return metadata(item)
  }
  function evictFarthest(origin){
    let victim=null,max=-1
    // Map iteration breaks equal-distance ties in favour of the oldest.
    for(const {uid,body} of items.values()){
      const p=body.translation()
      const d=(p.x-origin.x)**2+(p.y-origin.y)**2+(p.z-origin.z)**2
      if(d>max){max=d;victim=uid}
    }
    takeByUid(victim)
  }
  function spawnItem({id,weight,pos,vel=zero,angvel=zero,quat}){
    const item=describeItem(id,weight)
    if(!item)return null
    if(items.size>=80)evictFarthest(eye??pos)
    const desc=RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true)
      .setTranslation(pos.x,pos.y,pos.z).setLinvel(vel.x,vel.y,vel.z).setAngvel(angvel)
    if(quat)desc.setRotation(quat)
    const body=world.createRigidBody(desc)
    const collider=world.createCollider(colliderFor(item).setMass(item.mass),body)
    const group=new T.Group()
    group.add(item.mesh)
    group.traverse(node=>{node.castShadow=node.receiveShadow=true})
    group.position.copy(body.translation())
    group.quaternion.copy(body.rotation())
    scene.add(group)
    const uid=nextUid++
    Object.assign(item,{uid,group,body,collider,age:0,inWater:false,impactDelay:0,
      previous:new T.Vector3().copy(vel),nextFlop:flopDelay(),wiggle:0})
    tune(item)
    items.set(uid,item)
    return {uid,id,weight:item.weight,name:item.name}
  }

  function verticalRadius({shape,body,radius,halfHeight,halfExtents}){
    if(shape==='ball')return radius
    localUp.set(0,1,0).applyQuaternion(body.rotation(inverse).invert())
    const {x,y,z}=localUp
    if(shape==='capsule')return radius+halfHeight*Math.abs(x)
    if(shape==='cylinder')return radius*Math.hypot(x,z)+halfHeight*Math.abs(y)
    return Math.abs(x)*halfExtents.x+Math.abs(y)*halfExtents.y+Math.abs(z)*halfExtents.z
  }
  function floatItem(item,vel,fraction,dt){
    const {body,mass}=item
    // Impulses last one step. Half immersion balances gravity, and drag
    // damps bobbing relative to the vertical motion of the surface.
    const drag=1-Math.exp(-dt*fraction*16)
    const lift=-world.gravity.y*2*dt*fraction
    const vertical=lift+(item.waveSpeed-vel.y)*(1-Math.exp(-dt*fraction*34))
    body.applyImpulse(impulse.set(-vel.x*drag,vertical,-vel.z*drag).multiplyScalar(mass),true)
    body.setAngvel(body.angvel(spin).multiplyScalar(Math.exp(-dt*fraction*12)),true)
  }
  function flop(item){
    const {body,collider,mass,radius,halfExtents}=item
    let grounded=false
    world.contactPairsWith(collider,other=>{
      world.contactPair(collider,other,manifold=>{
        if(manifold.numSolverContacts()>0&&Math.abs(manifold.normal().y)>.4)grounded=true
      })
    })
    if(!grounded)return
    const wild=mode==='chaotic',angle=randFloat(0,Math.PI*2)
    const side=mass*(wild?randFloat(.75,2.2):randFloat(.12,.45))
    body.applyImpulse({x:side*Math.cos(angle),y:mass*(wild?randFloat(2,4):randFloat(.65,1.35)),z:side*Math.sin(angle)},true)
    // Scale twist by approximate moments of inertia in the fish's frame.
    const spin=mass*(wild?10:4),pitch=spin*halfExtents.x**2/3
    const twist=new T.Vector3(spin*radius**2*randFloat(-1,1),pitch*Math.cos(angle),pitch*Math.sin(angle))
    body.applyTorqueImpulse(twist.applyQuaternion(body.rotation()),true)
    item.nextFlop=flopDelay()
    item.wiggle=1
  }
  function substep(dt,t=time+dt){
    time=t
    for(const item of items.values()){
      const {body,previous}=item
      body.translation(pos)
      body.linvel(vel)
      const waveY=height(pos.x,pos.z,t)
      item.age+=dt
      item.impactDelay-=dt
      item.wiggle=Math.max(0,item.wiggle-dt*2.5)
      if(pos.y< -25){
        body.setTranslation({x:pos.x,y:waveY+.4,z:pos.z},true)
        previous.set(vel.x,0,vel.z)
        body.setLinvel(previous,true)
        item.inWater=false
        continue
      }
      const r=verticalRadius(item),fraction=clamp((waveY-pos.y+r)/(2*r),0,1)
      const wet=fraction>0
      if(wet&&!item.inWater)stepSound?.('splash',clamp(Math.abs(vel.y)/7,.28,1))
      const deltaV=previous.distanceTo(vel)
      if(!wet&&!item.inWater&&deltaV>1.8&&item.impactDelay<=0){
        stepSound?.('drop',clamp(deltaV/10,.22,.95))
        item.impactDelay=.14
      }
      item.inWater=wet
      item.waveSpeed=clamp((waveY-(item.waveY??waveY))/dt,-4,4)
      item.waveY=waveY
      if(wet){
        floatItem(item,vel,fraction,dt)
      }else if(item.kind==='fish'&&(mode==='chaotic'||item.age<18)){
        item.nextFlop-=dt
        if(item.nextFlop<=0&&Math.abs(vel.y)<.9)flop(item)
      }
      // Exclude our own impulses from the next collision sound.
      body.linvel(previous)
    }
  }

  function syncVisuals(dt,t=time){
    for(const {uid,body,group,mesh,kind,inWater,wiggle} of items.values()){
      body.translation(group.position)
      group.quaternion.copy(body.rotation(rotation))
      group.scale.setScalar(damp(group.scale.x,uid===highlighted?1.055:1,16,dt))
      if(kind==='fish'){
        mesh.children[0].morphTargetInfluences[0]=Math.sin(t*(inWater?9:23)+uid)*(inWater?.42:wiggle)
      }
    }
  }
  function setHighlighted(uid){
    highlighted=items.has(uid)?uid:null
  }
  function aim(camera,blockers=[]){
    camera.updateWorldMatrix(true,false)
    ray.setFromCamera(center,camera)
    eye=ray.ray.origin
    let target=null,distance=Infinity
    for(const item of items.values()){
      item.group.updateWorldMatrix(true,true)
      hits.length=0
      const hit=ray.intersectObject(item.group,true,hits)[0]
      if(hit&&hit.distance<distance){target=item;distance=hit.distance}
    }
    hits.length=0
    if(target&&blockers.length){
      for(const object of blockers)object.updateWorldMatrix(true,true)
      const hit=ray.intersectObjects(blockers,true)[0]
      if(hit&&hit.distance<distance)target=null
    }
    setHighlighted(target?.uid)
    if(!target)return null
    const {uid,id,name,weight}=target
    return {uid,id,name,weight,label:name,distance}
  }
  function collectNear(x,z,radius,category='fish'){
    const result=[]
    for(const item of items.values()){
      if(item.category!==category)continue
      const p=item.body.translation()
      if((p.x-x)**2+(p.z-z)**2<=radius*radius)result.push(metadata(item))
    }
    return result
  }
  function removeByUids(uids){
    return Array.from(uids,takeByUid).filter(Boolean)
  }
  function getDebugItems(){
    return Array.from(items.values(),({uid,id,name,weight,body,inWater})=>{
      const {x,y,z}=body.translation(),v=body.linvel()
      return {uid,id,name,weight,x,y,z,vx:v.x,vy:v.y,vz:v.z,inWater,mode}
    })
  }
  return {spawnItem,substep,syncVisuals,aim,setHighlighted,takeTargeted:()=>takeByUid(highlighted),
    takeByUid,collectNear,removeByUids,getDebugItems,setMode,getMode:()=>mode,
    getThrowMultiplier:()=>presets[mode].throwBoost}
}

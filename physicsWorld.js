import RAPIER from '@dimforge/rapier3d-compat'
import {Quaternion,Vector3} from 'three'
import {getPhysicsWorldData} from './terrain.js'
import ship from './models/market-ship.json'

const FIXED_DT=1/60
const C=RAPIER.ColliderDesc
const up=new Vector3(0,1,0),across=new Vector3(1,0,0)

function addLandscape(world,doorLinks){
  function add(desc,entry){
    const enabled=entry?.enabled!==false
    const collider=world.createCollider(desc.setFriction(.65).setRestitution(.25).setEnabled(enabled))
    if(entry)doorLinks.push({entry,collider,enabled})
  }
  const {terrainVerts,platforms,solids,rocks,shapes}=getPhysicsWorldData()
  // terrainFace rejects degenerate projections. Check again after conversion
  // to float32, where very short edges at distant islands can collapse.
  const vertices=new Float32Array(terrainVerts)
  let end=0
  for(let i=0;i<vertices.length;i+=9){
    const dx=vertices[i+3]-vertices[i],dz=vertices[i+5]-vertices[i+2]
    const area=dx*(vertices[i+8]-vertices[i+2])-dz*(vertices[i+6]-vertices[i])
    if(!area)continue
    if(i!==end)vertices.copyWithin(end,i,i+9)
    end+=9
  }
  if(end){
    const indices=new Uint32Array(end/3)
    for(let i=0;i<indices.length;i++)indices[i]=i
    add(C.trimesh(vertices.subarray(0,end),indices))
  }
  for(const p of platforms){
    add(C.cuboid(p.w/2,.25,p.d/2).setTranslation(p.x,p.y-.25,p.z))
  }
  for(const {entry,x,z,width,depth,bottom,top,round} of solids){
    const h=Math.max(.02,top-bottom)
    const desc=round?C.cylinder(h/2,Math.max(.05,width/2,depth/2)):
      C.cuboid(Math.max(.02,width/2),Math.max(.02,h/2),Math.max(.02,depth/2))
    add(desc.setTranslation(x,(bottom+top)/2,z),entry)
  }
  for(const rock of rocks){
    add(C.convexHull(rock.verts)??C.trimesh(rock.verts,rock.indices),rock.entry)
  }
  for(const s of shapes){
    if(s.type==='capsule'){
      const axis=new Vector3(s.bx-s.ax,s.by-s.ay,s.bz-s.az)
      const len=axis.length()
      const desc=len>0?C.capsule(len/2,s.r).setRotation(new Quaternion().setFromUnitVectors(up,axis.normalize())):C.ball(s.r)
      add(desc.setTranslation((s.ax+s.bx)/2,(s.ay+s.by)/2,(s.az+s.bz)/2))
    }else if(s.type==='ellipsoid'){
      const r=Math.max(.05,(s.rx+s.rz)/2)
      add((s.ry>r?C.capsule(s.ry-r,r):C.ball(r)).setTranslation(s.x,s.cy,s.z))
    }else{
      const half=Math.max(.01,(s.y1-s.y0)/2),r=Math.max(.04,s.r)
      add((s.type==='cone'?C.cone(half,r):C.cylinder(half,r)).setTranslation(s.x,(s.y0+s.y1)/2,s.z))
    }
  }
}

// Vessel coordinates follow boat.js (+Z aft). Floor and ramp bounds refer
// to their top surfaces so the lips meet even at the angled landings.
function buildDeck(spec,attach){
  function box(x0,x1,z0,z1,bottom,top){
    attach(C.cuboid((x1-x0)/2,(top-bottom)/2,(z1-z0)/2)
      .setTranslation((x0+x1)/2,(bottom+top)/2,(z0+z1)/2))
  }
  function floor(y,x0,x1,z0,z1){
    box(x0,x1,z0,z1,y-.25,y)
  }
  function rail(y,x0,z0,x1,z1,h=.6){
    const dx=x1-x0,dz=z1-z0
    attach(C.cuboid(.06,h/2,Math.hypot(dx,dz)/2+.02)
      .setRotation(new Quaternion().setFromAxisAngle(up,Math.atan2(dx,dz)))
      .setTranslation((x0+x1)/2,y+h/2,(z0+z1)/2))
  }
  function bow(y,z0,z1,w0,w1,h=.6){
    const verts=[]
    for(const top of [y-.25,y])verts.push(-w0,top,z0,w0,top,z0,-w1,top,z1,w1,top,z1)
    attach(C.convexHull(new Float32Array(verts)))
    rail(y,-w0,z0,w0,z0,h)
    for(const s of [-1,1])rail(y,s*w0,z0,s*w1,z1,h)
  }
  function stairs(x0,x1,z0,z1,low,high){
    const angle=Math.atan2(high-low,z1-z0)
    attach(C.cuboid((x1-x0)/2,.1,Math.hypot(high-low,z1-z0)/2)
      .setRotation(new Quaternion().setFromAxisAngle(across,angle))
      .setTranslation((x0+x1)/2,(low+high)/2-.1*Math.cos(angle),(z0+z1)/2-.1*Math.sin(angle)))
    // Vertical ends leave both landings clear across the full ramp width.
    for(const edge of [x0-.06,x1+.06]){
      const verts=[]
      for(const x of [edge-.06,edge+.06]){
        verts.push(x,low,z1,x,low+.6,z1,x,high,z0,x,high+.6,z0)
      }
      attach(C.convexHull(new Float32Array(verts)))
    }
  }
  if(spec.id==='fishing'){
    const y=spec.deckY
    floor(y,-1.98,1.98,1.9,5.38)
    bow(y,-5.55,-3.2,1.05,1.94,.55)
    box(-1.94,1.94,-3.2,2.35,1.65,5.05)
    attach(C.cylinder(.38,.52).setTranslation(-1.04,2.1,2.88))
    for(const s of [-1,1]){
      attach(C.cylinder(.28,.19).setTranslation(s*1.38,1.95,4.1))
      rail(y,s*1.9,1.9,s*1.9,4.55,.55)
      rail(y,s*1.9,4.55,s*1.56,5.13,.55)
      rail(y,s*1.56,5.13,s*1.1,5.32,.55)
    }
    rail(y,-1.1,5.32,1.1,5.32,.55)
    return
  }
  if(spec.id!=='market')return
  const floors=[1.55,4.8,7.62], [lower,upper,top]=floors
  // Split at the doorways and stair openings in shipFloor.
  floor(lower,-3.81,3.81,-7.55,8.65)
  floor(lower,-1.02,1.02,8.65,9.34)
  floor(lower,-2.32,2.32,9.34,13.85)
  floor(lower,-3.61,3.61,13.85,16.65)
  rail(lower,-3.61,16.65,3.61,16.65)
  bow(upper,-9.02,-7.3,3.16-1.72*.59,3.16)
  floor(upper,-3.16,3.16,-7.3,-2.06)
  floor(upper,-.68,.68,-2.06,-1.36)
  floor(upper,-3.76,1.46,-1.36,4.93)
  floor(upper,-3.76,3.76,4.93,9)
  floor(upper,-2.39,2.39,9,11.04)
  rail(upper,-2.39,11.04,2.39,11.04)
  rail(upper,1.46,-1.36,1.46,4.93)
  rail(upper,-3.82,-1.36,-3.82,9)
  rail(upper,3.82,4.93,3.82,9)
  rail(upper,3.08,4.93,3.82,4.93)
  bow(top,-9.23,-7.25,3.1-1.98*.56,3.1)
  floor(top,-3.1,3.1,-7.25,-1.65)
  rail(top,-3.1,-1.65,1.94,-1.65)
  stairs(2,3.02,-1.65,4.93,upper,top)
  for(const s of [-1,1]){
    stairs(3.38*s-.38,3.38*s+.38,9,13.85,lower,upper)
    rail(lower,s*2.32,13.85,s*2.94,13.85)
    rail(lower,s*3.81,-7.55,s*3.81,8.65,3)
    rail(lower,s*1.02,8.65,s*3.81,8.65,3)
    rail(lower,s*1.02,8.65,s*1.02,9.34,3)
    rail(lower,s*1.02,9.34,s*2.32,9.34)
    rail(lower,s*2.32,9.34,s*2.32,13.85)
    rail(lower,s*3.82,13.88,s*3.61,14.35)
    rail(lower,s*3.61,14.35,s*3.61,16.65)
    rail(upper,s*3.16,-7.3,s*3.16,-2.06,2.57)
    rail(upper,s*.68,-2.06,s*3.16,-2.06,2.57)
    rail(upper,s*.68,-1.36,s<0?-3.76:1.46,-1.36)
    rail(upper,s*2.39,9,s*2.39,11.04)
    rail(upper,s*2.39,9,s*2.94,9)
    rail(top,s*3.1,-7.25,s*3.1,-1.65)
  }
  for(const [level,x,z,w,d] of ship.fixtures){
    const y=floors[level]
    box(x-w/2,x+w/2,z-d/2,z+d/2,y,y+fixtureHeight(level,x,z,d))
  }
}

// The JSON specifies footprints only. Approximate heights from the ship mesh.
function fixtureHeight(level,x,z,depth){
  if(level===2)return x===0?.95:2.38 // radar base and vents
  if(level===1){
    if(z< -8)return 1.45 // helm
    return depth===.75?.83:1.04 // tables and seating
  }
  if(depth<.2)return 3 // forward wall
  if(depth>3)return 2.015 // long shelves
  if(z<0)return 2.4 // rear shelving
  if(z>7)return x>0?1.35:.745 // checkout
  return 1.085 // produce bins
}

export async function createPhysicsWorld(boat,getSpec){
  await RAPIER.init()
  const world=new RAPIER.World({x:0,y:-14.5,z:0})
  world.timestep=FIXED_DT
  const doorLinks=[],vessel=[]
  addLandscape(world,doorLinks)
  const {x,y,z}=boat.position
  const boatBody=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
    .setTranslation(x,y,z).setRotation(boat.quaternion))
  function rebuildVesselColliders(spec){
    for(const c of vessel)world.removeCollider(c,false)
    vessel.length=0
    buildDeck(spec,desc=>{
      vessel.push(world.createCollider(desc.setFriction(.65).setRestitution(.25),boatBody))
    })
  }
  rebuildVesselColliders(getSpec())
  let acc=0
  function step(dt,onSubstep){
    acc+=Math.max(0,Math.min(.1,dt))
    const count=Math.floor(acc/FIXED_DT)
    acc-=count*FIXED_DT
    for(let i=0;i<Math.min(count,4);i++){
      boatBody.setNextKinematicTranslation(boat.position)
      boatBody.setNextKinematicRotation(boat.quaternion)
      for(const link of doorLinks){
        const enabled=link.entry.enabled!==false
        if(enabled!==link.enabled){
          link.collider.setEnabled(enabled)
          link.enabled=enabled
        }
      }
      onSubstep?.(FIXED_DT)
      world.step()
    }
  }
  return {RAPIER,world,boatBody,rebuildVesselColliders,step,
    getStats:()=>({bodies:world.bodies.len(),colliders:world.colliders.len()}),dispose:()=>world.free()}
}

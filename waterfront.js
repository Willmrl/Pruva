import * as T from 'three'
import {finish} from './mesh.js'
import {buildDoors} from './doors.js'
import {buildAhmekBakery} from './bakery.js'
import {radar} from './market.js'
import blocks from './models/fener.json'
import hits from './models/fener-hits.json'
import islets from './models/islets.json'
import {solid,platform,solidCyl,solidEllipsoid,solidCapsule} from './terrain.js'

const words=(s,Type)=>new Type(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer)
export const houses=blocks.slice(0,7)
// Replace coarse bounds from the quay, terrace and islet models at load time.
function registerRound(x,z,r,bottom,top){
  if(x===radar.x&&z===radar.z)return // toggled in createWorld
  if(r===.24&&z===-59.05){ // quay bollards
    solidCyl(x,z,.21,1.54,1.54+.4925,'stone')
  }else if(r===.44&&Math.abs(top-bottom-1.25)<1e-5){ // planted tubs
    const y=bottom+.2
    solidCyl(x,z,.39,y,y+.625,'stone')
  }else if(x===-66&&z===-122&&r===3.82){ // windmill plinth
    solidCyl(x,z,3.68,bottom,9.04,'stone')
  }else if(x===-165&&z===-153&&r===1.34){ // stone fire ring and logs
    const y=bottom+.4
    solidCyl(x,z,1.45,y-.05,y+.41,'stone')
    solidCyl(x,z,.65,y+.41,y+.72,'wood')
  }else solidCyl(x,z,r,bottom,top)
}
function registerBox(x,z,w,d,bottom,top){
  if(w===1.22&&d===2.08){ // stair planters
    const y=top-.78
    solid(x,z,1.14,2,y-1.23,y+.3325)
  }else if(w===3.2&&d===.66){ // terrace benches
    const sign=Math.sign(z+108),y=top-1.13
    solid(x,z-.07*sign,3.2,.57,y,y+.56,false,'wood')
    solid(x,z+.19*sign,3.2,.11,y+.615,y+1.145,false,'wood',true)
  }else if(x===-31&&z===-108){
    solidCyl(x,z,.96,9.14,top,'wood')
  }else if(w===1.38&&d===1.38){ // square plinth with a round cap
    const y=top-.58
    solid(x,z,1.35,1.35,bottom,y+.225)
    solidCyl(x,z,.66,y+.225,y+.555,'stone')
  }else solid(x,z,w,d,bottom,top)
}
export function waterfront(scene){
  const register={branch:solidCapsule,box:registerBox,round:registerRound,leaf:solidEllipsoid,deck:platform}
  for(const [kind,...args] of hits.concat(islets[1]))register[kind](...args)
  const staticMeshes=scene.userData.staticMeshes=[]
  // A single local light for the occupied interior.
  const lamp=new T.PointLight(0xffdcac,0,6.6,1.5)
  scene.add(lamp)
  scene.userData.updateRoom=pos=>{
    const room=houses.find(([,x,y,z])=>Math.abs(pos.x-x)<4.3&&Math.abs(pos.z-z)<4.5&&pos.y<y+4.4)
    const intensity=room?.[0]==='Ada Firini'?2.2:8
    lamp.intensity=room?intensity*Math.min(1,(4.5-Math.abs(pos.z-room[3]))*.72):0
    if(room)lamp.position.set(room[1],room[2]+2.65,room[3]+.56)
  }
  blocks.concat(islets[0]).forEach(([name,x,y,z,parts],i)=>{
    if(i===5){
      const bakery=buildAhmekBakery(scene,x,y,z)
      scene.userData.bakery=bakery
      return
    }
    const pos=[],col=[],idx=[]
    for(const [rgb,coords,faces] of parts){
      const tint=new T.Color(rgb)
      const base=pos.length/3
      for(const k of words(coords,Int16Array))pos.push(k/900)
      for(let j=base;j<pos.length/3;j++)col.push(tint.r,tint.g,tint.b)
      for(const k of words(faces,Uint16Array))idx.push(base+k)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(col,3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const model=new T.Mesh(g,finish)
    model.position.set(x,y,z)
    model.name=name
    model.castShadow=model.receiveShadow=true
    if(name!=='Meltem'){
      model.updateMatrix()
      model.matrixAutoUpdate=false
      if(name!=='Radar'){
        g.computeBoundingSphere()
        const {center,radius}=g.boundingSphere
        staticMeshes.push({mesh:model,x:x+center.x,z:z+center.z,r:radius})
      }
    }
    scene.add(model)
    if(i>=houses.length)return
    platform(x,z,8.4,6.4,y+.069,'wood')
    const wall=(dx,dz,w,d)=>solid(x+dx,z+dz,w,d,y-1,y+10,false,'stone',false)
    const furniture=(dx,dz,w,d,h)=>solid(x+dx,z+dz,w,d,y+.068,y+h,false,'wood',true)
    solid(x,z,8.4,6.4,y+3.06,y+3.30,false,'wood',false)
    for(let j=-3;j<=3;j++)solid(x+j,z,.16,6.08,y+2.99,y+3.13,false,'wood',false)
    solid(x,z+3.17,2.37,.42,y+2.66,y+3.2,false,'wood',false)
    wall(0,-3.06,8.4,.3)
    for(const s of [-1,1]){
      wall(4.06*s,0,.31,6.4)
      // Leave 0.8 m either side of center after the player radius is applied.
      wall(2.66*s,3.08,3.12,.37)
      solid(x+2.72*s,z+3.46,1.18,.32,y+.77,y+1.03,false,'stone',true)
      solidCyl(x+s*3.3,z+2.34,.4,y+.07,y+.77,'stone')
      if(i===6)furniture(s*3.22,0,.71,2.15,.4)
      else furniture(s*3.13,-1.94,1.24,.64,2.4)
    }
    if(i>=5){
      furniture(0,-1.03,5.75,1.12,1.175)
      furniture(0,-2.6,7,.64,1.985)
    }else{
      furniture(0,-2.13,3.7,.8,.89)
      furniture(0,-2.67,3.75,.31,1.56)
      solidCyl(x-2.62,z+.38,.8,y+.09,y+.995,'wood')
    }
  })
  buildDoors(scene,houses)
}



import * as T from 'three'
import {finish} from './mesh.js'
import {buildDoors} from './doors.js'
import blocks from './models/fener.json'
import hits from './models/fener-hits.json'
import islets from './models/islets.json'
import {solid,platform,solidCyl,solidEllipsoid,solidCapsule} from './terrain.js'

const words=(s,Type)=>new Type(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer)
export const houses=blocks.slice(0,7)
export function waterfront(scene){
  for(const [kind,...args] of hits.concat(islets[1])){
    const register={branch:solidCapsule,box:solid,round:solidCyl,leaf:solidEllipsoid,deck:platform}[kind]
    register(...args)
  }
  const staticMeshes=scene.userData.staticMeshes=[]
  // A single local light for the occupied interior.
  const lamp=new T.PointLight(0xffdcac,0,6.6,1.5)
  scene.add(lamp)
  scene.userData.updateRoom=pos=>{
    const room=houses.find(([,x,y,z])=>Math.abs(pos.x-x)<4.3&&Math.abs(pos.z-z)<4.5&&pos.y<y+4.4)
    lamp.intensity=room?8*Math.min(1,(4.5-Math.abs(pos.z-room[3]))*.72):0
    if(room)lamp.position.set(room[1],room[2]+2.65,room[3]+.56)
  }
  blocks.concat(islets[0]).forEach(([name,x,y,z,parts],i)=>{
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
    const wall=(dx,dz,w,d,h=10)=>solid(x+dx,z+dz,w,d,y-1,y+h)
    wall(0,-3.06,8.4,.3)
    for(const s of [-1,1]){
      wall(4.06*s,0,.31,6.4)
      // Leave 0.8 m either side of center after the player radius is applied.
      wall(2.66*s,3.08,3.12,.37)
      solid(x+2.72*s,z+3.46,1.24,.44,y-.1,y+1.55)
      wall(s*3.3,2.34,.75,.75,1.4)
      if(i>=5) wall(s*3.24,0,1.03,2.03,2.3)
      else wall(s*3.13,-1.94,1.24,.7,2.3)
    }
    if(i>=5){
      wall(0,-1,5.68,1.08,1.34)
      wall(0,-2.6,7,.64,2.49)
    }else{
      wall(0,-2.32,3.75,1.14,1.42)
      wall(-2.62,.38,1.49,1.49,1.12)
    }
  })
  buildDoors(scene,houses)
}



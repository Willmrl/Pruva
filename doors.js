import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {solid} from './terrain.js'

const trims=[0xbf4436,0x29725a,0x008487,0x34577c,0x297e91,0xc54828,0x116272]
export const doors=[]

// Bake the two faces into one draw per leaf. The rounded meeting edges form the seam.
function leafGeometry(trim){
  const parts=[]
  function add(geometry,rgb,x,y,z){
    const g=geometry.index?geometry.toNonIndexed():geometry
    const color=new T.Color(rgb)
    const colors=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)color.toArray(colors,i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(g.translate(x,y,z))
  }
  add(new RoundedBoxGeometry(1.01,2.62,.10,1,.022),trim,.505,1.31,0)
  for(const face of [-1,1]){
    for(const y of [.22,1.33,2.40]){
      add(new T.BoxGeometry(.96,.11,.06),0x8e5232,.505,y,face*.08)
    }
    add(new T.SphereGeometry(.08,10,6),0xd6a444,.84,1.08,face*.11)
  }
  return mergeGeometries(parts)
}

export function buildDoors(scene,houses){
  for(const door of doors){
    door.blocker.enabled=false
    for(const hinge of door.leaves)hinge.removeFromParent()
  }
  doors.length=0
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.08,flatShading:true})
  houses.forEach(([name,x,y,z],i)=>{
    const geometry=leafGeometry(trims[i])
    const leaves=[]
    const blocker=solid(x,z+3.06,2.18,.34,y-.5,y+2.8)
    for(const s of [-1,1]){
      const hinge=new T.Group()
      hinge.name=name+(s<0?' L':' R')
      hinge.position.set(x+s*1.01,y,z+3.06)
      const leaf=new T.Mesh(geometry,material)
      if(s>0)leaf.rotation.y=Math.PI
      leaf.castShadow=leaf.receiveShadow=true
      hinge.add(leaf)
      scene.add(hinge)
      leaves.push(hinge)
    }
    doors.push({x,y,z:z+3.06,leaves,blocker,open:false,progress:0})
  })
}

export function nearbyDoor(pos){
  let closest=null,distance=2.7
  for(const door of doors){
    if(Math.abs(pos.y-door.y)>=2.2)continue
    const d=Math.hypot(pos.x-door.x,pos.z-door.z)
    if(d<=distance){closest=door;distance=d}
  }
  return closest
}

export function toggleDoor(door){
  door.open=!door.open
  return door.open
}

export function updateDoors(dt){
  for(const door of doors){
    door.progress=T.MathUtils.damp(door.progress,door.open?1:0,7.5,dt)
    door.blocker.enabled=door.progress<=.55
    // Left extends along +X, right along -X. Both swing toward -Z.
    const angle=1.68*door.progress
    door.leaves[0].rotation.y=angle
    door.leaves[1].rotation.y=-angle
  }
}

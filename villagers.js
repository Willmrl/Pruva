import * as T from 'three'
import models from './models/villagers.json'
import {solidCyl} from './terrain.js'

const fabric=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,side:T.DoubleSide})
const decode=(str,Type)=>new Type(Uint8Array.from(atob(str),c=>c.charCodeAt(0)).buffer)

function piece([coords,paint,faces],pivot){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(decode(coords,Int16Array),3))
  g.scale(.0001,.0001,.0001).translate(0,-pivot,0)
  const colors=decode(paint,Uint8Array)
  const tint=new T.Color(),linear=new Float32Array(colors.length)
  for(let i=0;i<colors.length;i+=3){
    tint.setRGB(colors[i]/255,colors[i+1]/255,colors[i+2]/255,T.SRGBColorSpace).toArray(linear,i)
  }
  g.setAttribute('color',new T.BufferAttribute(linear,3))
  g.setIndex(new T.BufferAttribute(decode(faces,Uint16Array),1))
  g.computeVertexNormals()
  const m=new T.Mesh(g,fabric)
  m.castShadow=m.receiveShadow=true
  return m
}

// Soft contact under the shoes even when dynamic shadows are disabled.
function contact(){
  const g=new T.CircleGeometry(1,24)
  const colors=new Float32Array(g.attributes.position.count*4)
  colors[3]=.42
  g.setAttribute('color',new T.BufferAttribute(colors,4))
  const m=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}))
  m.rotation.x=-Math.PI/2
  m.scale.set(.41,.28,1)
  m.position.set(0,.004,.035)
  return m
}

function villager(scene,model,site,dx,dy,dz,yaw,radius,phase){
  const {name,parts,height,kg,eye}=model
  const root=new T.Group()
  root.name=name
  root.userData={height,kg}
  root.position.copy(scene.getObjectByName(site).position)
  root.position.x+=dx
  root.position.y+=dy
  root.position.z+=dz
  root.rotation.y=yaw
  const {x,y,z}=root.position
  solidCyl(x,z,radius,y,y+height)
  const waist=height*.48,neck=eye-.094
  const body=piece(parts.body,waist),head=piece(parts.head,neck),eyes=piece(parts.eyes,eye)
  root.add(piece(parts.legs,0),body,contact())
  body.position.y=waist
  body.add(head)
  head.position.y=neck-waist
  head.add(eyes)
  eyes.position.y=eye-neck
  scene.add(root)

  return (time,camera,range)=>{
    const dx=camera.position.x-x,dz=camera.position.z-z
    const dist=dx*dx+dz*dz
    root.visible=dist<range*range
    if(!root.visible)return
    const t=time+phase
    const angle=Math.atan2(dx,dz)-yaw
    const attention=(1-T.MathUtils.smoothstep(dist,5,30))*T.MathUtils.smoothstep(Math.cos(angle),.1,.65)
    const tilt=Math.atan2(y+eye-camera.position.y,Math.sqrt(dist))
    body.scale.y=1+.004*Math.sin(t*2.35)
    head.rotation.y=.09*Math.sin(.87*t)+attention*.52*Math.sin(angle)
    head.rotation.x=.023*Math.sin(t*1.31)+attention*T.MathUtils.clamp(tilt,-.2,.21)
    eyes.scale.y=T.MathUtils.smoothstep(Math.abs((t%4.37)-2.1),.012,.104)*.98+.02
  }
}

export function villagers(scene){
  // Keep the miller's feet on the flagstones and clear of the rotating sails.
  const miller=villager(scene,models[0],'Yel Degirmeni',.43,-.006,4.42,.4,.29,0)
  // Beside the bakery counter, clear of the central rug and doorway.
  const baker=villager(scene,models[1],'Ada Firini',-2.02,.069,.47,.62,.35,1.7)
  return (time,camera,range)=>{
    miller(time,camera,range)
    baker(time,camera,range)
  }
}


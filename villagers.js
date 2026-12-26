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
  const anchor=scene.getObjectByName(site)??(site==='Ahmek'?scene.getObjectByName('Ada Firini'):null)
  if(anchor)root.position.copy(anchor.position)
  else if(site==='Ahmek')root.position.set(-64,9,-107)
  else throw new Error('Missing villager site: '+site)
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

  let talking=false,target=null,weight=0,lastTime
  function update(time,camera,range){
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

    // The world passes absolute seconds only. Limit the catch-up after culling.
    const dt=T.MathUtils.clamp(time-(lastTime??time),0,.1)
    lastTime=time
    if(!talking&&!weight)return
    weight=T.MathUtils.damp(weight,Number(talking),10,dt)
    if(!talking&&weight<.0001){
      weight=0
      target=null
      root.rotation.y=yaw
      body.rotation.set(0,0,0)
      return
    }

    const focus=target??camera.position
    const tx=focus.x-x,tz=focus.z-z
    const turn=Math.atan2(tx,tz)-root.rotation.y
    const delta=Math.atan2(Math.sin(turn),Math.cos(turn))
    const bodyTurn=talking?delta:yaw-root.rotation.y
    root.rotation.y+=bodyTurn*(1-Math.exp(-8*dt))
    const gaze=Math.atan2(y+eye-(focus.eyeY??focus.y??y+eye),Math.hypot(tx,tz))
    const nod=.038*Math.sin(7.3*t)+.017*Math.sin(11.1*t)
    head.rotation.y=T.MathUtils.lerp(head.rotation.y,T.MathUtils.clamp(delta,-.55,.55)+.04*Math.sin(t*2.8),weight)
    head.rotation.x=T.MathUtils.lerp(head.rotation.x,T.MathUtils.clamp(gaze,-.3,.32)+nod,weight)
    // The hands are part of the torso mesh. Pivot the gesture at the waist.
    body.rotation.set(weight*(.022+.012*Math.sin(t*3.7)),weight*.043*Math.sin(t*2.6),weight*.012*Math.sin(t*2))
  }
  update.info=()=>({x,y,z,eyeY:y+eye,yaw:root.rotation.y,radius,name})
  update.setTalking=(active,lookTarget)=>{
    talking=active
    if(active)target=lookTarget
  }
  return update
}

// Returns the usual callable update(time, camera, range), plus:
//   update.millerInfo() -> world-space feet, eyeY, live yaw, radius and name
//   update.setMillerTalking(active, lookTarget?) -> face a world point or player pose
export function villagers(scene){
  // Keep the miller's feet on the flagstones and clear of the rotating sails.
  const miller=villager(scene,models[0],'Yel Degirmeni',.43,-.006,4.42,.4,.29,0)
  const bakerModel={...models[1],name:'Ahmet'}
  const {dx,dy,dz,yaw}=scene.userData.bakery?.getAhmetSpot()??{dx:-1.55,dy:.069,dz:-1.08,yaw:.08}
  const baker=villager(scene,bakerModel,'Ahmek',dx,dy,dz,yaw,.32,1.7)
  function update(time,camera,range){
    miller(time,camera,range)
    baker(time,camera,range)
  }
  update.millerInfo=miller.info
  update.setMillerTalking=miller.setTalking
  update.bakerInfo=baker.info
  update.setBakerTalking=baker.setTalking
  return update
}


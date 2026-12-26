import * as T from 'three'
import sharkData from './models/shark.json'
import {height} from './ocean.js'
import {islandAt,surfaceAt} from './terrain.js'
import {obstacles,seaBounds} from './world.js'

const decode=(s,Type)=>new Type(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer)
function swimmer(){
  const xyz=decode(sharkData.xyz,Int16Array),tri=decode(sharkData.tri,Uint16Array)
  const ids=decode(sharkData.color,Uint8Array),palette=sharkData.palette.map(c=>new T.Color(c))
  const rest=new Float32Array(tri.length*3),rgb=new Float32Array(rest.length)
  // Split face colours once. Cache both components of the travelling sine wave.
  const a=new Float32Array(tri.length),b=new Float32Array(tri.length)
  tri.forEach((k,i)=>{
    for(let j=0;j<3;j++)rest[3*i+j]=xyz[3*k+j]/sharkData.scale
    palette[ids[Math.floor(i/3)]].toArray(rgb,3*i)
    const u=(1.9-rest[3*i+2])/4.2
    const width=.018+.51*u**3
    a[i]=width*Math.cos(5*u)
    b[i]=width*Math.sin(5*u)
  })
  const geo=new T.BufferGeometry()
  const pos=new T.BufferAttribute(rest.slice(),3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos)
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  geo.boundingSphere.radius+=.55
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({
    vertexColors:true,flatShading:true,side:T.DoubleSide,roughness:.49,metalness:.07
  }))
  function swim(phase){
    const s=Math.sin(phase),c=Math.cos(phase)
    for(let i=0;i<tri.length;i++)pos.array[3*i]=rest[3*i]+a[i]*s-b[i]*c
    pos.needsUpdate=true
  }
  return {mesh,swim}
}

function spawnPoint(p,boat,out){
  const hullClear=Math.max(9,(boat.spec?.length||12)*.65)
  const pathClear=Math.max(4,(boat.spec?.beam||4.4)*.85)
  const start=Math.random()*Math.PI*2
  let best=-Infinity
  for(const radius of [24,19,29]){
    for(let i=0;i<16;i++){
      const angle=start+i*Math.PI/8,dx=Math.sin(angle),dz=Math.cos(angle)
      const x=p.x+radius*dx,z=p.z+radius*dz
      if(Math.hypot(x-seaBounds.x,z-seaBounds.z)>seaBounds.radius-3||
         Math.hypot(x-boat.x,z-boat.z)<hullClear||surfaceAt(x,z)>-1.5||
         obstacles.some(o=>Math.abs(x-o.x)<o.w/2+3&&Math.abs(z-o.z)<o.d/2+3))continue
      let score=Math.min(50,islandAt(x,z).distance)
      if(score<2.5)continue
      for(let d=3;d<radius;d+=3){
        const px=p.x+d*dx,pz=p.z+d*dz
        if(surfaceAt(px,pz)>-.65||Math.hypot(px-boat.x,pz-boat.z)<pathClear)score-=60
      }
      if(score>best){best=score;out.set(x,0,z)}
    }
    if(best>-Infinity)return true
  }
  return false
}

export function createShark(scene,player,state,{alert,bite}){
  const {mesh,swim}=swimmer(),p=mesh.position
  const wake=new T.Mesh(new T.RingGeometry(.83,1,24),new T.MeshBasicMaterial({
    color:0xebffff,transparent:true,depthWrite:false,side:T.DoubleSide
  }))
  wake.geometry.rotateX(-Math.PI/2)
  const burstDuration=.62
  const drops=new T.BufferAttribute(new Float32Array(42*3),3)
  const spray=new T.Points(new T.BufferGeometry().setAttribute('position',drops),
    new T.PointsMaterial({color:0xf1ffff,size:.12,transparent:true,depthWrite:false}))
  spray.frustumCulled=false
  scene.add(mesh,wake,spray)
  let mode='',dist=Infinity,yaw=0,side=1,phase=0,cooldown=0,dive=0,splash=0
  let depth=.54,retry=0
  let dryTimer=0
  function despawn(){
    mode=''
    dist=Infinity
    phase=cooldown=dive=splash=retry=0
    dryTimer=0
    depth=.54
    mesh.visible=wake.visible=spray.visible=false
    mesh.rotation.set(0,0,0,'YXZ')
  }
  despawn()
  function update(dt,t,paused){
    if(paused)return
    const inSea=!!(player.active&&(player.wet||player.inSea))
    const target=player.pos
    if(!mode){
      if(!inSea||player.wetTime<4){retry=0;return}
      if(retry>0){retry-=dt;return}
      if(!spawnPoint(target,state,p)){retry=.5;return}
      mode='approach'
      mesh.visible=true
      side=Math.random()<.5?-1:1
      yaw=Math.atan2(target.x-p.x,target.z-p.z)+side*.38
      alert()
    }
    const resuming=mode==='retreat'&&inSea&&dive<1.85
    if(resuming){
      mode='approach'
      dive=dryTimer=0
    }else if(mode!=='retreat'){
      if(inSea)dryTimer=0
      else{
        dryTimer+=dt
        if(dryTimer>=.75)mode='retreat'
      }
    }
    const dx=target.x-p.x,dz=target.z-p.z
    dist=Math.hypot(dx,dz)
    cooldown=Math.max(0,cooldown-dt)
    let turn=0,speed=7
    if(mode==='retreat'){
      dive+=dt
      if(dive>=2.5)return despawn()
      turn=side*1.18
      speed=5
    }else{
      if(!resuming&&mode==='approach'&&dist<10)mode='circle'
      if(mode==='circle'&&dist>13)mode='approach'
      if(mode==='circle'&&dist<6.5&&cooldown<.45)mode='lunge'
      // Carry through the bite before banking back for another pass.
      if(cooldown<=1.28){
        const arc=mode==='approach'?.38:mode==='circle'?1.03:0
        const delta=Math.atan2(dx,dz)+side*arc-yaw
        const limit=mode==='lunge'?6:3.8
        turn=T.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta))/Math.max(dt,.001),-limit,limit)
      }
      if(mode==='lunge')speed=9.5
    }
    yaw+=turn*dt
    p.x+=Math.sin(yaw)*speed*dt
    p.z+=Math.cos(yaw)*speed*dt
    dist=Math.hypot(target.x-p.x,target.z-p.z)
    phase+=speed*1.36*dt
    swim(phase)
    const level=height(p.x,p.z,t)
    depth=T.MathUtils.damp(depth,mode==='lunge'?.39:.54,9,dt)
    p.y=level-depth+.045*Math.sin(phase*.5)-.86*dive*dive
    mesh.rotation.y=yaw
    mesh.rotation.z=T.MathUtils.damp(mesh.rotation.z,-turn*.068,6,dt)
    mesh.rotation.x=T.MathUtils.damp(mesh.rotation.x,dive>0?.38:mode==='lunge'?-.09:.025*Math.cos(phase*.5),7,dt)
    wake.visible=dive<.8
    wake.position.set(p.x,level+.035,p.z)
    wake.rotation.y=yaw
    wake.scale.set(.33+.038*Math.sin(phase),1,.85)
    wake.material.opacity=.36*(1-Math.min(1,dive/.8))

    if(mode==='lunge'&&inSea&&dist<=2.4&&cooldown===0&&target.y-height(target.x,target.z,t)<1.45){
      mode='circle'
      cooldown=1.8
      splash=burstDuration
      spray.position.set(target.x,height(target.x,target.z,t),target.z)
      bite(34)
    }
    if(splash>0){
      splash=Math.max(0,splash-dt)
      const u=1-splash/burstDuration
      spray.visible=splash>0
      spray.material.opacity=1-u*u
      for(let i=0;i<drops.count;i++){
        const r=.15+u*(.72+i%5*.27)
        drops.setXYZ(i,r*Math.cos(i*2.4),u*(2.8+i%7*.48-5.7*u),r*Math.sin(i*2.4))
      }
      drops.needsUpdate=true
    }
  }
  return {
    update,reset:despawn,despawn,
    get active(){return !!mode},get dist(){return dist},
    get mode(){return mode},get dryTimer(){return dryTimer}
  }
}

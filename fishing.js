import * as T from 'three'
import {V,kit} from './mesh.js'
import {height} from './ocean.js'
import {obstacles} from './world.js'
import {surfaceAt} from './terrain.js'
import {el,toast} from './hud.js'
import {rodView} from './angler.js'
import {buildFishMesh} from './handItem.js'

import {species,createFish,portrait,rollFish} from './fish.js'
const {clamp,damp}=T.MathUtils
const kg=n=>n.toFixed(2).replace('.',',')+' kg'
const storageKey='pruva.catch.v1'

function recordBook(fish){
  const portraits=fish.map(portrait)
  const entries=species.map(()=>({count:0,best:0}))
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey))
    entries.forEach((entry,i)=>{
      const row=saved?.[i]
      if(Number.isSafeInteger(row?.count)&&row.count>0&&Number.isFinite(row.best)&&row.best>0){
        entry.count=row.count
        entry.best=row.best
      }
    })
  }catch{}
  function display(){
    el('total').textContent=entries.reduce((n,row)=>n+row.count,0)
    el('bag').querySelector('small').textContent='Keşfedilen türler · '+entries.filter(e=>e.count).length+' / '+species.length
    el('species').replaceChildren()
    entries.forEach((entry,i)=>{
      const row=document.createElement('div')
      row.className='row'
      row.textContent=species[i].name
      const best=document.createElement('span')
      best.textContent=entry.count?entry.count+' adet · '+kg(entry.best):'—'
      row.prepend(portraits[i])
      row.append(best)
      el('species').append(row)
    })
  }
  display()
  return (i,weight)=>{
    const row=entries[i]
    const title=!row.count?'İlk av':weight>row.best?'Yeni rekor':'Yakaladın'
    row.count++
    row.best=Math.max(weight,row.best)
    try{localStorage.setItem(storageKey,JSON.stringify(entries))}catch{}
    display()
    return title
  }
}

export function setupFishing(scene,player,keys,beep,hooks={}){
  const {onRecordCatch,onReleaseFish,onToggle}=hooks
  const rod=rodView()
  const gear=new T.Group()
  scene.add(gear)
  const float=kit()
  float.cyl(0x122935,0,.13,0,.018,.8)
  float.rock(0xff3d16,0,.123,0,.137,.174,.137)
  float.cyl(0xffefc8,0,.071,0,.136,.091)
  float.cyl(0xffb914,0,.46,0,.04,.165)
  const bobber=float.mesh()
  const fish=species.map(createFish)
  gear.add(bobber,...fish)
  const rope=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(33*3),3)
  rope.setAttribute('position',points)
  const line=new T.Line(rope,new T.LineBasicMaterial({color:0xfffae2,transparent:true,opacity:.91}))
  line.frustumCulled=false
  gear.add(line)
  const rings=[0,1,2].map(()=>{
    const ring=new T.Mesh(new T.RingGeometry(.92,1,48).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:0xf3ffff,transparent:true,side:T.DoubleSide,depthWrite:false}))
    gear.add(ring)
    return ring
  })
  const spray=new T.InstancedMesh(new T.IcosahedronGeometry(.047),
    new T.MeshBasicMaterial({color:0xcffbff}),22)
  const drop=new T.Object3D()
  spray.frustumCulled=false
  gear.add(spray)
  function splash(seconds){
    spray.visible=seconds>=0 && seconds<.7
    if(!spray.visible)return
    for(let i=0;i<spray.count;i++){
      const a=i*2.4
      const spread=(.55+i%6*.31)*seconds
      const rise=seconds*(1.45+i%7*.32-4.9*seconds)
      drop.position.set(end.x+Math.sin(a)*spread,end.y+rise,end.z+Math.cos(a)*spread)
      drop.scale.setScalar(rise>0?1-seconds:0)
      drop.scale.y*=1.65
      drop.updateMatrix()
      spray.setMatrixAt(i,drop.matrix)
    }
    spray.instanceMatrix.needsUpdate=true
  }
  const remember=recordBook(fish)
  let active=false,phase='ready',age=0,charge=0,waiting=0
  let remaining=0,stress=0,held=false,angle=.42,bend=0,kind=0,weight=0
  let title='',pulling=false,lastTick=0
  const target=V(),launch=V(),end=V(),origin=V(),forward=V(),side=V(),tip=V()
  const eye=V()
  const hookPos=V(),hookVel=V(),previousTip=V(),anchor=V(),anchorVel=V(),towardTip=V()
  const fishAxis=V(1,0,0),ropeLength=.85
  let fishMesh=null,lastCamera=null
  const meter=el('meter')
  const hint=el('fishHint'),castText=el('castText'),fill=el('fill'),panel=el('fishing')
  const cancel=el('cancel'),station=el('station'),rodLabel=el('rodLabel'),hud=el('hud')
  const castKey=el('cast').querySelector('kbd')
  let lastScale
  function change(next){
    phase=next
    age=0
    if(next==='ready'){
      held=false
      charge=stress=0
      pulling=false
    }
    if(panel.dataset.phase!==phase)panel.dataset.phase=phase
    rodLabel.textContent=phase==='hooked'?'Balığı bırak':active?'Oltayı kaldır':'Oltayı al'
    castKey.hidden=phase==='hooked'
    const hidden=['ready','hooked','lost'].includes(phase)
    if(cancel.hidden!==hidden)cancel.hidden=hidden
  }
  function toggle(enabled){
    if(phase==='hooked'){
      if(enabled)return
      releaseHookedFish()
    }
    const changed=active!==enabled
    active=enabled
    gear.visible=enabled
    if(hud.classList.contains('casting')!==enabled)hud.classList.toggle('casting',enabled)
    if(station.hidden!==!enabled)station.hidden=!enabled
    angle=.31
    bend=0
    change('ready')
    if(changed)onToggle?.(enabled)
  }
  toggle(false)
  function chooseSpot(state,distance){
    forward.set(Math.sin(player.yaw),0,-Math.cos(player.yaw))
    side.set(-forward.z,0,forward.x)
    origin.copy(eye)
    let water=false
    for(let d=.5;d<=distance+.49;d+=.5){
      target.copy(origin).addScaledVector(forward,d)
      const {x,z}=target
      const dry=surfaceAt(x,z)>-.05
      const occupied=obstacles.some(o=>Math.abs(x-o.x)<o.w/2+.5&&Math.abs(z-o.z)<o.d/2+.5)
      const boatDistance=Math.hypot(x-state.x,z-state.z)
      if(dry||occupied||boatDistance<3.2){
        if(!water && d<4)continue
        if(!water||d<7)return false
        target.addScaledVector(forward,-1.1)
        return true
      }
      water=true
    }
    return water
  }
  function input(down,state){
    if(down&&phase==='hooked'){
      toast('Önce F ile balığı kancadan bırak')
      return
    }
    if(!active||(!player.canFish&&phase==="ready"&&down))return
    if(down && !held){
      if(phase==='ready'||phase==='lost'){
        charge=0
        change('charge')
      }else if(phase==='bite'){
        remaining=1
        stress=.21
        lastTick=0
        change('fight')
        beep(560,780,.12)
      }else if(phase==='wait'){
        fail('Erken çektin')
      }
    }
    held=down
    if(!held && phase==='charge'){
      if(!chooseSpot(state,7+charge*11)){
        change('ready')
        toast('Açık suya doğru nişan al')
        return
      }
      player.focusWater()
      launch.copy(tip).y-=.76
      change('cast')
      beep(820,145,.29)
    }
  }
  function fail(message){
    title=message
    change('lost')
    beep(220,80,.32)
  }
  function fight(dt){
    const energy=weight/species[kind].max
    const cycle=age%(2.9+energy*.36)
    pulling=cycle>1.72 && cycle<2.62
    if(held){
      stress+=dt*(pulling?1.04:.17+energy*.05)
      if(!pulling) remaining-=dt*(.285-.08*energy)
      if(age-lastTick>.142){
        beep(254+stress*270,152,.044)
        lastTick=age
      }
    }else{
      stress=Math.max(0,stress-dt*(pulling?.48:.74))
      remaining=Math.min(1,remaining+dt*(pulling?.069:.015))
    }
    if(stress>=1) fail('Misina koptu')
    else if(age>28) fail('Balık kurtuldu')
    else if(remaining<=0){
      hookPos.copy(end)
      hookVel.set(0,1.4,0)
      hookFish()
      beep(523,659,.15)
      beep(784,1046,.34,.15)
    }
  }
  function hookFish(){
    title=remember(kind,weight)
    onRecordCatch?.(kind,weight)
    held=false
    previousTip.copy(tip)
    fishMesh=buildFishMesh(kind,weight,true)
    gear.add(fishMesh)
    change('hooked')
    swingFish(0,0)
    drawHUD()
  }
  function swingFish(dt,t){
    // Move the pivot over small steps. Only cancel velocity along the
    // rope relative to the pivot, leaving the fish's sideways momentum.
    const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps
    anchorVel.subVectors(tip,previousTip).multiplyScalar(dt>0?1/dt:0).clampLength(0,10)
    for(let i=1;i<=steps;i++){
      anchor.lerpVectors(previousTip,tip,i/steps)
      hookVel.y-=14.5*h
      hookVel.multiplyScalar(Math.exp(-1.55*h))
      hookPos.addScaledVector(hookVel,h)
      towardTip.subVectors(anchor,hookPos)
      if(towardTip.lengthSq()<1e-8)towardTip.set(0,1,0)
      towardTip.normalize()
      hookPos.copy(anchor).addScaledVector(towardTip,-ropeLength)
      if(h>0)hookVel.addScaledVector(towardTip,anchorVel.dot(towardTip)-hookVel.dot(towardTip)).clampLength(0,10)
    }
    previousTip.copy(tip)
    fishMesh.position.copy(hookPos)
    fishMesh.quaternion.setFromUnitVectors(fishAxis,towardTip)
    fishMesh.rotateX(player.yaw+.24*Math.sin(t*3.8))
    fishMesh.children[0].morphTargetInfluences[0]=.62*Math.sin(t*12)
  }
  function releaseHookedFish(){
    if(phase!=='hooked')return null
    const payload={id:'fish:'+kind,kind,speciesIndex:kind,weight,pos:hookPos.clone(),
      vel:hookVel.clone().clampLength(0,6),quat:fishMesh.quaternion.clone()}
    onReleaseFish?.(payload)
    fishMesh.removeFromParent()
    fishMesh.children[0].geometry.dispose()
    fishMesh=null
    change('ready')
    drawHUD()
    return payload
  }
  function debugCatch(speciesIndex=0,catchWeight){
    if(phase==='hooked')releaseHookedFish()
    if(!active)toggle(true)
    kind=clamp(Math.trunc(speciesIndex)||0,0,species.length-1)
    const type=species[kind]
    weight=catchWeight??(type.min+type.max)/2
    if(lastCamera)tip.copy(rod.pose(0,0,lastCamera,player.stride,angle,bend,false))
    hookPos.copy(tip).add(V(.14*Math.sin(player.yaw),-.84,-.14*Math.cos(player.yaw)))
    hookVel.set(0,.5,0)
    hookFish()
    return {kind,weight,phase}
  }
  function updatePhase(dt){
    age+=dt
    switch(phase){
      case 'charge':
        charge=Math.min(1,age/1.35)
        break
      case 'cast':
        if(age>.74){
          waiting=2.4+Math.random()*3.3
          change('wait')
          beep(370,90,.21)
        }
        break
      case 'wait':
        if(age>waiting){
          kind=rollFish(charge)
          const type=species[kind]
          weight=type.min+(type.max-type.min)*Math.random()
          change('bite')
          beep(830,1050,.14)
          beep(1080,1310,.19,.17)
        }
        break
      case 'bite':
        if(age>2.7)fail('Balık kaçtı')
        break
      case 'fight':fight(dt);break
      case 'lost':
        if(age>3)change('ready')
        break
    }
  }
  function animateLine(dt,t){
    const wet=['wait','bite','fight'].includes(phase)
    const hooked=phase==='hooked'
    const preview=phase==='charge'
    line.visible=bobber.visible=true
    end.copy(target)
    if(phase==='fight'){
      end.lerp(origin,.8*(1-remaining))
      end.addScaledVector(forward,1.3*(1-remaining))
      end.addScaledVector(side,Math.sin(age*3.4)*Math.min(1,remaining*2))
    }
    end.y=height(end.x,end.z,t)+.065
    if(phase==='cast'){
      const u=Math.min(1,age/.74)
      end.lerpVectors(launch,end,u)
      end.y+=Math.sin(u*Math.PI)*2.25
    }
    if(phase==='ready'||phase==='lost'||preview){
      end.copy(tip).add(V(.112*Math.sin(t*2),-.76,.1*Math.cos(t*2)))
    }
    if(phase==='bite')end.y-=.18+.145*Math.sin(age*16)
    if(phase==='fight')end.y+=Math.max(0,Math.sin(age*5))*(pulling?.61:.12)
    if(hooked){
      swingFish(dt,t)
      end.copy(hookPos)
    }
    bobber.scale.setScalar(wet||phase==='cast'?1:hooked?.26:.39)
    const sprayTime=phase==='fight' && pulling ? age%(2.9+weight/species[kind].max*.36)-1.72 : age
    splash(wet?sprayTime:-1)
    bobber.position.copy(end)
    if(hooked)bobber.position.addScaledVector(towardTip,.33)
    bobber.rotation.z=.18*Math.cos(t*4)
    if(line.visible){
      for(let i=0;i<=32;i++){
        const u=i/32
        const slack=hooked?0:wet && phase!=='fight' ? .32 : .018
        points.setXYZ(i,T.MathUtils.lerp(tip.x,end.x,u),T.MathUtils.lerp(tip.y,end.y,u)-slack*4*u*(1-u),T.MathUtils.lerp(tip.z,end.z,u))
      }
      points.needsUpdate=true
    }
    fish.forEach((m,i)=>{
      m.visible=i===kind && phase==='fight'
      if(!m.visible)return
      const size=.64+Math.sqrt(weight)*.36
      m.scale.setScalar(size)
      m.position.copy(end).y-=.13
      m.rotation.set(.27*Math.sin(t*13),-player.yaw+.32*Math.sin(t*9),.24*Math.cos(t*7),'YXZ')
    })
    rings.forEach((ring,i)=>{
      ring.visible=wet||preview
      if(!ring.visible)return
      const u=(age*(phase==='wait'?.65:1.42)+i/3)%1
      ring.position.copy(preview?target:end)
      ring.position.y=height(ring.position.x,ring.position.z,t)+.092
      ring.scale.setScalar(.18+u*(preview?.85:1.08))
      ring.material.opacity=1-u
      ring.material.color.set(preview?0xffcf53:0xebffff)
    })
  }
  function drawHUD(){
    let text='',button='Oltayı at',value=null
    if(phase==='ready')text='Suya bak · Basılı tut ve bırak'
    if(phase==='charge'){
      const length=Math.hypot(target.x-origin.x,target.z-origin.z)
      text=Math.round(length)+' m · Bırakınca atılır'
      value=charge
      button='Bırak'
    }
    if(phase==='cast'){text='Olta atılıyor';button='Atış'}
    if(phase==='wait'){text='Şamandırayı izle · Vuruşu bekle';button='Bekle'}
    if(phase==='bite'){text='Balık vurdu!';button='İğneyi tak';value=1-age/2.7}
    if(phase==='fight'){
      text=(pulling||stress>.74?'Bırak, misina geriliyor!':'Basılı tutarak sar')+' · %'+Math.floor(100*(1-remaining))
      value=stress
      button=pulling||stress>.74?'Bırak':'Sar'
    }
    if(phase==='hooked'){
      text=title+' · '+species[kind].name+' · '+kg(weight)+' · F ile yere bırak'
      button='F · Bırak'
    }
    if(phase==='lost'){text=title;button='Tekrar at'}
    if(hint.textContent!==text)hint.textContent=text
    if(castText.textContent!==button)castText.textContent=button
    if(meter.hidden!==(value===null))meter.hidden=value===null
    const scale=clamp(value||0,0,1)
    if(lastScale!==scale){
      fill.style.transform='scaleX('+scale+')'
      lastScale=scale
    }
    const danger=phase==='fight'&&(pulling||stress>.74)
    if(panel.classList.contains('danger')!==danger)panel.classList.toggle('danger',danger)
  }
  function update(dt,t,state,camera,inertia){
    lastCamera=camera
    if(!active)return
    if(player.wet||!player.active){toggle(false);return}
    if(['cast','wait','bite','fight'].includes(phase)&&Math.hypot(camera.position.x-target.x,camera.position.z-target.z)>28)fail('Misina menzili aşıldı')
    eye.copy(camera.position)
    updatePhase(dt)
    let pitch=.31
    if(phase==='charge')pitch=.38+charge*.46
    if(phase==='cast')pitch=.12+age*.17
    if(phase==='fight')pitch=.45+stress*.4
    if(phase==='hooked')pitch=.53
    angle=damp(angle,pitch,phase==='cast'?21:9,dt)
    bend=damp(bend,phase==='fight'?stress*.91+.18:phase==='hooked'?.36:.075,9,dt)
    tip.copy(rod.pose(dt,t,camera,player.stride,angle,bend,phase==='fight'&&held,inertia))
    if(phase==='charge')chooseSpot(state,7+charge*11)
    animateLine(dt,t)
    drawHUD()
  }
  return {
    get active(){return active},
    get phase(){return phase},
    get hasHookedFish(){return phase==='hooked'},
    get locked(){return active&&!['ready','lost','hooked'].includes(phase)},
    get aiming(){return phase==='charge'},
    toggle,input,update,releaseHookedFish,debugCatch,
    setRodPhysicsMode:mode=>rod.setPhysicsMode?.(mode),
    draw(renderer,dusk){if(active)rod.draw(renderer,dusk)},
    cancel:()=>{if(phase!=='hooked')change('ready')},
    release:()=>{held=false;if(phase==='charge')change('ready')}
  }
}



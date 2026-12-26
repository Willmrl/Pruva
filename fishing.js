import * as T from 'three'
import {V,kit} from './mesh.js'
import {height} from './ocean.js'
import {obstacles} from './world.js'
import {surfaceAt} from './terrain.js'
import {el,toast} from './hud.js'
import {rodView} from './angler.js'
import {buildFishMesh} from './handItem.js'
import {species,createFish,portrait,rollFish} from './fish.js'
import {classifySpecies,loadFishingUiStyle,saveFishingUiStyle} from './fishingModes.js'
import {createFishingUI} from './fishingUI.js'

const {clamp,damp}=T.MathUtils
const kg=n=>n.toFixed(2).replace('.',',')+' kg'
const storageKey='pruva.catch.v1'

function recordBook(fish){
  let portraits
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
    const total=el('total'),summary=el('bag')?.querySelector('small'),list=el('species')
    if(total)total.textContent=entries.reduce((n,row)=>n+row.count,0)
    if(summary)summary.textContent='Keşfedilen türler · '+entries.filter(e=>e.count).length+' / '+species.length
    if(!list)return
    portraits??=fish.map(portrait)
    list.replaceChildren()
    entries.forEach((entry,i)=>{
      const row=document.createElement('div')
      row.className='row'
      row.textContent=species[i].name
      const best=document.createElement('span')
      best.textContent=entry.count?entry.count+' adet · '+kg(entry.best):'—'
      row.prepend(portraits[i])
      row.append(best)
      list.append(row)
    })
  }
  display()
  return (i,weight)=>{
    const row=entries[i]
    const title=!row.count?'İlk Av':weight>row.best?'Yeni Rekor!':'Yakaladın'
    row.count++
    row.best=Math.max(weight,row.best)
    try{localStorage.setItem(storageKey,JSON.stringify(entries))}catch{}
    display()
    return title
  }
}

export function setupFishing(scene,player,_keys,beep,hooks={}){
  const {onRecordCatch,onReleaseFish,onToggle,stepSound,onUiStyleChange}=hooks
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
  const lineMat=new T.LineBasicMaterial({color:0xd8fff7,transparent:true,opacity:.91})
  const line=new T.Line(rope,lineMat)
  line.frustumCulled=false
  gear.add(line)

  const rings=[0,1,2].map(()=>{
    const ring=new T.Mesh(
      new T.RingGeometry(.92,1,48).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:0xf3ffff,transparent:true,side:T.DoubleSide,depthWrite:false})
    )
    gear.add(ring)
    return ring
  })
  const spray=new T.InstancedMesh(
    new T.IcosahedronGeometry(.047),
    new T.MeshBasicMaterial({color:0xcffbff}),
    22
  )
  const drop=new T.Object3D()
  spray.frustumCulled=false
  gear.add(spray)

  function splash(seconds){
    spray.visible=seconds>=0&&seconds<.7
    if(!spray.visible)return
    for(let i=0;i<spray.count;i++){
      const a=i*2.4
      const spread=(.55+i%6*.31)*seconds
      const rise=seconds*(1.45+i%7*.32-4.9*seconds)
      drop.position.set(splashOrigin.x+Math.sin(a)*spread,splashOrigin.y+rise,splashOrigin.z+Math.cos(a)*spread)
      drop.scale.setScalar(rise>0?1-seconds:0)
      drop.scale.y*=1.65
      drop.updateMatrix()
      spray.setMatrixAt(i,drop.matrix)
    }
    spray.instanceMatrix.needsUpdate=true
  }

  const remember=recordBook(fish)

  const panel=el('fishing'),hud=el('hud'),rodLabel=el('rodLabel'),station=el('station')
  if(station)station.hidden=true
  let rootEl=el('fishingUiRoot')
  if(!rootEl){
    rootEl=document.createElement('div')
    rootEl.id='fishingUiRoot'
    rootEl.hidden=true
    const parent=panel||document.body
    parent.append(rootEl)
  }
  const ui=createFishingUI(rootEl)
  let uiStyle=loadFishingUiStyle()
  ui.setStyle(uiStyle)
  function setUiStyle(style){
    uiStyle=saveFishingUiStyle(style)
    ui.setStyle(uiStyle)
    onUiStyleChange?.(uiStyle)
    return uiStyle
  }

  const castDuration=.72,biteWindow=2.4,surgeDuration=1.35,bonusWidth=.16,bonusDuration=4.5
  const aqua=new T.Color(0xd8fff7),gold=new T.Color(0xffd36e),coral=new T.Color(0xff5c48)
  let active=false,phase='ready',age=0,held=false,title=''
  let charge=0,sweetSpotHit=false,waiting=0,nibbles=0,nibbleCount=0,nibbleDur=0
  let kind=0,weight=0,forcedSpecies=null,profile=classifySpecies(kind)
  let angle=.31,bend=0,rodTiltX=0,rodTiltY=0,rodShake=0,fightLat=0
  let splashAge=1,leaping=false,leapTimer=0
  const splashOrigin=V()
  let catchProgress=0,fightTime=0,perfectLockTime=0,perfectCatch=false
  let windowPos=0,windowSize=0,windowVel=0,bounceFeedback=0
  let fishDialPos=.5,fishDialTarget=.5,fishVel=0,behaviorTimer=0
  let inWindow=false,inBonus=false,bonusActive=false,bonusZone=0,bonusCharge=0
  let bonusCooldown=0,bonusTimer=0,surging=false,surgeTimer=0,surgeLockTime=0
  let sparkTick=0,sparkKind='',lastTick=0

  const target=V(),launch=V(),end=V(),origin=V(),forward=V(),side=V(),tip=V()
  const eye=V()
  const hookPos=V(),hookVel=V(),previousTip=V(),anchor=V(),anchorVel=V(),towardTip=V()
  const fishAxis=V(1,0,0),ropeLength=.85
  let fishMesh=null,lastCamera=null

  function resetFight(){
    catchProgress=fightTime=perfectLockTime=lastTick=0
    perfectCatch=inWindow=inBonus=bonusActive=surging=leaping=false
    bonusTimer=bonusCooldown=bonusZone=bonusCharge=surgeTimer=surgeLockTime=leapTimer=0
    windowVel=bounceFeedback=fishVel=behaviorTimer=fightLat=0
    fishDialTarget=fishDialPos=.5
    windowSize=profile.windowSize
    windowPos=(1-windowSize)/2
    rodShake=rodTiltX=rodTiltY=0
  }

  function change(next){
    phase=next
    age=0
    if(next==='ready'||next==='charge'){
      resetFight()
      charge=nibbles=nibbleCount=nibbleDur=waiting=weight=0
      sweetSpotHit=false
      title=''
    }
    if(next==='ready'||next==='lost'||next==='hooked'){
      held=surging=leaping=bonusActive=inBonus=inWindow=false
      rodShake=0
      splashAge=1
      lineMat.color.copy(aqua)
    }
    if(panel)panel.dataset.phase=phase
    if(rodLabel)rodLabel.textContent=phase==='hooked'?'Balığı bırak':active?'Oltayı kaldır':'Oltayı al'
  }

  function toggle(enabled){
    if(phase==='hooked'){
      if(enabled)return
      releaseHookedFish()
    }
    const changed=active!==enabled
    active=gear.visible=enabled
    hud?.classList.toggle('casting',enabled)
    angle=.31
    bend=0
    change('ready')
    drawHUD()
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
        if(!water&&d<4)continue
        if(!water||d<7)return false
        target.addScaledVector(forward,-1.1)
        return true
      }
      water=true
    }
    return water
  }

  function splashAtLure(volume){
    splashAge=0
    stepSound?.('splash',volume)
  }

  function spark(kind){
    sparkTick++
    sparkKind=kind
    ui.triggerSpark(kind)
  }

  function startFightFromBite(){
    resetFight()
    catchProgress=.24
    inWindow=true
    bonusCooldown=2+Math.random()*1.4
    surgeTimer=profile.surgeCooldown
    change('fight')
    splashAtLure(.83)
    beep(560,780,.12)
  }

  function input(down,state){
    if(down&&phase==='hooked'){
      toast('Önce F ile balığı kancadan bırak')
      return
    }
    if(!active||held===down)return
    if(down&&(phase==='ready'||phase==='lost')){
      if(!player.canFish)return
      change('charge')
    }else if(down&&phase==='bite'){
      startFightFromBite()
    }else if(down&&(phase==='wait'||phase==='nibble')){
      fail('Erken çektin')
      drawHUD()
      return
    }else if(!down&&phase==='charge'){
      if(!chooseSpot(state,7+charge*11)){
        change('ready')
        toast('Açık suya doğru nişan al')
        drawHUD()
        return
      }
      sweetSpotHit=charge>=.68&&charge<=.86
      if(sweetSpotHit){
        toast('Tatlı Nokta!')
        beep(720,960,.1)
        beep(1080,1440,.16,.08)
      }
      player.focusWater()
      launch.copy(tip).y-=.76
      change('cast')
      beep(820,145,.29)
    }
    held=down
    drawHUD()
  }

  function fail(message){
    title=message
    change('lost')
    beep(220,80,.32)
  }

  function movePaddle(dt){
    bounceFeedback=Math.max(0,bounceFeedback-4*dt)
    windowVel+=(held?3.95:-3.25)*dt
    windowVel*=Math.exp(-3.6*dt)
    windowPos+=windowVel*dt
    if(windowPos<=0){
      windowPos=0
      if(held){
        windowVel=0
        bounceFeedback=.25
      }else if(windowVel<-.25){
        windowVel=Math.abs(windowVel)*.44
        bounceFeedback=.8
      }else windowVel=0
    }else if(windowPos>=1-windowSize){
      windowPos=1-windowSize
      windowVel=Math.min(0,-windowVel*.2)
    }
  }

  function startLeap(volume){
    leaping=true
    leapTimer=.65
    splashAtLure(volume)
  }

  function moveFish(dt,prof){
    const {archetype,speed,agility}=prof
    const pace=speed*(surging?1.45:1)
    behaviorTimer-=dt
    if(leaping){
      leapTimer-=dt
      if(leapTimer<=0){
        leaping=false
        splashAtLure(.58)
      }
    }
    if(behaviorTimer<=0){
      if(archetype==='dart'){
        behaviorTimer=.32+Math.random()*.43
        fishDialTarget=clamp(fishDialPos+(Math.random()-.5)*1.05,.06,.94)
      }else if(archetype==='apex'){
        behaviorTimer=(.82+Math.random()*.68)/(surging?1.45:1)
        fishDialTarget=fishDialPos>.5?.05+Math.random()*.23:.95-Math.random()*.23
      }else{
        behaviorTimer=.8+Math.random()*.75
        if(archetype==='floater')fishDialTarget=.48+.47*Math.sqrt(Math.random())
        if(archetype==='sinker')fishDialTarget=.04+.48*Math.random()**2
      }
      if(!leaping&&Math.random()<prof.leapChance)startLeap(.63)
    }
    if(archetype==='smooth'){
      fishDialTarget=.5+.31*Math.sin(fightTime*speed*1.65)+.095*Math.sin(fightTime*3.6)
    }
    // A brief pass through the slice gives even fast fish a reachable lock.
    // Surges interrupt the pass, but accumulated charge survives until expiry.
    let aim=fishDialTarget
    if(bonusActive&&!surging&&bonusTimer<3.6&&bonusTimer>.42){
      aim=bonusZone+.052*Math.sin(fightTime*4)
    }else if(archetype==='floater')aim=clamp(aim+.07*Math.sin(fightTime*4),.48,.95)
    else if(archetype==='sinker')aim=clamp(aim-.06*Math.sin(fightTime*3),.04,.52)
    const limit=(archetype==='dart'?.64:archetype==='apex'?.415:.56)*pace
    const velocity=clamp((aim-fishDialPos)*agility*pace,-limit,limit)
    fishVel=damp(fishVel,velocity,agility*3,dt)
    fishDialPos=clamp(fishDialPos+fishVel*dt,.025,.975)
  }

  function startBonus(){
    bonusActive=true
    bonusCooldown=0
    bonusCharge=0
    bonusTimer=bonusDuration
    const low=profile.archetype==='floater'?.49:.09
    const high=profile.archetype==='sinker'?.51:.91
    const direction=fishDialPos<(low+high)/2?1:-1
    bonusZone=clamp(fishDialPos+direction*(.16+Math.random()*.15),low,high)
  }

  function updateBonus(dt){
    if(!bonusActive)return
    bonusTimer-=dt
    if(inBonus)bonusCharge=Math.min(1,bonusCharge+dt*.72)
    if(bonusCharge>=1){
      catchProgress+=.22
      weight*=1.15
      spark('gold')
      player.addJolt?.(.55)
      splashAtLure(.8)
      beep(660,880,.15)
      beep(990,1320,.22,.09)
      toast('Altın Dilim! +22%')
    }
    if(bonusCharge>=1||bonusTimer<=0){
      bonusActive=inBonus=false
      bonusTimer=0
      bonusCooldown=3.5+Math.random()*1.5
    }
  }

  function fightTension(dt,prof){
    fightTime+=dt
    movePaddle(dt)
    if(!bonusActive){
      bonusCooldown-=dt
      if(bonusCooldown<=0)startBonus()
    }
    if(prof.surgeCooldown&&!surging)surgeTimer-=dt
    if(prof.surgeCooldown&&!surging&&surgeTimer<=0){
      surging=true
      surgeTimer=surgeDuration
      surgeLockTime=behaviorTimer=0
      startLeap(1)
      beep(260,510,.14)
    }
    moveFish(dt,prof)
    inWindow=fishDialPos>=windowPos&&fishDialPos<=windowPos+windowSize
    inBonus=bonusActive&&inWindow&&Math.abs(fishDialPos-bonusZone)<=bonusWidth/2
    if(inWindow){
      catchProgress+=dt*(.28/Math.max(.68,prof.stamina*.26))*(inBonus?1.35:1)
      perfectLockTime+=dt
      if(fightTime-lastTick>(inBonus?.14:.22)){
        beep(inBonus?740:480,inBonus?880:540,.035)
        lastTick=fightTime
      }
    }else catchProgress-=dt*(.115+.03*Math.max(0,prof.speed-1))

    updateBonus(dt)
    if(surging){
      if(inWindow)surgeLockTime+=Math.min(dt,surgeTimer)
      surgeTimer-=dt
      if(surgeTimer<=1e-8){
        surging=false
        surgeTimer=prof.surgeCooldown
        if(surgeLockTime>=.7*surgeDuration){
          catchProgress+=.1
          spark('surge')
          player.addJolt?.(.45)
          beep(490,980,.2)
          toast('Direnç Kırıldı!')
        }
      }
    }
    rodTiltX=damp(rodTiltX,clamp(fishVel*.62,-.52,.52),6,dt)
    rodShake=damp(rodShake,surging?.96:!inWindow?.54:inBonus?.1:.22,12,dt)
    lineMat.color.lerp(surging||!inWindow?coral:inBonus?gold:aqua,1-Math.exp(-10*dt))
    catchProgress=clamp(catchProgress,0,1)
    if((age>1.2&&catchProgress<=0)||age>40)fail('Balık kurtuldu')
    else if(catchProgress>=1)winFight()
  }

  function winFight(){
    const perfectRatio=fightTime>0?perfectLockTime/fightTime:1
    perfectCatch=perfectRatio>=.88
    if(perfectCatch){
      weight*=1.10
      spark('perfect')
      beep(1046,1568,.38,.25)
    }
    hookPos.copy(end)
    hookVel.set(0,1.4,0)
    hookFish()
    beep(523,659,.15)
    beep(784,1046,.34,.15)
  }

  function hookFish(){
    title=(perfectCatch?'Kusursuz Av! · ':'')+remember(kind,weight)
    onRecordCatch?.(kind,weight)
    previousTip.copy(tip)
    fishMesh=buildFishMesh(kind,weight,true)
    gear.add(fishMesh)
    change('hooked')
    swingFish(0,0)
    drawHUD()
  }

  function swingFish(dt,t){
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
    const payload={
      id:'fish:'+kind,kind,speciesIndex:kind,weight,
      pos:hookPos.clone(),vel:hookVel.clone().clampLength(0,6),quat:fishMesh.quaternion.clone()
    }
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
    profile=classifySpecies(kind)
    resetFight()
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
        charge=Math.min(1,age/1.25)
        break
      case 'cast':
        if(age>=castDuration){
          splashAtLure(.45)
          beep(370,90,.21)
          waiting=(1.6+Math.random()*2)*(sweetSpotHit?.62:1)
          nibbleCount=Math.random()<.5?2:1
          change('wait')
        }
        break
      case 'wait':
        if(age>=waiting){
          if(!nibbles){
            kind=forcedSpecies??rollFish(charge)
            forcedSpecies=null
            profile=classifySpecies(kind)
            const {min,max}=species[kind]
            const u=Math.random()
            weight=min+(max-min)*(sweetSpotHit?Math.pow(u,.55):u)
          }
          nibbles++
          nibbleDur=.55+Math.random()*.30
          change('nibble')
          beep(460,390,.09)
        }
        break
      case 'nibble':
        if(age>=nibbleDur){
          if(nibbles<nibbleCount){
            waiting=.26+Math.random()*.25
            change('wait')
          }else{
            change('bite')
            splashAtLure(.64)
            stepSound?.('bite',.55)
            beep(830,1050,.14)
            beep(1080,1310,.19,.17)
          }
        }
        break
      case 'bite':
        if(age>=biteWindow)fail('Balık kaçtı')
        break
      case 'fight':
        fightTension(dt,profile)
        break
      case 'lost':
        if(age>2.6)change('ready')
        break
    }
  }

  function animateLine(dt,t){
    const wet=['wait','nibble','bite','fight'].includes(phase)
    const hooked=phase==='hooked'
    const preview=phase==='charge'
    end.copy(target)
    if(phase==='fight'){
      end.lerp(origin,.8*catchProgress).addScaledVector(forward,1.3*catchProgress)
      const lateral=(fishDialPos-.5)*5+.38*Math.sin(age*4)
      fightLat=damp(fightLat,lateral*(1-.56*catchProgress),6,dt)
      end.addScaledVector(side,fightLat)
    }
    end.y=height(end.x,end.z,t)+.065
    if(phase==='cast'){
      const u=Math.min(1,age/castDuration)
      end.lerpVectors(launch,end,u)
      end.y+=Math.sin(u*Math.PI)*2.25
    }
    if(phase==='ready'||phase==='lost'||preview){
      end.copy(tip).add(V(.112*Math.sin(t*2),-.76,.1*Math.cos(t*2)))
    }
    if(phase==='nibble')end.y-=.06+.04*Math.sin(age*18)
    if(phase==='bite')end.y-=.24+.10*Math.sin(age*16)
    if(phase==='fight'){
      end.y+=Math.max(0,Math.sin(age*5))*(inWindow?.10:.28)
      if(leaping)end.y+=Math.sin(leapTimer/.65*Math.PI)*(surging?1.45:1.05)
    }
    if(hooked){
      swingFish(dt,t)
      end.copy(hookPos)
    }
    bobber.scale.setScalar(wet||phase==='cast'?1:hooked?.26:.39)
    if(splashAge===0){
      splashOrigin.copy(end)
      splashOrigin.y=height(end.x,end.z,t)+.065
    }
    splash(wet?splashAge:-1)
    splashAge+=dt
    bobber.position.copy(end)
    if(hooked)bobber.position.addScaledVector(towardTip,.33)
    bobber.rotation.z=.18*Math.cos(t*4)

    const slack=hooked?0:wet&&phase!=='fight'?.32:.018
    for(let i=0;i<=32;i++){
      const u=i/32
      points.setXYZ(
        i,
        T.MathUtils.lerp(tip.x,end.x,u),
        T.MathUtils.lerp(tip.y,end.y,u)-slack*4*u*(1-u),
        T.MathUtils.lerp(tip.z,end.z,u)
      )
    }
    points.needsUpdate=true

    fish.forEach((m,i)=>{
      m.visible=i===kind&&phase==='fight'
      if(!m.visible)return
      const size=.64+Math.sqrt(weight)*.36
      m.scale.setScalar(size)
      m.position.copy(end)
      if(!leaping)m.position.y-=.13
      m.rotation.set(.27*Math.sin(t*13),-player.yaw+.32*Math.sin(t*9),.24*Math.cos(t*7),'YXZ')
    })

    rings.forEach((ring,i)=>{
      ring.visible=wet||preview
      if(!ring.visible)return
      const speedMul=phase==='wait'?.65:phase==='nibble'?1.1:1.45
      const u=(age*speedMul+i/3)%1
      ring.position.copy(preview?target:end)
      ring.position.y=height(ring.position.x,ring.position.z,t)+.092
      ring.scale.setScalar(.18+u*(preview?.85:phase==='nibble'?.62:1.08))
      ring.material.opacity=(1-u)*(phase==='nibble'?.75:1)
      ring.material.color.set(preview?0xffcf53:0xebffff)
    })
  }

  function drawHUD(){
    if(!active){ui.hide();return}
    ui.update({
      phase,age,charge,uiStyle,title,fishName:species[kind].name,weight,
      catchProgress,fishDialPos,fishVel,windowPos,windowSize,bounceFeedback,
      inWindow,lostLock:phase==='fight'&&!inWindow,inBonus,bonusActive,
      bonusZone,bonusWidth,bonusCharge,surging,sparkTick,sparkKind
    })
  }

  function addMouseDelta(dx,dy){
    if(!active)return
    rodTiltX=clamp(rodTiltX+dx*.0045,-1,1)
    rodTiltY=clamp(rodTiltY-dy*.0045,-1,1)
  }

  function update(dt,t,state,camera,inertia){
    lastCamera=camera
    if(!active)return
    if(player.wet||!player.active){toggle(false);return}
    if(['cast','wait','nibble','bite','fight'].includes(phase)&&Math.hypot(camera.position.x-target.x,camera.position.z-target.z)>28){
      fail('Misina menzili aşıldı')
    }
    eye.copy(camera.position)
    if(phase!=='fight')rodTiltX=damp(rodTiltX,0,6,dt)
    rodTiltY=damp(rodTiltY,0,6,dt)
    updatePhase(dt)

    const tension=surging?.92:!inWindow?.7:.3+Math.abs(fishVel)*.28
    let pitch=.31
    if(phase==='charge')pitch=.38+charge*.46
    if(phase==='cast')pitch=.12+age*.17
    if(phase==='fight')pitch=.45+tension*.4
    if(phase==='hooked')pitch=.53
    angle=damp(angle,pitch,phase==='cast'?21:9,dt)
    bend=damp(bend,phase==='fight'?tension*.91+.18:phase==='hooked'?.36:.075,9,dt)
    tip.copy(rod.pose(dt,t,camera,player.stride,angle,bend,phase==='fight'&&held,inertia,{
      tiltX:rodTiltX,tiltY:rodTiltY,shake:rodShake
    }))
    if(phase==='charge')chooseSpot(state,7+charge*11)
    animateLine(dt,t)
    drawHUD()
  }

  function getDebugState(){
    return {
      active,phase,age,held,uiStyle,gaugeVisible:ui.isVisible(),
      charge,sweetSpotHit,waiting,nibbles,nibbleCount,nibbleDur,biteWindow,
      speciesIndex:kind,fishName:species[kind].name,weight,title,...profile,
      fightTime,catchProgress,perfectLockTime,perfectRatio:fightTime?perfectLockTime/fightTime:1,perfectCatch,
      fishDialPos,fishDialTarget,fishVel,behaviorTimer,windowPos,windowVel,bounceFeedback,
      inWindow,lostLock:phase==='fight'&&!inWindow,inBonus,bonusActive,bonusZone,bonusWidth,
      bonusCharge,bonusTimer,bonusCooldown,surging,surgeTimer,surgeLockTime,leaping,
      sparkTick,sparkKind,bend,rodTiltX,rodTiltY,rodShake,lineColor:lineMat.color.getHex(),
      lineEnd:{x:end.x,y:end.y,z:end.z}
    }
  }

  return {
    get active(){return active},
    get phase(){return phase},
    get hasHookedFish(){return phase==='hooked'},
    get locked(){return active&&!['ready','lost','hooked'].includes(phase)},
    get movementLocked(){return active&&(phase==='bite'||phase==='fight')},
    get aiming(){return phase==='charge'},
    get uiStyle(){return uiStyle},
    setUiStyle,toggle,input,update,releaseHookedFish,debugCatch,
    setRodPhysicsMode:m=>rod.setPhysicsMode?.(m),
    addMouseDelta,
    draw(renderer,dusk){if(active)rod.draw(renderer,dusk)},
    cancel:()=>{if(phase!=='hooked'){change('ready');drawHUD()}},
    release:()=>{held=false;if(phase==='charge'){change('ready');drawHUD()}},
    getDebugState,
    forceNextSpecies:idx=>{forcedSpecies=Number.isInteger(idx)?clamp(idx,0,species.length-1):null}
  }
}

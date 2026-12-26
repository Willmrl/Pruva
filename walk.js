import {shipFloor,deckArea,sheltered} from './shipDeck.js'
import * as T from 'three'
import {V} from './mesh.js'
import {service,trade} from './market.js'
import {nearbyDoor,toggleDoor} from './doors.js'
import {seaBounds} from './world.js'
import {height} from './ocean.js'
import {surfaceAt,surfaceInfo,terrainSlope,blocked,resolveSolids,cameraOccluded,islandAt,solidSupport,solidCeiling} from './terrain.js'
import {towers} from './town.js'
import {el,toast} from './hud.js'
import {createWalker} from './walker.js'

const {clamp,damp}=T.MathUtils
const up=V(0,1,0)

function wrapAngle(a){
  return Math.atan2(Math.sin(a),Math.cos(a))
}

export function explorer(scene,boat,state,keys,beep,stepSound,{
  isNearMiller,onTalkMiller,isNearBaker,onTalkBaker,aimBakeryItem,takeBakeryItem,
  aimWorldItem,takeWorldItem,isHooked
}={}){
  const walker=createWalker(scene)
  const placeLabel=el('place'),deckButton=el('deck'),returnLabel=el('returnLabel')
  const status=el('hud').dataset
  const feet=V()
  const reticle=el('reticle')
  let floor=1.55,product=null,bakeryItem=null,worldItem=null
  function clearTarget(){
    product=bakeryItem=worldItem=null
    boat.userData.shop?.aim(null)
    aimBakeryItem?.(null)
    aimWorldItem?.(null)
    reticle.classList.remove('target')
  }
  const shipPosition=()=>local(feet.x,feet.z)
  function atHelm(){
    const {x,z}=shipPosition()
    return floor===1.55 && z>=13.85 || floor===4.8 && z< -6.24 && Math.abs(x)<2.5
  }
  function fishingDeck(){
    return !deck||!state.spec.platform||(floor===1.55&&shipPosition().z>11.55)
  }
  let wetTime=0,dryResetTimer=0,jolt=0
  const view={x:0,z:0,yaw:0,v:0,rudder:0,boat:state}

  let active=false,deck=false,grounded=false,wet=false,wading=false
  let crouch=false,crouchBlend=0,mantle=null
  let vx=0,vz=0,vertical=0,speed=0
  let yaw=0,pitch=0,facingYaw=0,bank=0
  let stridePhase=0,swimPhase=0,lastStepIndex=0,lastSwimStroke=0
  let visualY=0,springY=0,springV=0,headRoll=0,fovBoost=0
  let tower=null,balconyAngle=0,balconyVel=0,nearTower=null
  let jumpBuffer=0,jumpHeld=false,coyote=0
  let analogX=0,analogY=0,analogSprint=false
  let surfaceKind='wood'
  let camMode=0,camBlend=0,camZoom=1,camDist=4.2
  let forceFirstPerson=false

  const discovered=new Set()
  try{
    const saved=JSON.parse(localStorage.getItem('pruva.islands.v1'))
    if(Array.isArray(saved))for(const label of saved)discovered.add(label)
  }catch{}

  function playStep(kind,intensity=1){
    if(stepSound)stepSound(kind,intensity)
    else beep(kind==='wood'?102:79,36,.054)
  }

  function local(x,z){
    const sin=Math.sin(state.yaw),cos=Math.cos(state.yaw)
    return {x:(x-state.x)*cos+(z-state.z)*sin,z:(z-state.z)*cos-(x-state.x)*sin}
  }
  function toWorld(lx,lz){
    const sin=Math.sin(state.yaw),cos=Math.cos(state.yaw)
    return {x:state.x+lx*cos-lz*sin,z:state.z+lx*sin+lz*cos}
  }
  function onStern(p){
    const deck=state.spec.platform
    if(deck)return p.z>=deck.front && p.z<=deck.end && Math.abs(p.x)<=deck.halfWidth
    return p.z>1.96 && p.z<=5.24 && Math.abs(p.x)<1.88-Math.max(0,p.z-4.26)*.54
  }
  function touchesBoat(p){
    if(state.spec.platform)return p.z>=-17.15 && p.z<17.16 &&
      Math.abs(p.x)<Math.min(4.74,.51+(p.z+17)*.97,2.25+(p.z+15)*.51,4.76-Math.max(0,p.z-10)*.06)
    return p.z>=-6.16 && p.z<5.52 && Math.abs(p.x)<Math.min(2.31,(p.z+6.8)*.89,2.34-Math.max(0,p.z-4)*.43)
  }
  function platformWidth(z){
    const {halfWidth,stairsEnd,aisle}=state.spec.platform
    return z<stairsEnd?aisle:Math.min(halfWidth,3.39+Math.min(Math.abs(z-14.4),Math.abs(z-16.32))*.57)
  }
  function occupied(p){
    if(state.spec.platform)return Math.abs(p.x)>platformWidth(p.z)
    return p.z<2.42 || Math.hypot(p.x+1.04,p.z-2.88)<.81 ||
      Math.hypot(Math.abs(p.x)-1.38,p.z-4.1)<.43
  }
  function cabinOccluded(x,y,z){
    const lp=local(x,z)
    if(state.spec.platform){
      const localY=boat.worldToLocal(V(x,y,z)).y
      return touchesBoat(lp) && (localY<1.6 || (lp.z<9.25 && localY<4.82) ||
        (lp.z<11.54 && localY>4.18 && localY<4.85) ||
        (lp.z<13.65 && Math.abs(lp.x)>3 && localY<5) ||
        (lp.z<-1.6 && lp.z>-10.48 && localY<7.45))
    }
    if(lp.z>-3.25 && lp.z<2.28 && Math.abs(lp.x)<2.02 && y>1.35 && y<5.38)return true
    if(touchesBoat(lp) && y<1.85)return true
    return false
  }
  function aboard(){
    if(state.spec.platform){
      const p=local(feet.x,feet.z)
      return Math.hypot(Math.max(0,Math.abs(p.x)-state.spec.beam/2),Math.max(0,Math.abs(p.z)-state.spec.length/2))
    }
    return Math.hypot(feet.x-state.x,feet.z-state.z)
  }
  function hullBlocks(p){
    if(state.spec.platform){
      if(!touchesBoat(p))return false
      if(p.z<state.spec.platform.front)return true
      if(p.z>=16.5&&Math.abs(p.x)<1.72&&feet.y>state.spec.deckY-.38)return false
      return feet.y<state.spec.deckY-.38 || (feet.y<2.55&&(!onStern(p)||occupied(p)))
    }
    return (p.z<2.35&&p.z>-3.2&&Math.abs(p.x)<1.94) ||
      (touchesBoat(p)&&feet.y<2.44&&(!onStern(p)||occupied(p)||feet.y<1.38))
  }

  function embark(){
    floor=state.spec.deckY
    clearTarget()
    wetTime=dryResetTimer=jolt=0
    nearTower=null
    active=deck=grounded=true
    wet=wading=crouch=false
    crouchBlend=0
    mantle=null
    tower=null
    jumpBuffer=coyote=vertical=vx=vz=speed=0
    analogX=analogY=0;analogSprint=false
    springY=springV=headRoll=balconyVel=0
    surfaceKind='wood'
    feet.set(0,state.spec.deckY,state.spec.embarkZ).applyAxisAngle(up,-state.yaw)
    feet.x+=state.x
    feet.z+=state.z
    visualY=feet.y
    yaw=facingYaw=state.yaw+(state.spec.platform?0:Math.PI)
    pitch=-.105
    keys.clear()
  }

  function getPlayerPose(){
    const p=feet.clone()
    if(deck){
      const rel=shipPosition()
      boat.localToWorld(p.set(rel.x,feet.y,rel.z))
    }
    const cp=Math.cos(pitch)
    return {x:p.x,y:p.y,z:p.z,eyeY:wet?eyePos.y:p.y+1.57-crouchBlend*.51,yaw,pitch,
      lookX:Math.sin(yaw)*cp,lookY:Math.sin(pitch),lookZ:-Math.cos(yaw)*cp}
  }
  function setFirstPerson(){
    camMode=camBlend=0
    walker.hide()
  }
  function teleportFeet(x,y,z){
    if(![x,y,z].every(Number.isFinite))return false
    embark()
    deck=grounded=false
    feet.set(x,y,z)
    visualY=y
    return true
  }
  function isInSeaZone(){
    return active&&(wet||(!deck&&!grounded&&!tower&&surfaceAt(feet.x,feet.z)<-.52))
  }
  const canTalkBaker=()=>grounded&&!deck&&!tower&&!wet&&onTalkBaker&&isNearBaker?.(feet,3.3)
  const canTalk=()=>grounded&&!tower&&!wet&&onTalkMiller&&isNearMiller?.(feet,3.2)
  function interaction(){
    if(!active)return 'Güverteye in'
    if(deck&&state.spec.platform&&product)return product+' al'
    if(bakeryItem)return bakeryItem.label||bakeryItem.name+' al'
    if(worldItem)return worldItem.label||worldItem.name+' al'
    if(deck&&state.spec.platform&&!atHelm())return ''
    if(deck)return 'Dümene dön'
    if(tower)return 'Fenerden in'
    const offer=grounded&&service(feet)
    if(offer)return offer
    const door=grounded&&!deck&&!tower?nearbyDoor(feet):null
    if(door)return door.open?'Kapıyı kapat':'Kapıyı aç'
    if(canTalkBaker())return 'Ahmet ile konuş'
    if(canTalk())return 'Konuş'
    if(nearTower)return 'Fenere çık'
    if(aboard()<state.spec.boardingRange)return 'Tekneye çık'
    return ''
  }

  function use(){
    if(!active){embark();return}
    if((deck&&product)||bakeryItem||worldItem){
      if(isHooked?.()){
        toast('Önce F ile balığı kancadan bırak')
        return 'inline'
      }
      const result=deck&&product?boat.userData.shop.take():
        bakeryItem?takeBakeryItem?.():takeWorldItem?.(worldItem.uid)
      if(result!=='blocked'){
        clearTarget()
        beep(580,920,.08)
      }
      return 'inline'
    }
    if(deck){active=deck=false;wetTime=dryResetTimer=jolt=0;walker.hide();return}
    if(grounded&&!tower&&service(feet)){toast(trade(feet));return 'inline'}
    const door=grounded&&!deck&&!tower?nearbyDoor(feet):null
    if(door){
      toggleDoor(door)
      playStep('door',1)
      return 'inline'
    }
    if(canTalkBaker()){
      onTalkBaker(getPlayerPose())
      return 'inline'
    }
    if(canTalk()){
      onTalkMiller(getPlayerPose())
      return 'inline'
    }
    if(tower){
      feet.set(tower.x,tower.y,tower.z+6.65)
      visualY=tower.y
      tower=null
      balconyVel=0
      vx=vz=speed=vertical=0
      analogX=analogY=0;analogSprint=false
      pitch=0
      grounded=false
    }else if(nearTower){
      wet=wading=false
      wetTime=dryResetTimer=0
      tower=nearTower
      balconyAngle=.16
      balconyVel=0
      mantle=null
      crouch=false
      feet.set(tower.x+.46,tower.y+22.96,tower.z+2.91)
      visualY=feet.y
      vx=vz=speed=vertical=0
      analogX=analogY=0;analogSprint=false
      yaw=facingYaw=Math.atan2(state.x-feet.x,feet.z-state.z)
      pitch=-.32
    }else if(aboard()<state.spec.boardingRange){
      embark()
    }
    keys.clear()
  }

  function look(dx,dy){
    yaw+=dx*.0029
    const minP=camMode&&!forceFirstPerson?-1.08:-1.37
    const maxP=camMode&&!forceFirstPerson?.88:1.36
    pitch=clamp(pitch-dy*.00265,minP,maxP)
  }

  function toggleCrouch(){
    if(!active||wet||tower||mantle)return
    if(crouch){
      if(blocked(feet.x,feet.z,feet.y,1.67))return
      crouch=false
    }else{
      crouch=true
      if(grounded && speed>5.5){
        // Brief tactile slide impulse when crouching out of a sprint
        const factor=1.12
        vx*=factor;vz*=factor
      }
    }
  }

  function toggleCamera(){
    if(!active)return
    if(forceFirstPerson){toast('İçeride birinci şahıs aktif');return}
    camMode=camMode?0:1
    if(camMode)pitch=clamp(pitch,-1.08,.88)
    toast(camMode?'Üçüncü şahıs':'Birinci şahıs')
  }

  function zoomCamera(delta){
    if(!active||!camMode)return
    camZoom=clamp(camZoom*Math.exp(delta*.001),.62,1.65)
  }

  // Clamp/slide inside the boat stern when standing on deck so you glide along rails and winch.
  function constrainToDeck(x,z){
    // Resolve each axis in the tilted ship's horizontal reference frame.
    // Sampling from the last floor, not eye height, keeps jumps on this level.
    if(state.spec.platform){
      const from=shipPosition(),to=local(x,z)
      const stepX=shipFloor(to.x,from.z,floor)
      const lx=stepX===null?from.x:to.x
      const stepZ=shipFloor(lx,to.z,stepX??floor)
      floor=stepZ??stepX??floor
      const lz=stepZ===null?from.z:to.z
      return {...toWorld(lx,lz),clamped:stepX===null||stepZ===null}
    }
    let p=local(x,z)
    let clamped=false
    // Keep clear of forward cabin bulkhead
    if(p.z<2.44){p.z=2.44;clamped=true}
    if(p.z>5.04){p.z=5.04;clamped=true}
    const maxX=Math.min(1.65,1.86-Math.max(0,p.z-4.26)*.54)
    if(Math.abs(p.x)>maxX){p.x=Math.sign(p.x)*maxX;clamped=true}
    // Slide smoothly around stern winch (-1.04, 2.88, r=0.81)
    const wx=p.x+1.04,wz=p.z-2.88,wd=Math.hypot(wx,wz)
    if(wd<.82){
      const s=.825/Math.max(.001,wd)
      p.x=-1.04+wx*s;p.z=2.88+wz*s
      clamped=true
    }
    // Slide around stern bollards (±1.38, 4.1, r=0.43)
    for(const side of [-1,1]){
      const bx=p.x-side*1.38,bz=p.z-4.1,bd=Math.hypot(bx,bz)
      if(bd<.44){
        const s=.445/Math.max(.001,bd)
        p.x=side*1.38+bx*s;p.z=4.1+bz*s
        clamped=true
      }
    }
    if(!clamped)return {x,z,clamped:false}
    const w=toWorld(p.x,p.z)
    return {x:w.x,z:w.z,clamped:true}
  }

  // Try climbing/vaulting onto a nearby pier, crate, shore ledge, or boat stern.
  function tryMantle(dirX,dirZ,t){
    if(deck&&state.spec.platform)return false
    const len=Math.hypot(dirX,dirZ)
    const dx=len>.1?dirX/len:Math.sin(yaw)
    const dz=len>.1?dirZ/len:-Math.cos(yaw)
    const baseY=wet?height(feet.x,feet.z,t):feet.y
    const minRise=wet?.28:.42
    const maxRise=wet?2.05:1.58

    for(const dist of [.62,.95,1.28]){
      const tx=feet.x+dx*dist
      const tz=feet.z+dz*dist
      if(Math.hypot(tx-seaBounds.x,tz-seaBounds.z)>seaBounds.radius+12)continue
      const p=local(tx,tz)
      const ontoDeck=onStern(p)&&!occupied(p)
      const info=surfaceInfo(tx,tz)
      const support=ontoDeck?null:solidSupport(tx,tz,baseY,maxRise,false)
      const ledge=support&&!support.steep&&support.y>info.y
      const topY=ontoDeck?state.spec.deckY:ledge?support.y:info.y
      const rise=topY-baseY
      if(rise<minRise || rise>maxRise)continue
      if(!ontoDeck && blocked(tx,tz,topY,1.55))continue
      if(!ontoDeck && !ledge && !info.platform){
        const sl=terrainSlope(tx,tz)
        if(sl.ny<.62)continue
      }
      // Make sure intermediate headroom isn't blocked by a solid wall above the ledge
      const midX=(feet.x+tx)*.5,midZ=(feet.z+tz)*.5
      if(!ontoDeck && blocked(midX,midZ,topY+.25,1.2))continue

      mantle={
        t:0,
        dur:wet?.36:.28,
        fromX:feet.x,fromY:wet?baseY-.5:feet.y,fromZ:feet.z,
        toX:tx,toY:topY,toZ:tz,
        toDeck:ontoDeck,
        kind:ontoDeck?'wood':ledge?support.kind:info.kind
      }
      wet=wading=crouch=grounded=false
      deck=false
      vx=vz=speed=vertical=0
      analogX=analogY=0;analogSprint=false
      jumpBuffer=coyote=0
      playStep('mantle',1)
      return true
    }
    return false
  }

  function step(dt,t,locked){
    const input=k=>Number(keys.has(k))
    const bodyHeight=1.67-crouchBlend*.52

    // Lighthouse balcony orbital movement with smooth acceleration
    if(tower){
      const turnInput=locked?0:clamp((input('KeyA')-input('KeyD'))-analogX,-1,1)
      const running=(keys.has('ShiftLeft')||keys.has('ShiftRight')||analogSprint)&&!locked
      const targetVel=turnInput*(running?1.25:.84)
      balconyVel=damp(balconyVel,targetVel,turnInput?11:14,dt)
      const delta=balconyVel*dt
      balconyAngle+=delta
      yaw-=delta
      facingYaw=yaw+(balconyVel>0?-Math.PI/2:balconyVel<0?Math.PI/2:0)
      feet.x=tower.x+2.96*Math.sin(balconyAngle)
      feet.z=tower.z+2.96*Math.cos(balconyAngle)
      speed=Math.abs(balconyVel)*2.96
      stridePhase+=speed*dt*2.45
      visualY=feet.y
      surfaceKind='stone'
      return
    }

    // Active ledge mantle animation
    if(mantle){
      mantle.t+=dt
      const u=clamp(mantle.t/mantle.dur,0,1)
      const ease=1-(1-u)**3
      const lift=Math.sin(u*Math.PI)*.22
      feet.x=T.MathUtils.lerp(mantle.fromX,mantle.toX,ease)
      feet.z=T.MathUtils.lerp(mantle.fromZ,mantle.toZ,ease)
      feet.y=T.MathUtils.lerp(mantle.fromY,mantle.toY,Math.pow(u,.65))+lift
      visualY=damp(visualY,feet.y,28,dt)
      if(u>=1){
        feet.set(mantle.toX,mantle.toY,mantle.toZ)
        grounded=true
        deck=mantle.toDeck
        if(deck)floor=state.spec.deckY
        surfaceKind=mantle.kind
        vertical=0
        springV-=1.15
        playStep(surfaceKind,.55)
        mantle=null
      }
      return
    }

    const keyF=input('KeyW')-input('KeyS')
    const keyR=input('KeyD')-input('KeyA')
    const forward=locked?0:clamp(keyF+analogY,-1,1)
    const right=locked?0:clamp(keyR+analogX,-1,1)
    const rawMag=Math.hypot(forward,right)
    const inputMag=Math.min(1,rawMag)
    const hasInput=inputMag>.01
    const running=(keys.has('ShiftLeft')||keys.has('ShiftRight')||analogSprint)&&!locked

    // Sprinting auto-stands if headroom allows
    if(running && hasInput && crouch && !blocked(feet.x,feet.z,feet.y,1.67)){
      crouch=false
    }
    crouchBlend=damp(crouchBlend,crouch&&!wet?1:0,14,dt)

    // World wish direction from camera yaw
    const inputLen=rawMag||1
    const wishX=hasInput?(forward*Math.sin(yaw)+right*Math.cos(yaw))/inputLen:0
    const wishZ=hasInput?(-forward*Math.cos(yaw)+right*Math.sin(yaw))/inputLen:0

    // Coyote time & jump buffering
    if(grounded)coyote=.135
    else coyote=Math.max(0,coyote-dt)

    if(jumpBuffer>0 && !locked){
      // Check mantle first when swimming or airborne/facing a climbable edge
      const triedMantle=(wet || (!grounded && vertical>-5.5)) && tryMantle(wishX,wishZ,t)
      if(triedMantle)return

      if(coyote>0 || wet){
        const wasWet=wet
        const wasDeck=deck
        if(crouch && !blocked(feet.x,feet.z,feet.y,1.67))crouch=false
        jumpBuffer=coyote=0
        grounded=wet=wading=false
        deck=wasDeck&&!!state.spec.platform
        vertical=wasWet?7.75:(running?7.15:6.75)
        // Give crisp takeoff velocity (makes boat-to-pier hops effortless even from standing!)
        if(hasInput){
          const minHop=wasDeck?4.55:wasWet?4.2:4.1
          const curDot=vx*wishX+vz*wishZ
          if(curDot<minHop){
            vx+=wishX*(minHop-curDot)
            vz+=wishZ*(minHop-curDot)
          }else if(running && !wasWet){
            vx*=1.05;vz*=1.05
          }
        }
        springV-=1.6
        playStep(wasWet?'splash':'jump',1)
        if(wasWet)walker.emitSplash?.(feet.x,feet.z,.95)
      }
    }
    if(jumpBuffer>0)jumpBuffer=Math.max(0,jumpBuffer-dt)

    // Mid-air forward+Space auto-mantle onto ledges when rising/peaking near them
    if(!grounded && !wet && !locked && jumpHeld && hasInput && vertical>-3.5 && vertical<4.2){
      if(tryMantle(wishX,wishZ,t))return
    }

    // Target speed & slope modulation
    const curInfo=surfaceInfo(feet.x,feet.z)
    let slopeFactor=1
    let slope=null
    if(grounded && !deck && !curInfo.platform && curInfo.y>-5 && Math.abs(feet.y-curInfo.y)<.25){
      slope=terrainSlope(feet.x,feet.z)
      if(hasInput){
        const uphill=wishX*slope.gx+wishZ*slope.gz
        slopeFactor=clamp(1-uphill*.32,.72,1.09)
      }
    }

    let targetSpeed=running?8.15:4.75
    if(crouch)targetSpeed=2.45
    else if(deck && grounded)targetSpeed=running?4.4:3.1
    else if(wet){
      const strokeBoost=1+.13*Math.sin(swimPhase)
      targetSpeed=(running?5.25:3.55)*strokeBoost
    }else if(wading && grounded){
      targetSpeed*=clamp(1+feet.y*.58,.65,.94)
    }
    targetSpeed*=slopeFactor
    if(hasInput&&!keyF&&!keyR)targetSpeed*=clamp(inputMag,.25,1)

    // 2D horizontal velocity integration (ground vs air vs water)
    if(wet){
      if(hasInput){
        vx=damp(vx,wishX*targetSpeed,9.5,dt)
        vz=damp(vz,wishZ*targetSpeed,9.5,dt)
      }else{
        vx=damp(vx,0,4.2,dt)
        vz=damp(vz,0,4.2,dt)
      }
    }else if(grounded){
      if(hasInput){
        const curSpd=Math.hypot(vx,vz)
        const opposing=curSpd>.4 && (vx*wishX+vz*wishZ)/curSpd<-.15
        const accel=opposing?36:running?20:26
        vx=damp(vx,wishX*targetSpeed,accel,dt)
        vz=damp(vz,wishZ*targetSpeed,accel,dt)
      }else{
        const friction=surfaceKind==='sand'?14:surfaceKind==='grass'?16:21
        vx=damp(vx,0,friction,dt)
        vz=damp(vz,0,friction,dt)
        if(Math.hypot(vx,vz)<.025){vx=0;vz=0}
      }
      // Gentle downhill slide on ultra-steep natural cliffs (>55 deg)
      if(slope && slope.ny<.56){
        vx+=slope.nx*12*dt
        vz+=slope.nz*12*dt
      }
    }else{
      // Airborne momentum conservation + subtle air steering
      vx=damp(vx,0,.55,dt)
      vz=damp(vz,0,.55,dt)
      if(hasInput){
        const airLimit=Math.max(5.2,Math.hypot(vx,vz))
        vx+=wishX*12.5*dt
        vz+=wishZ*12.5*dt
        const newSpd=Math.hypot(vx,vz)
        if(newSpd>airLimit){
          vx*=airLimit/newSpd
          vz*=airLimit/newSpd
        }
      }
    }

    // Attempt horizontal displacement with smooth solid sliding & boat handling
    const oldX=feet.x, oldZ=feet.z
    let nx=oldX+vx*dt, nz=oldZ+vz*dt

    // Keep within navigable sea boundary
    const bdx=nx-seaBounds.x,bdz=nz-seaBounds.z,br=Math.hypot(bdx,bdz)
    if(br>seaBounds.radius+14){
      const k=(seaBounds.radius+14)/br
      nx=seaBounds.x+bdx*k;nz=seaBounds.z+bdz*k
    }

    // The gap between the stern rails remains a jump-off point.
    if(deck && state.spec.platform && !grounded){
      const next=local(nx,nz)
      if(next.z>16.65 && Math.abs(next.x)<1.64)deck=false
    }
    if(deck && (grounded||state.spec.platform)){
      // Smooth local-space clamping along stern rail, cabin, winch, and bollards
      const d=constrainToDeck(nx,nz)
      nx=d.x;nz=d.z
      if(d.clamped){
        // Project velocity onto remaining slide direction
        const mx=nx-oldX,mz=nz-oldZ
        const mlen=Math.hypot(mx,mz)
        if(mlen>1e-5){
          const tx=mx/mlen,tz=mz/mlen
          const proj=vx*tx+vz*tz
          vx=tx*proj;vz=tz*proj
        }else{vx*=.5;vz*=.5}
      }
    }else{
      // Check boat hull collision when off-deck
      const p=local(nx,nz)
      if(hullBlocks(p)){
        // Try sliding on each axis independently around the hull
        const px=local(nx,oldZ)
        const blockX=hullBlocks(px)
        const pz=local(oldX,nz)
        const blockZ=hullBlocks(pz)
        if(blockX){nx=oldX;vx=0}
        if(blockZ){nz=oldZ;vz=0}
      }

      // Smooth circle/AABB depenetration from buildings, trees, posts, crates, rocks
      const res=resolveSolids(nx,nz,feet.y,bodyHeight,grounded?.14:.02)
      nx=res.x;nz=res.z
      if(res.hit){
        const dot=vx*res.nx+vz*res.nz
        if(dot<0){
          vx-=dot*res.nx
          vz-=dot*res.nz
        }
      }

      // Step height & ledge validation
      const nextInfo=surfaceInfo(nx,nz)
      const stepAllowance=wet?.65:grounded?.44:.32
      const nextP=local(nx,nz)
      const ontoStern=onStern(nextP)&&!occupied(nextP)&&feet.y>state.spec.deckY-.446
      if(!ontoStern && nextInfo.y>feet.y+stepAllowance){
        // Try single-axis slide along ledge/wall
        const ix=surfaceInfo(nx,oldZ), iz=surfaceInfo(oldX,nz)
        const okX=ix.y<=feet.y+stepAllowance && !blocked(nx,oldZ,feet.y,bodyHeight)
        const okZ=iz.y<=feet.y+stepAllowance && !blocked(oldX,nz,feet.y,bodyHeight)
        if(okX && !okZ){nz=oldZ;vz=0}
        else if(okZ && !okX){nx=oldX;vx=0}
        else{nx=oldX;nz=oldZ;vx=0;vz=0}
      }else if(!ontoStern && grounded && !nextInfo.platform && nextInfo.y>feet.y+.03){
        // Prevent walking straight up vertical natural cliff faces
        const nSlope=terrainSlope(nx,nz)
        if(nSlope.ny<.55){
          nx=oldX;nz=oldZ
          const dot=vx*nSlope.nx+vz*nSlope.nz
          if(dot<0){vx-=dot*nSlope.nx;vz-=dot*nSlope.nz}
        }
      }

      if(grounded && !ontoStern){
        const nextTree=solidSupport(nx,nz,feet.y,stepAllowance,false)
        if(nextTree.y>feet.y+.005 && nextTree.steep){
          const mdx=nx-oldX,mdz=nz-oldZ
          const mdot=mdx*nextTree.nx+mdz*nextTree.nz
          if(mdot<0){
            const sx=nx-mdot*nextTree.nx,sz=nz-mdot*nextTree.nz
            const sres=resolveSolids(sx,sz,feet.y,bodyHeight,.14)
            const stree=solidSupport(sres.x,sres.z,feet.y,stepAllowance,false)
            if(!(stree.y>feet.y+.005 && stree.steep)){
              nx=sres.x;nz=sres.z
            }else{
              nx=oldX;nz=oldZ
            }
          }else{
            nx=oldX;nz=oldZ
          }
          const vdot=vx*nextTree.nx+vz*nextTree.nz
          if(vdot<0){vx-=vdot*nextTree.nx;vz-=vdot*nextTree.nz}
        }
      }

      // Crouch edge-safety: never accidentally slip off piers, cliffs, or terraces while crouched
      if(crouch && grounded && !wet){
        const supportH=(x,z)=>Math.max(surfaceAt(x,z),solidSupport(x,z,feet.y,.34,true).y)
        const edgeH=ontoStern?state.spec.deckY:supportH(nx,nz)
        if(feet.y-edgeH>.65){
          const ex=supportH(nx,oldZ), ez=supportH(oldX,nz)
          if(feet.y-ex<=.65){nz=oldZ;vz=0}
          else if(feet.y-ez<=.65){nx=oldX;vx=0}
          else{nx=oldX;nz=oldZ;vx=0;vz=0}
        }
      }
    }

    feet.x=nx;feet.z=nz

    // Vertical physics, grounding, wading & buoyant swimming
    const prevY=feet.y
    const p=local(feet.x,feet.z)
    const ship=deck&&!!state.spec.platform
    const aboveDeck=ship||onStern(p)&&!occupied(p)&&feet.y>state.spec.deckY-.486
    const info=surfaceInfo(feet.x,feet.z)
    const treeSup=aboveDeck?{y:-Infinity,kind:''}:
      grounded?solidSupport(feet.x,feet.z,prevY,.34,true):
      vertical<=0?solidSupport(feet.x,feet.z,prevY,.04,false):{y:-Infinity,kind:''}
    const onTree=!aboveDeck && treeSup.y>info.y
    const baseGround=ship?floor:aboveDeck?state.spec.deckY:info.y
    const ground=onTree?treeSup.y:baseGround
    const waveY=height(feet.x,feet.z,t)

    const prevVert=vertical
    const deepWater=!aboveDeck && ground<-.52
    const enteringSwim=deepWater && ((wet && feet.y<=waveY+.18) || (!wet && feet.y<=.02 && vertical<=0))
    const leavingSwim=wet && !deepWater && ground>-.48

    if(enteringSwim && !leavingSwim){
      if(!wet){
        walker.emitSplash?.(feet.x,feet.z,clamp(Math.abs(prevVert)/4.5,.75,1.85))
        playStep('splash',clamp(Math.abs(vertical)/7,.4,1))
        crouch=false
      }
      wet=true
      wading=false
      grounded=deck=false
      vertical=0
      feet.y=damp(feet.y,waveY-.62,8,dt)
      surfaceKind='swim'
    }else{
      const wasGrounded=grounded
      wet=false
      // Variable jump height: heavier gravity when releasing Space mid-ascent
      const gravity=(!grounded && vertical>1.6 && !jumpHeld)?32:18.4
      vertical-=gravity*dt
      feet.y+=vertical*dt

      if(vertical>0){
        const ceilY=ship?(floor===1.55&&p.z<11.5?4.16:floor===4.8&&p.z< -1.3?7.16:Infinity)
          :solidCeiling(feet.x,feet.z,prevY,feet.y,bodyHeight)
        if(ceilY<Infinity){
          feet.y=Math.min(feet.y,ceilY-bodyHeight)
          vertical=0
        }
      }

      const snapTol=grounded?.34:0
      const hitGround=onTree
        ?(vertical<=0 && (feet.y<=ground || (grounded && feet.y-ground<snapTol)))
        :(feet.y<=baseGround || (grounded && vertical<=0 && feet.y-baseGround<snapTol))
      if(hitGround){
        feet.y=ground
        grounded=true
        deck=!!aboveDeck
        if(deck&&!ship)floor=state.spec.deckY
        wading=!aboveDeck && !onTree && baseGround<=.04 && baseGround>=-.52
        surfaceKind=aboveDeck?'wood':onTree?treeSup.kind:wading?'wade':info.kind
        if(!wasGrounded&&wading&&prevVert<-1.8){
          walker.emitSplash?.(feet.x,feet.z,clamp(Math.abs(prevVert)/7,.35,.95))
        }
        if(!wasGrounded && prevVert<-2.4){
          const impact=clamp(Math.abs(prevVert)/10,.25,1)
          springV-=clamp(Math.abs(prevVert)*.38,.55,3.4)
          playStep(wading?'wade':'land',impact)
        }
        vertical=0
      }else{
        grounded=wading=false
        if(!ship)deck=false
      }
    }

    // Smooth visual height (eliminates stair-stepping camera pops) and landing spring
    visualY=damp(visualY,feet.y,grounded?20:36,dt)
    if(Math.abs(visualY-feet.y)>.55)visualY=feet.y+Math.sign(visualY-feet.y)*.55
    springV+=(-115*springY-17*springV)*dt
    springY=clamp(springY+springV*dt,-.22,.08)

    // Stride / swim phase & facing angle
    speed=Math.hypot(vx,vz)
    if(wet){
      swimPhase+=dt*(2.3+speed*.88)
    }else if(grounded){
      const freq=crouch?2.85:speed>5.2?2.12:2.45
      stridePhase+=speed*dt*freq
    }

    // Smoothly turn character body toward velocity in 3rd-person; follow look in 1st-person
    if(camBlend>.1){
      if(speed>.25){
        const moveYaw=Math.atan2(vx,-vz)
        const diff=wrapAngle(moveYaw-facingYaw)
        facingYaw+=diff*(1-Math.exp(-12*dt))
        bank=damp(bank,clamp(-diff*.55,-.25,.25),10,dt)
      }else{
        bank=damp(bank,0,10,dt)
      }
    }else{
      facingYaw=yaw
      bank=damp(bank,0,12,dt)
    }
  }

  const eyePos=V(), pivotPos=V(), lookDir=V(), camPos=V(), lookAtPos=V()

  function update(dt,t,camera,locked,fishingActive=false,env){
    forceFirstPerson=fishingActive
    const n=Math.max(1,Math.ceil(dt*90))
    const stepDt=dt/n
    for(let i=0;i<n;i++){
      step(stepDt,t,locked)
      if(isInSeaZone()){
        wetTime+=stepDt
        dryResetTimer=0
      }else{
        dryResetTimer+=stepDt
        if(dryResetTimer>=.65)wetTime=0
      }
    }

    // Footstep & swim stroke audio cadence
    if(grounded && !mantle && speed>.75){
      const idx=Math.floor(stridePhase/Math.PI)
      if(idx!==lastStepIndex){
        lastStepIndex=idx
        const intensity=crouch?.35:clamp(speed/6.5,.45,1)
        playStep(surfaceKind,intensity)
        if(wading&&speed>.8)walker.emitSplash?.(feet.x,feet.z,.32)
      }
    }else if(tower && speed>.4){
      const idx=Math.floor(stridePhase/Math.PI)
      if(idx!==lastStepIndex){
        lastStepIndex=idx
        playStep('stone',.55)
      }
    }else if(wet && speed>.85){
      const idx=Math.floor(swimPhase/Math.PI)
      if(idx!==lastSwimStroke){
        lastSwimStroke=idx
        playStep('swim',clamp(speed/5,.4,.95))
        walker.emitSplash?.(feet.x,feet.z,clamp(.32+speed*.06,.35,.7))
      }
    }

    // Compute live deck heave & wave elevation
    const rel=local(feet.x,feet.z)
    const onboard=deck&&!!state.spec.platform
    const aboardPoint=deck?boat.localToWorld(V(rel.x,visualY,rel.z)):null
    const deckRise=deck?aboardPoint.y-visualY:0
    // Keep the reticle aligned to the shelf in tight spaces. Restore the
    // selected follow camera as soon as the player is back in the open.
    const inside=onboard&&sheltered({x:rel.x,y:floor+.1,z:rel.z})
    forceFirstPerson=fishingActive||inside
    if(inside)camBlend=0
    const waveY=height(feet.x,feet.z,t)
    const effectiveThirdPerson=camMode && !forceFirstPerson ? 1 : 0
    camBlend=damp(camBlend,effectiveThirdPerson,11,dt)

    const moveWeight=(grounded && !locked && !mantle)?clamp(speed/4.8,0,1.25):0
    const runRatio=clamp((speed-4.8)/3.3,0,1)
    const rightX=Math.cos(yaw), rightZ=Math.sin(yaw)
    const strafeVel=vx*rightX+vz*rightZ

    // Subtle figure-8 head-bob, idle breathing, and strafe roll for 1st-person presence
    const bobY=wet
      ? Math.sin(swimPhase)*.045*clamp(speed/3.5,0,1)
      : Math.sin(stridePhase*2)*(.022+runRatio*.02)*Math.min(1,moveWeight)+Math.sin(t*1.9)*.007*(1-Math.min(1,moveWeight))
    const bobX=wet
      ? Math.cos(swimPhase)*.032*clamp(speed/3.5,0,1)
      : Math.sin(stridePhase)*(.015+runRatio*.011)*Math.min(1,moveWeight)
    const targetRoll=locked?0:(-strafeVel*.0042-Math.sin(stridePhase)*.0045*Math.min(1,moveWeight))
    headRoll=damp(headRoll,clamp(targetRoll,-.028,.028),10,dt)

    // Dynamic FOV (expands subtly when sprinting, tightens slightly when crouching)
    const targetFovBoost=fishingActive?0:(runRatio*4.2-crouchBlend*2.2)
    fovBoost=damp(fovBoost,targetFovBoost,7,dt)
    const desiredFov=72+fovBoost
    if(Math.abs(camera.fov-desiredFov)>.03){
      camera.fov=desiredFov
      camera.updateProjectionMatrix()
    }

    // First-person eye position
    const standEye=1.57-crouchBlend*.51
    const fpY=wet?(waveY+.58+bobY):(visualY+standEye+deckRise+springY+bobY)
    eyePos.set(feet.x+rightX*bobX,fpY,feet.z+rightZ*bobX)

    if(onboard){
      const side=yaw-state.yaw
      boat.localToWorld(eyePos.set(rel.x+Math.cos(side)*bobX,fpY-deckRise,rel.z+Math.sin(side)*bobX))
    }
    // Third-person camera boom with smooth terrain & solid collision avoidance
    if(camBlend>.005){
      const tpPitch=wet?clamp(pitch,-1.05,.22):clamp(pitch,-1.08,.88)
      const pivotY=wet?(waveY+.72):(visualY+1.36-crouchBlend*.34+deckRise+springY*.5)
      const shoulder=tower||wet?0:.24
      pivotPos.set(feet.x+rightX*shoulder,pivotY,feet.z+rightZ*shoulder)

      // Look direction matching camera.rotation.set(pitch, -yaw, 0, 'YXZ')
      const cp=Math.cos(tpPitch), sp=Math.sin(tpPitch)
      lookDir.set(Math.sin(yaw)*cp,sp,-Math.cos(yaw)*cp)

      const desiredDist=(tower?5.4:deck?2.9:wet?4.35:(4.15+runRatio*.45))*camZoom
      let safeDist=desiredDist
      const steps=20
      for(let i=1;i<=steps;i++){
        const d=desiredDist*i/steps
        const px=pivotPos.x-lookDir.x*d
        const py=Math.max(pivotPos.y-lookDir.y*d,height(px,pivotPos.z-lookDir.z*d,t)+.45)
        const pz=pivotPos.z-lookDir.z*d
        if(cabinOccluded(px,py,pz) || cameraOccluded(px,py,pz)){
          safeDist=Math.max(.72,d-.34)
          break
        }
      }
      camDist=damp(camDist,safeDist,safeDist<camDist?34:9,dt)
      const cx=pivotPos.x-lookDir.x*camDist
      const cz=pivotPos.z-lookDir.z*camDist
      const cy=Math.max(pivotPos.y-lookDir.y*camDist,height(cx,cz,t)+.48)
      camPos.set(cx,cy,cz)
      camera.position.lerpVectors(eyePos,camPos,camBlend)
      lookAtPos.copy(pivotPos).addScaledVector(lookDir,wet?8:14)
      if(wet)lookAtPos.y=waveY+.25+sp*6
      if(camBlend>.99){
        camera.lookAt(lookAtPos)
      }else{
        camera.rotation.set(pitch,-yaw,headRoll*(1-camBlend),'YXZ')
      }
    }else{
      camera.position.copy(eyePos)
      camera.rotation.set(pitch,-yaw,headRoll,'YXZ')
    }
    if(inside){
      // Keep a shelf target steady as the vessel rolls.
      camera.rotation.set(pitch,state.yaw-yaw,headRoll,'YXZ')
      camera.quaternion.premultiply(boat.quaternion)
    }
    if(jolt>0){
      camera.rotateX(-.064*jolt)
      camera.rotateZ(.046*jolt)
      camera.position.y+=.066*jolt
      jolt*=Math.exp(-11*dt)
      if(jolt<.001)jolt=0
    }
    camera.updateMatrixWorld()

    // Update articulated 3D sailor character & water ripples
    const rigY=wet?(waveY-.48):(visualY+deckRise)
    const sprinting=keys.has('ShiftLeft')||keys.has('ShiftRight')
    walker.update(dt,t,{
      visible:active && camBlend>.34,
      x:aboardPoint?.x??feet.x,y:rigY,z:aboardPoint?.z??feet.z,
      facingYaw,lookYaw:yaw,lookPitch:pitch,
      speed,maxSpeed:sprinting?8.15:4.75,
      stride:stridePhase,swimPhase,
      grounded:grounded&&!tower,wet,wading,
      crouchBlend,
      mantleProgress:mantle?clamp(mantle.t/mantle.dur,0,1):0,
      bank,
      squash:clamp(-springY*5,0,1),
      vertical,waveY,onTower:!!tower,env
    })

    // Sync compass/minimap state & island discovery
    view.deck=deck;view.x=feet.x;view.z=feet.z;view.yaw=yaw
    nearTower=towers.find(a=>Math.abs(a.y-feet.y)<2 && Math.hypot(a.x-feet.x,a.z-feet.z)<7.8)
    const near=islandAt(feet.x,feet.z)
    const island=near.island
    const nearest=island.name||'Küçük Ada'
    if(grounded&&!deck&&!wet&&near.distance<0 && !discovered.has(island.name)&&island.name){
      discovered.add(island.name)
      toast('Keşfedildi · '+island.name)
      try{localStorage.setItem('pruva.islands.v1',JSON.stringify([...discovered]))}catch{}
    }

    // Update HUD labels & semantic state attributes
    product=boat.userData.shop?.aim(onboard&&floor===1.55&&rel.z<9&&grounded?camera:null)
    const canAim=active&&!tower&&!product
    bakeryItem=aimBakeryItem?.(canAim&&!wet?camera:null)??null
    worldItem=aimWorldItem?.(canAim&&!bakeryItem?camera:null)??null
    reticle.classList.toggle('target',!!(product||bakeryItem||worldItem))
    const place=onboard?deckArea(rel.x,rel.z,floor):deck?'Kıç güvertesi':tower?'Fener balkonu':wet?'Yüzme':wading?nearest+' · Sığ su':nearest
    const range=Math.round(aboard())
    const title=deck?place:place+' · Tekne '+range+' m'
    if(placeLabel.textContent!==title)placeLabel.textContent=title
    const action=interaction()
    if(deckButton.hidden!==!action)deckButton.hidden=!action
    if(returnLabel.textContent!==action)returnLabel.textContent=action
    const location=deck?'deck':tower?'tower':wet?'sea':grounded?'land':'air'
    const cameraMode=effectiveThirdPerson?'tp':'fp'
    const posture=mantle?'mantle':tower?'tower':wet?'swim':!grounded?'air':crouch?'crouch':speed>5.2?'sprint':speed>.4?'walk':'idle'
    if(status.location!==location)status.location=location
    if(status.camera!==cameraMode)status.camera=cameraMode
    if(status.surface!==surfaceKind)status.surface=surfaceKind
    if(status.posture!==posture)status.posture=posture
  }

  return {
    get active(){return active},
    get inTower(){return !!tower},
    get canFish(){return active&&grounded&&!wet&&!tower&&!mantle&&fishingDeck()},
    get fishingDeck(){return fishingDeck()},
    get wet(){return wet},
    get inSea(){return isInSeaZone()},
    get pos(){return feet},
    get wetTime(){return wetTime},
    emitSplash:walker.emitSplash,
    setWaterEffects:walker.setEffects,
    getWaterFoamInfo:walker.getWaterFoamInfo,
    addJolt(amount=1){jolt=Math.max(jolt,amount)},
    get wading(){return wading},
    get deck(){return deck},
    get crouching(){return crouch},
    get cameraMode(){return camMode},
    get yaw(){return yaw},
    get pitch(){return pitch},
    getVelocity:()=>({vx,vy:vertical,vz}),
    get view(){return view},
    get stride(){return Math.sin(stridePhase)*Math.min(speed,6)/6},
    get grounded(){return grounded},
    get speed(){return speed},
    getPlayerPose,setFirstPerson,teleportFeet,
    discovered,update,embark,interaction,use,look,
    jump:()=>{jumpBuffer=.16;jumpHeld=true},
    releaseJump:()=>{jumpHeld=false},
    setAnalogMove(x=0,y=0,sprint=false){
      analogX=clamp(Number(x)||0,-1,1)
      analogY=clamp(Number(y)||0,-1,1)
      analogSprint=!!sprint
    },
    toggleCrouch,
    toggleCamera,
    zoomCamera,
    focusWater:()=>{pitch=clamp(pitch,-.39,-.14)},
    reset(){
      clearTarget()
      wetTime=dryResetTimer=jolt=0
      active=deck=wet=wading=crouch=false
      mantle=tower=nearTower=null
      vx=vz=speed=vertical=0
      analogX=analogY=0;analogSprint=false
      walker.hide()
    }
  }
}

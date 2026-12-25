import {Vector3,CubicBezierCurve3,MathUtils} from 'three'
import {vessels} from './vessels.js'

const {clamp,lerp,smoothstep}=MathUtils
const wideLine='Yardıma ihtiyacım var, bana ekmek verir misin?'
const tightLine='Aç Ahmet beni beslemiyor!'
const overheadStart=9.2,beats=[.28,1.07,1.86]
const v=(x,y,z)=>new Vector3(x,y,z)
const offset=(p,x,y,z)=>v(p.x+x,p.y+y,p.z+z)

// Model origins from the waterfront and the walkable plank heights from port().
const windmill=v(-66,9.04,-122)
function landmarks(source){
  function point(key,name,fallback){
    const lookup=k=>typeof source==='function'?source(k):source?.get?.(k)??source?.[k]
    const item=lookup(key)??lookup(name)
    const p=item?.position??item
    return p?v(p.x,p.y??fallback.y,p.z):fallback
  }
  return {
    windmill:point('windmill','Yel Degirmeni',windmill),
    terrace:point('terrace','Begonvil Terasi',v(-31,9.14,-108)),
    lighthouse:point('lighthouse','Deniz Feneri',v(-43.5,9,-100.4)),
    square:point('square','Meydan',v(-55,9,-107)),
    harbour:point('harbour','Rihtim',v(-50,1.54,-65.65)),
    pier:point('pier','Pier',v(-50,1.65,-50.7)),
    pierHead:point('pierHead','PierHead',v(-50,1.65,-38))
  }
}

function millerAt(mill){
  const {x,y,z}=offset(mill,.43,-.006,4.42)
  return {x,y,z,eyeY:y+1.655,yaw:.4,radius:.29,name:'Değirmenci'}
}
const homeMiller=millerAt(windmill)

// Interaction uses horizontal metres, like the other walking interactions.
export function millerDistance(pos,info=homeMiller){
  return pos?Math.hypot(pos.x-info.x,pos.z-info.z):Infinity
}
export function isNearMiller(pos,radius=3.2,info=homeMiller){
  return millerDistance(pos,info)<=radius+1e-9
}

function vesselPose(pose){
  const spec=pose?.length>20?vessels.market:vessels.fishing
  return {...spec.spawn,y:0,length:spec.length,beam:spec.beam,...pose}
}

// Same stern offset, standing eye and facing as walk.embark(), without heave.
function embarkPose(boat){
  const spec=boat.length>20?vessels.market:vessels.fishing
  return {
    x:boat.x-Math.sin(boat.yaw)*spec.embarkZ,
    z:boat.z+Math.cos(boat.yaw)*spec.embarkZ,
    eyeY:boat.y+spec.deckY+1.57,
    yaw:boat.yaw+(spec.platform?0:Math.PI),pitch:-.105
  }
}

function introShots({harbour,lighthouse,windmill,terrace,square,pier,pierHead},boat){
  const shot=(name,from,to,path,aim,endAim,fov,endFov)=>({
    name,from,to,path:new CubicBezierCurve3(...path),aim,endAim,fov,endFov
  })
  // Keep the bow inside frame on the larger ship and reveal the quay beside it.
  const bow=boat.z+Math.abs(Math.cos(boat.yaw))*boat.length*.5
  const seaZ=Math.max(bow,harbour.z+42)
  const focus=offset(harbour,0,5,0).lerp(boat,.29)
  const island=windmill.clone().lerp(terrace,.5)
  const green=offset(square,0,0,14)
  return [
    shot('harbour',0,3.4,[
      v(boat.x-23-boat.beam,5.6,seaZ+38),v(boat.x-21,6,seaZ+30),
      v(boat.x-17,9,seaZ+27),v(boat.x-14,10,seaZ+24)
    ],focus,focus.clone().lerp(lighthouse,.24),53,51),
    shot('panorama',3.4,6.8,[
      offset(terrace,18,47,48),offset(terrace,7,52,62),
      offset(harbour,11,56,25),offset(harbour,-8,45,19)
    ],island.clone().lerp(harbour,.36),island.clone().lerp(harbour,.45),56,54),
    // Stay on the centreline underneath both strings of flags.
    shot('pier',6.8,overheadStart,[
      offset(pierHead,-.48,1.36,1),offset(pier,-.28,1.27,6),
      offset(pier,.45,1.53,-4),offset(harbour,.24,2.24,4)
    ],offset(harbour,0,2,0),green,65,59)
  ]
}

/**
 * Call update(dt, t, camera) once per frame, with seconds as in the game loop.
 * Pass the callable villagers updater, plus a live getPlayerPose for deck motion.
 * getLandmarks may return an object, Map or lookup function keyed as above.
 * The instance proximity helpers follow the live miller. The module helpers
 * default to his original placement. getPhase().subtitle is the line or null.
 * Set bindKeys:false if the host dispatches E and Space/Escape itself.
 */
export function createCinematic(deps={}){
  const {villagers,getPlayerPose,getVesselPose,getGroundY,onStart,onCue,onFinish}=deps
  const doc=globalThis.document
  const byId=id=>doc?.getElementById?.(id)
  const bars=byId('cinematicBars'),caption=byId('subtitle'),button=byId('skipCinematic')
  const speaker=byId('subtitleSpeaker'),text=byId('subtitleText')
  const sites=()=>landmarks(deps.getLandmarks?.())
  const info=()=>villagers?.millerInfo?.()??(deps.getLandmarks?millerAt(sites().windmill):homeMiller)
  const near=(pos,radius=3.2)=>isNearMiller(pos,radius,info())
  const aim=v(),eye=v()
  let mode=null,shot=null,elapsed=0,duration=0,subtitle=null
  let camera=deps.camera,saved=null,shots,beat,actor,angle,disposed=false

  // Include a boundary frame even when summing fractional seconds falls short.
  const reached=seconds=>elapsed+1e-9>=seconds

  function letterbox(active){
    doc?.body?.classList?.toggle('inCinematic',active)
    bars?.classList?.toggle('active',active)
  }
  function line(value){
    subtitle=value
    if(speaker)speaker.textContent=value?'Değirmenci':''
    if(text)text.textContent=value??''
    caption?.classList?.toggle('visible',!!value)
    caption?.classList?.toggle('active',!!value)
  }
  function capture(cam){
    camera=cam
    saved=cam?{position:cam.position.clone(),rotation:cam.quaternion.clone(),fov:cam.fov}:null
  }
  function lens(fov){
    if(camera.fov===fov)return
    camera.fov=fov
    camera.updateProjectionMatrix()
  }
  function floor(x,z){
    const y=getGroundY?.(x,z)
    return Math.max(0,Number.isFinite(y)?y:0)
  }
  function frame(fov,back=0){
    const pos=camera.position.copy(eye)
    pos.y=Math.max(pos.y,floor(pos.x,pos.z)+.65)
    camera.lookAt(aim)
    if(back){
      pos.lerp(saved.position,back)
      pos.y=Math.max(pos.y,floor(pos.x,pos.z)+.32)
      camera.quaternion.slerp(saved.rotation,back)
      fov=lerp(fov,saved.fov,back)
    }
    lens(fov)
  }
  function begin(next,first,seconds){
    mode=next
    shot=first
    duration=seconds
    elapsed=0
    capture(camera)
    letterbox(true)
    line(mode==='miller'?wideLine:null)
    onStart?.(mode)
  }
  function startIntro(){
    if(mode||disposed)return false
    shots=introShots(sites(),vesselPose(getVesselPose?.()))
    beat=0
    begin('intro',shots[0].name,12)
    return true
  }
  function startMiller(playerPose=getPlayerPose?.()){
    if(mode||disposed||!playerPose)return false
    actor=info()
    const dx=playerPose.x-actor.x,dz=playerPose.z-actor.z
    const facing=Math.hypot(dx,dz)>.01?Math.atan2(dx,dz):actor.yaw
    // Take the shoulder on the open side, away from the sails behind him.
    angle=facing-(Math.sin(facing)>=0?1:-1)*.59
    begin('miller','wide',6)
    if(mode!=='miller')return false
    villagers?.setMillerTalking?.(true,playerPose)
    onCue?.('npcStart')
    return true
  }
  function overhead(seconds){
    const p=getPlayerPose?.()??embarkPose(vesselPose(getVesselPose?.()))
    const yaw=p.yaw??Math.atan2(p.lookX??0,-(p.lookZ??-1))
    const pitch=p.pitch??Math.atan2(p.lookY??0,Math.hypot(p.lookX??0,p.lookZ??-1))
    const drop=(start,span)=>1-(1-clamp((seconds-start)/span,0,1))**3
    const a=drop(beats[0],.5),b=drop(beats[1],.5),c=drop(beats[2],.94)
    const settle=smoothstep(seconds,beats[2]+.12,2.8)
    const height=115-63*a-33*b-19*c
    camera.position.set(p.x,Math.max(floor(p.x,p.z)+.32,(p.eyeY??p.y)+height),p.z)
    camera.rotation.set(lerp(-Math.PI/2+.1,pitch,settle),-yaw,0,'YXZ')
    lens(lerp(63-3*a-3*b-3*c,saved.fov,settle))
  }
  function intro(){
    if(reached(overheadStart)){
      shot='overhead'
      const seconds=elapsed-overheadStart
      while(beat<beats.length&&reached(overheadStart+beats[beat])){
        const index=beat++
        onCue?.('gtaStep',index)
        if(mode!=='intro')return
      }
      if(camera)overhead(seconds)
      return
    }
    const s=shots.find(s=>!reached(s.to))
    shot=s.name
    if(!camera)return
    const u=(elapsed-s.from)/(s.to-s.from)
    const ease=smoothstep(u,0,1)
    s.path.getPoint(lerp(u,ease,.3),eye)
    aim.lerpVectors(s.aim,s.endAim,ease)
    frame(lerp(s.fov,s.endFov,ease))
  }
  function miller(){
    if(reached(3.2)&&subtitle!==tightLine){
      shot='tight'
      line(tightLine)
    }
    if(!camera)return
    const push=smoothstep(elapsed,3.2,4.25)
    const distance=1.72-.12*smoothstep(elapsed,0,3.2)-.24*push
    const x=Math.sin(angle),z=Math.cos(angle)
    eye.set(actor.x+x*distance,actor.eyeY+.06-.04*push,actor.z+z*distance)
    aim.set(actor.x+z*.08,actor.eyeY-.16+.055*push,actor.z-x*.08)
    frame(38-4*push,smoothstep(elapsed,5.53,6))
  }
  function finish(skipped){
    if(!mode)return false
    const result={mode,skipped,setFirstPerson:mode==='intro'}
    if(mode==='miller'){
      villagers?.setMillerTalking?.(false)
      if(camera){
        camera.position.copy(saved.position)
        camera.quaternion.copy(saved.rotation)
        lens(saved.fov)
      }
    }else if(skipped&&camera)overhead(2.8)
    camera?.updateMatrixWorld()
    mode=shot=saved=null
    elapsed=duration=0
    line(null)
    letterbox(false)
    onFinish?.(result)
    return true
  }
  function update(dt,t,cam=camera){
    if(!mode)return false
    if(cam&&cam!==camera)capture(cam)
    elapsed+=Math.max(0,dt)
    if(reached(duration))elapsed=duration
    if(mode==='intro')intro()
    else miller()
    if(elapsed>=duration)finish(false)
    else camera?.updateMatrixWorld()
    return true
  }
  function getPhase(){
    return {mode,shot,elapsed,duration,progress:duration?elapsed/duration:0,subtitle}
  }
  const skip=()=>finish(true)
  const keys=deps.bindKeys===false?null:globalThis.window
  function keyDown(event){
    if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey)return
    if(event.target?.isContentEditable||/^(INPUT|SELECT|TEXTAREA)$/.test(event.target?.tagName))return
    if(mode){
      if(event.code!=='Space'&&event.code!=='Escape')return
      if(!event.repeat)skip()
    }else{
      if(event.code!=='KeyE'||event.repeat)return
      const pos=getPlayerPose?.()
      if(!pos||!near(pos)||!startMiller(pos))return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  function dispose(){
    disposed=true
    button?.removeEventListener?.('click',skip)
    keys?.removeEventListener?.('keydown',keyDown,true)
    skip()
  }
  button?.addEventListener?.('click',skip)
  keys?.addEventListener?.('keydown',keyDown,true)
  return {
    startIntro,startMiller,update,skip,advanceOrSkip:skip,
    isActive:()=>!!mode,getMode:()=>mode,getPhase,
    isNearMiller:near,millerDistance:pos=>millerDistance(pos,info()),dispose
  }
}

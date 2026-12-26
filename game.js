import {inventory,initInventory,collectedCounts,setPickupHandler,setInventoryHandler} from './groceries.js'
import {postProcessing} from './postfx.js'
import {climate} from './weather.js'
import {weather as wx} from './swell.js'
import * as T from 'three'
import {explorer} from './walk.js'
import {updateDoors} from './doors.js'
import {setupFishing} from './fishing.js'
import {FISHING_UI_STYLE_META} from './fishingModes.js'
import {V} from './mesh.js'
import {buildBoat} from './boat.js'
import {vessels} from './vessels.js'
import {createWorld,land,obstacles,seaBounds} from './world.js'
import {seaScene,wake,height} from './ocean.js'
import {hud,chart,el,toast,updateHealth,getHealthUIState,flashDamage} from './hud.js'
import {createShark} from './shark.js'
import {createMenu} from './menu.js'
import {createAmbience} from './ambience.js'
import {createCinematic} from './cinematic.js'
import {islandAt,canopyDensity,surfaceAt} from './terrain.js'
import {setFishSellProvider,fishValue} from './market.js'
import {createHotbar,itemMeta} from './hotbar.js'
import {createHandView} from './handItem.js'
import {createPhysicsWorld} from './physicsWorld.js'
import {createPhysicsItems} from './physicsItems.js'

const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
async function boot(){
const menu=createMenu({
  onStateChange:syncControls,
  onPlay(){
    ensureAudio()
    player.setFirstPerson()
    cinematic.startIntro()
  },
  onBackToMenu(){
    returnToPort()
    respawn()
    player.setFirstPerson()
  },
  onOpenSettings(fromMenu){
    if(fromMenu)el('startMenu').inert=true
  },
  onCloseSettings(fromMenu){
    if(fromMenu)el('startMenu').inert=false
    if(fromMenu&&!saveSpeed())limit.value=state.maxKnots
  }
})
async function stage(pct,label){
  menu.setProgress(pct,label)
  await nextFrame()
  await nextFrame()
}
el('startMenu').inert=true
el('hud').inert=true
await stage(12,'Dünya hazırlanıyor...')
const renderer=new T.WebGLRenderer({canvas:el('sea'),antialias:true,stencil:true,powerPreference:'high-performance'})
renderer.shadowMap.autoUpdate=false
const scene=new T.Scene()
// A fixed root lets Three.js skip world transforms on locked scenery.
scene.matrixAutoUpdate=false
scene.fog=new T.FogExp2(0xcfeaf5,.00255)
const camera=new T.PerspectiveCamera(51,1,.16,2100)
const sun=new T.DirectionalLight(0xffecd2,2.24)
sun.shadow.camera.near=5
sun.shadow.normalBias=.028
sun.shadow.bias=-.00017
const ambient=new T.HemisphereLight(0xd4edff,0xa1bccc,1.83)
scene.add(sun,sun.target,ambient)
let evening=false,dusk=0
function changeLight(){
  evening=!evening
  renderer.shadowMap.needsUpdate=true
  el('light').setAttribute('aria-pressed',String(evening))
  el('light').setAttribute('aria-label',evening?'Gündüz':'Gün batımı')
  toast(evening?'Gün batımı':'Gündüz')
}
el('light').onclick=changeLight
const sunOffset=V()
const warmSky=new T.Color(0xffad88),warmLight=new T.Color(0xff9046),purple=new T.Color(0xb3acf9)
function lighting(dt){
  if(Math.abs(dusk-Number(evening))>.001)renderer.shadowMap.needsUpdate=true
  dusk=damp(dusk,Number(evening),2.1,dt)
  scene.fog.color.set(0xcfeaf5).lerp(warmSky,dusk)
  ambient.color.set(0xd4edff).lerp(purple,dusk)
  ambient.intensity=1.83-1.1*dusk
  ambient.groundColor.set(0xa1bccc).lerp(purple,dusk)
  sun.color.set(0xffecd2).lerp(warmLight,dusk)
  sun.position.copy(sun.target.position).add(sunOffset.set(-70+dusk*88,112-dusk*74,43-132*dusk))
}
const sunDir=V()
const environment=createWorld(scene)
await stage(24,'Fizik motoru hazırlanıyor...')
const vesselKey='pruva.vessel.v1',selector=el('vessel')
let spec=vessels.fishing
try{if(localStorage.getItem(vesselKey)==='market')spec=vessels.market}catch{}
selector.value=spec.id
menu.syncVesselPills(spec.id)
// Keep one transform for deck tracking and weather. Cache at most two models.
const boat=new T.Group(),models=new Map()
let model
scene.add(boat)
const sternLamp = new T.PointLight(0xffb156,0,6,1.3)
boat.add(sternLamp)
function mountVessel(){
  if(model)boat.remove(model.boat)
  if(!models.has(spec.id))models.set(spec.id,buildBoat(spec.id))
  model=models.get(spec.id)
  boat.add(model.boat)
  boat.userData.shop=model.shop
  sternLamp.position.set(0,spec.lamp[0],spec.lamp[1])
  sternLamp.distance=spec.lamp[2]
}
mountVessel()
boat.position.set(spec.spawn.x,0,spec.spawn.z)
boat.rotation.y=-spec.spawn.yaw
boat.updateMatrixWorld()
const physics=await createPhysicsWorld(boat,()=>spec)
const worldItems=createPhysicsItems(scene,physics,stepSound)
await stage(38,'Modeller ve kıyılar kuruluyor...')
const stopped={v:0,rudder:0,turn:0}
const limit=el('limit')
const state={...spec.spawn,...stopped,spec,maxKnots:32}
try{
  const saved=Number(localStorage.getItem('pruva.maxKnots'))
  if(saved>=1&&saved<=500)state.maxKnots=saved
}catch{}
limit.value=state.maxKnots
function saveSpeed(){
  if(!limit.reportValidity())return false
  state.maxKnots=limit.valueAsNumber
  try{localStorage.setItem('pruva.maxKnots',String(state.maxKnots))}catch{}
  return true
}
const keys=new Set()
const {damp,clamp,lerp}=T.MathUtils
let mode=1,orbit=0,tilt=0,zoom=1,t=0,paused=true,mapOpen=false,drag=null
let elapsed=0,lastImpact=-2
let prevCamYaw=null,prevCamPitch=null
const canvas=el('sea'),hudElement=el('hud')
const ahmetLines=[
  'Hoş geldin kaptan! Taş fırından yeni çıktı, sıcak simit ve baklavadan al.',
  'Değirmenci unları taze getiriyor; aç kalırsa söylesin, bir sıcak pide ayırayım.',
  'Tezgâhtakilerden istediğini al, denize açılmadan karnını doyur!',
  'Tırnaklı pide, su böreği, çilekli pasta... Hangisinden istersen E ile al.'
]
let ahmetLineIdx=0,ahmetTalkTimer=null
function onTalkBaker(pose){
  environment.villagers.setBakerTalking?.(true,pose)
  stepSound('slot',.4)
  const msg=ahmetLines[ahmetLineIdx++%ahmetLines.length]
  toast('Ahmet: '+msg)
  clearTimeout(ahmetTalkTimer)
  ahmetTalkTimer=setTimeout(()=>environment.villagers.setBakerTalking?.(false),3500)
  return msg
}
const player=explorer(scene,boat,state,keys,beep,stepSound,{
  isNearMiller:(pos,r)=>cinematic.isNearMiller(pos,r),
  onTalkMiller:pose=>cinematic.startMiller(pose),
  isNearBaker(pos,r=3.3){
    const info=environment.villagers.bakerInfo?.()
    return !!info&&Math.hypot(pos.x-info.x,pos.z-info.z)<=r&&Math.abs(pos.y-info.y)<2.2
  },
  onTalkBaker,
  aimBakeryItem:cam=>scene.userData.bakery?.aim(cam),
  takeBakeryItem(){
    if(blockHookedPickup())return 'blocked'
    const taken=scene.userData.bakery?.take()
    return taken?equipLoose({...taken,...itemMeta(taken.id)}):'blocked'
  },
  isHooked:()=>fishing.hasHookedFish,
  aimWorldItem(cam){
    if(!cam){worldItems.setHighlighted(null);return null}
    const hit=worldItems.aim(cam)
    if(!hit)return null
    const weight=hit.id.startsWith('fish:')?' ('+hit.weight.toFixed(2).replace('.',',')+' kg)':''
    hit.label=hit.name+weight+' al'
    return hit
  },
  takeWorldItem
})
const hand=createHandView()
let hotbar=null,looseHeld=null
let throwCharging=false,throwCharge=0
const THROW_CHARGE_TIME=.85
const throwMeter=el('throwMeter'),throwFill=el('throwFill')
const fishingUiStyleSelect=el('fishingUiStyle'),fishingUiStyleDesc=el('fishingUiStyleDesc')
function syncFishingUiStyleUI(){
  fishingUiStyleSelect.value=fishing.uiStyle
  fishingUiStyleDesc.textContent=FISHING_UI_STYLE_META[fishing.uiStyle]?.desc||''
}
const fishing=setupFishing(scene,player,keys,beep,{
  stepSound,
  onUiStyleChange:syncFishingUiStyleUI,
  onReleaseFish({id,weight,pos,vel,quat}){
    worldItems.spawnItem({id,weight,pos,vel,quat,angvel:{x:.8,y:1.5,z:-.6}})
    stepSound('drop',.72)
    toast(itemMeta(id).name+' kancadan bırakıldı')
  },
  onToggle(enabled){
    if(!enabled&&hotbar?.getActiveItem()?.id==='rod')hotbar.select(-1,{toggle:false,silent:true})
    syncHandVisual()
  }
})
syncFishingUiStyleUI()
fishingUiStyleSelect.onchange=()=>{
  const style=fishing.setUiStyle(fishingUiStyleSelect.value)
  toast('Arayüz · '+FISHING_UI_STYLE_META[style].label)
}
const physicsKey='pruva.physics.v1'
const physicsModes={handMode:'spring',worldMode:'calm'}
const handModeSelect=el('handPhysicsMode'),worldModeSelect=el('worldPhysicsMode')
function applyPhysicsModes(next,save=true){
  if(['spring','lerp'].includes(next?.handMode))physicsModes.handMode=next.handMode
  if(['calm','chaotic'].includes(next?.worldMode))physicsModes.worldMode=next.worldMode
  hand.setPhysicsMode(physicsModes.handMode)
  fishing.setRodPhysicsMode(physicsModes.handMode)
  worldItems.setMode(physicsModes.worldMode)
  if(handModeSelect)handModeSelect.value=physicsModes.handMode
  if(worldModeSelect)worldModeSelect.value=physicsModes.worldMode
  if(save)try{localStorage.setItem(physicsKey,JSON.stringify(physicsModes))}catch{}
}
let savedPhysics
try{savedPhysics=JSON.parse(localStorage.getItem(physicsKey))}catch{}
applyPhysicsModes(savedPhysics,false)
if(handModeSelect)handModeSelect.onchange=()=>applyPhysicsModes({handMode:handModeSelect.value})
if(worldModeSelect)worldModeSelect.onchange=()=>applyPhysicsModes({worldMode:worldModeSelect.value})

const maxHp=100
let hp=maxHp,dryTime=0
hotbar=createHotbar({
  initialGroceries:collectedCounts(),
  onLooseSlot:storeLoose,
  onEquipChange(item){
    cancelThrowCharge()
    if(item?.id==='rod'){
      if(player.canFish||fishing.active)fishing.toggle(true)
      else{
        hotbar.select(-1,{toggle:false,silent:true})
        if(player.active&&!paused)toast('Burada olta kullanılamaz')
      }
    }else if(fishing.active)fishing.toggle(false)
    syncHandVisual()
  },
  onConsume:consumeGrocery,
  onDrop(meta){
    spawnFromHand(meta)
    toast(meta.name+' bırakıldı')
  }
})
setPickupHandler(item=>equipLoose({...item,...itemMeta(item.id)}))
function toggleInventory(open,tab){
  const isOpen=hotbar.toggleBackpack(open,tab)
  if(isOpen&&document.pointerLockElement===canvas){
    captured=false
    document.exitPointerLock()
  }
  return isOpen
}
setInventoryHandler(toggleInventory)

function syncHandVisual(){
  const item=looseHeld||hotbar.getActiveItem()
  hand.setItem(item?.locked?null:item)
  hotbar.setLooseHint(looseHeld)
}
function setLooseHeld(item){
  cancelThrowCharge()
  looseHeld=item
  syncHandVisual()
}
function computeThrowPose(charge){
  const dir=camera.getWorldDirection(V()),right=V(1,0,0).applyQuaternion(camera.quaternion)
  const {vx,vy,vz}=player.getVelocity()
  const pos=camera.position.clone().addScaledVector(dir,.62).addScaledVector(right,.14)
  pos.y=Math.max(pos.y-.1,surfaceAt(pos.x,pos.z)+.18)
  const speed=lerp(1.8,14.5,charge)*worldItems.getThrowMultiplier()
  const vel=dir.multiplyScalar(speed).addScaledVector(V(vx,vy,vz),.55)
  vel.y+=lerp(.55,2.3,charge)
  const angvel=charge<.15?V(.6,1,-.4):V(-8,5,4).multiplyScalar(.45+charge)
  return {pos,vel,angvel,quat:camera.quaternion.clone()}
}
function spawnFromHand(item,charge=0){
  const spawned=worldItems.spawnItem({id:item.id,weight:item.weight,...computeThrowPose(charge)})
  stepSound('drop',charge>.25?.95:.6)
  return spawned
}
function dropLooseQuietly(charge=0){
  if(!looseHeld)return
  spawnFromHand(looseHeld,charge)
  setLooseHeld(null)
}
function blockHookedPickup(){
  if(!fishing.hasHookedFish)return false
  toast('Önce F ile balığı kancadan bırak')
  return true
}
function equipLoose(item){
  if(blockHookedPickup())return 'blocked'
  if(fishing.active)fishing.toggle(false)
  if(hotbar.getSelected()>=0)hotbar.select(-1,{toggle:false,silent:true})
  dropLooseQuietly()
  setLooseHeld(item)
  return {...looseHeld}
}
function takeWorldItem(uid){
  if(blockHookedPickup())return 'blocked'
  const taken=worldItems.takeByUid(uid)
  if(!taken)return 'blocked'
  return equipLoose({...itemMeta(taken.id),weight:taken.weight})
}
function storeLoose(idx){
  const result=hotbar.putIntoSlot(idx,looseHeld)
  switch(result.action){
    case 'placed':
      setLooseHeld(null)
      toast('Yuva '+(idx+1)+' içine kondu')
      break
    case 'swapped_to_hand':
      setLooseHeld(result.displaced)
      toast('Takas edildi · '+result.displaced.name)
      break
    case 'swapped_to_bag':
      setLooseHeld(null)
      toast('Yığın çantaya alındı')
      break
    case 'locked':
      dropLooseQuietly()
      hotbar.select(idx,{toggle:false})
      break
    default:return false
  }
  stepSound('slot',.65)
  return true
}
function consumeGrocery(meta){
  cancelThrowCharge()
  hand.triggerUse()
  stepSound(meta.verb==='içtin'?'drink':'eat',.9)
  const before=hp
  hp=Math.min(maxHp,hp+meta.heal)
  updateHealth(hp,maxHp,shark.active)
  const gained=Math.round(hp-before)
  toast(gained>0?`${meta.name} ${meta.verb} · +${gained} Can`:`${meta.name} ${meta.verb}`)
}
function consumeHeld(){
  if(looseHeld?.category==='grocery'||looseHeld?.category==='bakery'){
    consumeGrocery(looseHeld)
    setLooseHeld(null)
    return true
  }
  return !!hotbar.consumeSelected()
}
function canThrowCurrentItem(){
  const item=looseHeld||hotbar.getActiveItem()
  return player.active&&!paused&&!fishing.active&&!!item&&!item.locked
}
function updateThrowMeter(){
  hand.setThrowCharge(throwCharge)
  throwMeter.hidden=!throwCharging
  throwMeter.setAttribute('aria-valuenow',String(Math.round(throwCharge*100)))
  throwFill.style.transform='scaleX('+throwCharge+')'
}
function startThrowCharge(){
  if(throwCharging||!canThrowCurrentItem())return false
  throwCharging=true
  throwCharge=0
  updateThrowMeter()
  return true
}
function cancelThrowCharge(){
  if(!throwCharging)return
  throwCharging=false
  throwCharge=0
  updateThrowMeter()
}
function releaseThrowCharge(){
  if(!throwCharging)return null
  const charge=throwCharge
  cancelThrowCharge()
  if(!canThrowCurrentItem())return null
  const item=looseHeld||hotbar.popSelectedOne()
  if(looseHeld)setLooseHeld(null)
  return spawnFromHand(item,charge)
}

const counterFish=()=>worldItems.collectNear(-63,-60.44,4,'fish')
const fishTotal=items=>items.reduce((sum,item)=>sum+fishValue(item.weight),0)
const fishSellProvider={
  inspect(){
    const held=looseHeld||hotbar.getActiveItem()
    const heldCount=Number(held?.category==='fish')
    const nearby=counterFish(),inventory=hotbar.inspectFish()
    // The active slot is already priced in inventory, a loose catch isn't.
    const invCount=inventory.count-(looseHeld?0:heldCount)
    const totalValue=inventory.totalValue+fishTotal(nearby)+(looseHeld&&heldCount?fishValue(held.weight):0)
    return {count:heldCount+nearby.length+invCount,totalValue,heldCount,worldCount:nearby.length,invCount}
  },
  sell(){
    let held=null
    if(looseHeld?.category==='fish'){
      held=looseHeld
      setLooseHeld(null)
    }else if(hotbar.getActiveItem()?.category==='fish')held=hotbar.popSelectedOne()
    const nearby=worldItems.removeByUids(counterFish().map(item=>item.uid))
    const inventory=hotbar.removeAllFish()
    const breakdown={heldCount:Number(!!held),worldCount:nearby.length,invCount:inventory.length}
    const count=breakdown.heldCount+nearby.length+inventory.length
    const totalValue=(held?fishValue(held.weight):0)+fishTotal(nearby)+fishTotal(inventory)
    return {count,totalValue,breakdown}
  }
}
setFishSellProvider(fishSellProvider)

const shark=createShark(scene,player,state,{
  alert(){
    stepSound('sharkAlert')
    toast('Köpekbalığı yaklaşıyor!')
  },
  bite(dmg){
    hp=Math.max(0,hp-dmg)
    dryTime=0
    flashDamage()
    player.addJolt(1)
    stepSound('bite')
    if(hp===0){
      Object.assign(state,{v:0,turn:0,rudder:0})
      respawn()
      toast('Köpekbalığı saldırısında öldün · Tekneye döndün')
    }
  }
})
await stage(65,'Deniz ve köpük izleri kuruluyor...')
const postfx=postProcessing(renderer,scene)
const skySystem=climate(scene,boat,toast,postfx.linearOutput,spec)
const sea=seaScene(scene,renderer,postfx.linearOutput,postfx.hdrBoost,sunDir)
const foam=wake(scene)
const ambience=createAmbience()
for(const [name,value] of Object.entries(ambience.getVolumes())){
  const slider=el(name+'Vol')
  slider.value=Math.round(value*100)
  slider.dispatchEvent(new Event('input'))
  slider.addEventListener('input',()=>ambience.setVolumes({[name]:slider.valueAsNumber/100}))
}
const cinematic=createCinematic({
  camera,villagers:environment.villagers,bindKeys:false,
  getPlayerPose:player.getPlayerPose,getGroundY:surfaceAt,
  getVesselPose:()=>({...state,y:boat.position.y,length:spec.length,beam:spec.beam}),
  onCue:(name,arg)=>ambience.playCue(name,arg),
  onStart:syncControls,
  onFinish({mode,setFirstPerson}){
    if(mode==='intro'){
      if(setFirstPerson)player.setFirstPerson()
      menu.setState('playing')
    }else syncControls()
  }
})
function syncControls(){
  paused=menu.getState()!=='playing'||cinematic.isActive()
  hudElement.inert=paused
  keys.clear()
  drag=null
  resetStick()
  player.releaseJump()
  fishing.release()
  cancelThrowCharge()
  prevCamYaw=prevCamPitch=null
  if(paused){
    if(document.pointerLockElement===canvas){
      captured=false
      document.exitPointerLock()
    }
  }else canvas.focus()
}
function respawn(){
  hp=maxHp
  dryTime=0
  shark.reset()
  player.embark()
  refreshMode()
}
function refreshMode(){
  renderer.shadowMap.needsUpdate=true
  const walking=player.active
  keys.clear()
  drag=null
  resetStick()
  cancelThrowCharge()
  prevCamYaw=prevCamPitch=null
  fishing.toggle(false)
  el('hud').classList.toggle('onDeck',walking)
  el('fishing').hidden=!walking
  inventory(false)
  const action=player.interaction()
  el('deck').hidden=!action
  el('returnLabel').textContent=action
  el('cam').hidden=false
  if(!walking){
    dropLooseQuietly()
    hand.setItem(null)
    if(hotbar.getSelected()>=0)hotbar.select(-1,{toggle:false,silent:true})
    document.exitPointerLock?.()
    delete el('hud').dataset.posture
    delete el('hud').dataset.camera
    delete el('hud').dataset.surface
    orbit=tilt=0
    mode=1
  }
  resize()
  if(!paused)canvas.focus()
}
function switchDeck(){
  if(paused || !player.interaction())return
  Object.assign(state,{v:0,turn:0,rudder:0})
  if(player.use()==='inline'){
    el('returnLabel').textContent=player.interaction()
    el('deck').hidden=!player.interaction()
    return
  }
  refreshMode()
}
function equip(){
  if(paused)return
  if(fishing.active){
    if(fishing.hasHookedFish)fishing.releaseHookedFish()
    else fishing.toggle(false)
    canvas.focus()
    return
  }
  if(!player.canFish)return
  dropLooseQuietly()
  hotbar.selectById('rod',{equipOnly:true})
  canvas.focus()
}
function jump(){
  if(!paused&&player.active){
    player.jump()
  }
}
const jumpBtn=el('jump')
jumpBtn.onpointerdown=e=>{
  if(paused||e.button!==0)return
  jumpBtn.setPointerCapture(e.pointerId)
  jump()
}
jumpBtn.onpointerup=()=>player.releaseJump()
jumpBtn.onpointercancel=()=>player.releaseJump()
jumpBtn.onclick=e=>{if(!e.detail)jump()}
el('recall').onclick=()=>{
  if(overlaps(false))returnToPort()
  respawn()
  overlay()
}
el('deck').onclick=switchDeck
initInventory()
el('bagButton')?.addEventListener('click',()=>toggleInventory(undefined,'fish'))
const cameras=['Takip kamerası','Köprüüstü','Kuş bakışı']
const presets={
  low:{res:'low',shadows:'off',reflection:'off',ocean:'low',effects:'low',distance:'near',post:'off',hdr:'off'},
  medium:{res:'medium',shadows:'medium',reflection:'medium',ocean:'medium',effects:'medium',distance:'medium',post:'off',hdr:'off'},
  high:{res:'high',shadows:'high',reflection:'high',ocean:'high',effects:'high',distance:'far',post:'high',hdr:'off'},
  extreme:{res:'extreme',shadows:'extreme',reflection:'extreme',ocean:'extreme',effects:'extreme',distance:'extreme',post:'extreme',hdr:'on'}
}
const resolutions={
  low:{dpr:.85,maxPx:1_000_000},medium:{dpr:1.1,maxPx:1_600_000},
  high:{dpr:1.35,maxPx:2_300_000},extreme:{dpr:2,maxPx:4_200_000}
}
const shadows={
  low:{type:T.BasicShadowMap,size:512,interval:3,extent:55,far:280},
  medium:{type:T.PCFShadowMap,size:1024,interval:2,extent:55,far:280},
  high:{type:T.PCFShadowMap,size:2048,interval:2,extent:55,far:280},
  extreme:{type:T.PCFSoftShadowMap,size:4096,interval:1,extent:85,far:340}
}
const graphicsKey='pruva.graphics.v1',preset=el('gfxPreset')
const controls={res:el('gfxRes'),shadows:el('gfxShadows'),reflection:el('gfxReflection'),
  ocean:el('gfxOcean'),effects:el('gfxEffects'),distance:el('gfxDistance'),post:el('gfxPost'),hdr:el('gfxHdr')}
const fields=Object.keys(controls)
let graphics={...presets.medium},shadowInterval=2,texelSize=1,frameIndex=0,redraw=false,migrated=false
function validOption(key,value){
  return Array.from(controls[key].options).some(o=>o.value===value)
}
try{
  const saved=JSON.parse(localStorage.getItem(graphicsKey))
  if(saved&&typeof saved==='object'&&!Array.isArray(saved)){
    if(saved.res==='native'){saved.res='extreme';migrated=true}
    if(saved.ocean==='ultra'){saved.ocean='extreme';migrated=true}
    if(!validOption('post',saved.post)){
      const extreme=fields.every(k=>k==='post'||k==='hdr'||saved[k]==='extreme')
      saved.post=extreme?'extreme':(['high','extreme'].includes(saved.res)&&['high','extreme'].includes(saved.shadows))?'high':'off'
      migrated=true
    }
    if(!validOption('hdr',saved.hdr)){
      saved.hdr=fields.every(k=>k==='hdr'||saved[k]==='extreme')?'on':'off'
      migrated=true
    }
    if(fields.every(k=>validOption(k,saved[k]))){
      for(const k of fields)graphics[k]=saved[k]
    }
  }
}catch{}
function setShadows(level){
  const cfg=shadows[level],map=renderer.shadowMap
  const changed=map.enabled!==!!cfg||(cfg&&map.type!==cfg.type)
  map.enabled=sun.castShadow=!!cfg
  if(!cfg||sun.shadow.mapSize.x!==cfg.size){
    sun.shadow.map?.dispose()
    sun.shadow.map=null
  }
  if(cfg){
    map.type=cfg.type
    shadowInterval=cfg.interval
    const shadowCam=sun.shadow.camera
    const {extent,far}=cfg
    Object.assign(shadowCam,{left:-extent,right:extent,top:extent,bottom:-extent,far})
    shadowCam.updateProjectionMatrix()
    texelSize=(shadowCam.right-shadowCam.left)/cfg.size
    sun.shadow.mapSize.set(cfg.size,cfg.size)
  }
  if(changed)scene.traverse(object=>{
    const material=object.material
    if(Array.isArray(material)){
      for(const m of material)m.needsUpdate=true
    }else if(material)material.needsUpdate=true
  })
  map.needsUpdate=true
}
function applyGraphics(save=true){
  if(!fields.every(k=>validOption(k,graphics[k])))return
  const active=postfx.setMode(graphics.post,graphics.hdr)
  graphics.post=active.post
  graphics.hdr=active.hdr
  for(const k of fields)controls[k].value=graphics[k]
  preset.value=Object.keys(presets).find(p=>fields.every(k=>presets[p][k]===graphics[k]))||'custom'
  setShadows(graphics.shadows)
  sea.setOceanDetail(graphics.ocean)
  sea.setAtmosphere(graphics.post)
  environment.setEffects(graphics.effects)
  foam.setEffects(graphics.effects)
  player.setWaterEffects?.(graphics.effects)
  skySystem.setEffects(graphics.effects)
  environment.setViewDistance(graphics.distance)
  resize()
  if(save){
    try{localStorage.setItem(graphicsKey,JSON.stringify(graphics))}catch{}
  }
}
preset.onchange=()=>{
  if(!Object.hasOwn(presets,preset.value))return
  graphics={...presets[preset.value]}
  applyGraphics()
}
for(const k of fields)controls[k].onchange=()=>{
  if(!validOption(k,controls[k].value))return
  graphics[k]=controls[k].value
  applyGraphics()
}
function resize(){
  const cfg=resolutions[graphics.res]
  const ratio=Math.min(devicePixelRatio,cfg.dpr,Math.sqrt(cfg.maxPx/(innerWidth*innerHeight)))
  if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio)
  if(canvas.width!==Math.floor(innerWidth*ratio)||canvas.height!==Math.floor(innerHeight*ratio)){
    renderer.setSize(innerWidth,innerHeight,false)
  }
  postfx.resize(innerWidth,innerHeight,ratio)
  sea.setReflection(graphics.reflection)
  camera.aspect=innerWidth/innerHeight
  camera.fov=player.active?72:mode===1?65:51
  camera.near=.065
  camera.updateProjectionMatrix()
  redraw=true
}
window.addEventListener('resize',resize)
applyGraphics(migrated)

// A wider margin on swaps also covers the corners between collision probes.
function overlaps(swapping){
  const margin=swapping?Math.hypot(spec.beam/2,3.6):0
  for(const station of spec.stations){
    const x=state.x+station*Math.sin(state.yaw),z=state.z-station*Math.cos(state.yaw)
    for(const a of land){
      const dx=x-a.x,dz=z-a.z
      const radius=swapping?a.r*1.24:a.radius(Math.atan2(dx,dz))
      if(Math.hypot(dx,dz)<radius+(margin||spec.landRadius))return true
    }
    for(const p of obstacles){
      const dx=Math.max(0,Math.abs(x-p.x)-p.w/2),dz=Math.max(0,Math.abs(z-p.z)-p.d/2)
      if(Math.hypot(dx,dz)<(margin||spec.pierRadius))return true
    }
  }
  return false
}
function returnToPort(){
  Object.assign(state,spec.spawn,stopped)
  heave=trim=heel=0
  foam.reset()
}
selector.onchange=()=>{
  if(!Object.hasOwn(vessels,selector.value)||selector.value===spec.id)return
  const walking=player.active
  state.spec=spec=vessels[selector.value]
  Object.assign(state,stopped)
  if(menu.getState()==='menu'||overlaps(true))returnToPort()
  else foam.reset()
  mountVessel()
  boat.position.set(state.x,0,state.z)
  boat.rotation.set(0,-state.yaw,0,'YXZ')
  boat.updateMatrixWorld()
  physics.rebuildVesselColliders(spec)
  skySystem.setVessel(spec)
  heave=trim=heel=orbit=tilt=0
  zoom=1
  if(walking)player.embark()
  refreshMode()
  try{localStorage.setItem(vesselKey,spec.id)}catch{}
  if(menu.getState()==='menu')return
  overlay()
  toast('Tekne · '+spec.name)
}

// The bow, midship and stern are tested independently so a glancing impact can slide.
function collide(){
  let impact=false
  for (const station of spec.stations){
    const x=state.x+station*Math.sin(state.yaw)
    const z=state.z-station*Math.cos(state.yaw)
    function push(dx,dz,radius){
      const distance=Math.hypot(dx,dz)
      if(distance>=radius || distance<.0001) return
      const depth=radius-distance+.03
      state.x+=depth*dx/distance
      state.z+=depth*dz/distance
      impact=true
    }
    for(const island of land){
      const dx=x-island.x,dz=z-island.z
      if(Math.abs(dx)>island.r*1.25+spec.landRadius || Math.abs(dz)>island.r*1.25+spec.landRadius) continue
      push(dx,dz,island.radius(Math.atan2(dx,dz))+spec.landRadius)
    }
    for(const pier of obstacles){
      push(x-clamp(x,pier.x-pier.w/2,pier.x+pier.w/2),z-clamp(z,pier.z-pier.d/2,pier.z+pier.d/2),spec.pierRadius)
    }
  }
  const dx=state.x-seaBounds.x,dz=state.z-seaBounds.z
  const radius=Math.hypot(dx,dz)
  if(radius>seaBounds.radius){
    const factor=(seaBounds.radius-.5)/radius
    state.x=seaBounds.x+dx*factor
    state.z=seaBounds.z+dz*factor
    impact=true
    if(t-lastImpact>2) toast('Seyir sınırı · Adalara dön')
  }
  if(impact){
    if(t-lastImpact>1 && Math.abs(state.v)>3) bump()
    state.v*=-.27
    state.turn*=.5
    lastImpact=t
  }
}
function step(dt){
  if(player.active)return
  const throttle=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))
  const wheel=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
  state.rudder=damp(state.rudder,wheel,3.5,dt)
  const brake=keys.has('Space')
  const target=brake ? 0 : throttle>0 ? state.maxKnots/1.94384 : throttle<0 ? -6.1 : 0
  const rate=brake ? 1.95 : throttle*state.v<0 ? 1.1 : throttle ? .42 : .225
  state.v=damp(state.v,target,rate,dt)
  if(!throttle && Math.abs(state.v)<.06) state.v=0
  const authority=Math.tanh(state.v*.26)*(.69-.013*Math.min(18,Math.abs(state.v)))
  state.turn=damp(state.turn,state.rudder*authority,2.7,dt)
  state.yaw+=state.turn*dt
  const course=state.yaw-state.turn*.43
  state.x+=Math.sin(course)*state.v*dt
  state.z-=Math.cos(course)*state.v*dt
  collide()
}
const gaze=V(),position=V()
let heave=0,trim=0,heel=0
function pose(dt){
  const {x,z,yaw,v,turn}=state
  const sin=Math.sin(yaw),cos=Math.cos(yaw)
  const {probe,lateral,response,pitchLimit,heelLimit}=spec
  const bow=height(x+probe*sin,z-probe*cos,t),stern=height(x-probe*sin,z+probe*cos,t)
  const port=height(x-lateral*cos,z-lateral*sin,t),starboard=height(x+lateral*cos,z+lateral*sin,t)
  const mean=(height(x,z,t)*2+bow+stern+port+starboard)/6
  heave=damp(heave,mean,9-6.65*wx.gale,dt*response)
  trim=damp(trim,clamp((bow-stern)/(2*probe),-pitchLimit,pitchLimit),6.8-4.46*wx.gale,dt*response)
  heel=damp(heel,clamp((starboard-port)/(2*lateral),-heelLimit,heelLimit),4.5-2.47*wx.gale,dt*response)
  boat.position.set(x,heave,z)
  const visualSpeed=Math.min(18,v)
  const roll=heel+turn*visualSpeed*.019*response
  boat.rotation.set(trim+visualSpeed*.0026*response,-yaw,spec.platform?clamp(roll,-heelLimit,heelLimit):roll,'YXZ')
  boat.updateMatrixWorld()
  model.animate(t,Math.abs(visualSpeed))
  if(cinematic.isActive()){
    cinematic.update(dt,t,camera)
  }else if(menu.getState()==='menu'||menu.getState()==='loading'){
    const angle=.48+.28*Math.sin(t*.077)
    camera.position.set(-50+68*Math.sin(angle),17+2*Math.cos(t*.09),-43+68*Math.cos(angle))
    camera.lookAt(-64,5,-56)
  }else if(!player.active){
    driveCamera(visualSpeed,dt)
  }
  if(player.active&&!paused){
    const wasOnDeck=player.deck
    const moveLocked=fishing.movementLocked
    const waterEnv={dusk,cloudiness:wx.cover,fogColor:scene.fog.color,
      fogDensity:scene.fog.density,linearOutput:postfx.linearOutput.value}
    player.update(dt,t,camera,moveLocked,fishing.active,waterEnv)
    if(wasOnDeck&&!player.deck)cancelThrowCharge()
    if(fishing.active&&!player.fishingDeck)fishing.toggle(false)
    const turn=player.yaw-(prevCamYaw??player.yaw)
    const inertia={dYaw:Math.atan2(Math.sin(turn),Math.cos(turn)),
      dPitch:player.pitch-(prevCamPitch??player.pitch),...player.getVelocity()}
    prevCamYaw=player.yaw
    prevCamPitch=player.pitch
    fishing.update(dt,t,state,camera,inertia)
    const handVisible=!fishing.active&&hudElement.dataset.camera==='fp'
    hand.update(dt,t,camera,player.stride,handVisible,inertia)
    const hideJump=hudElement.dataset.location==='tower'
    if(jumpBtn.hidden!==hideJump)jumpBtn.hidden=hideJump
    syncTouchButtons()
  }
  const focus=player.active?camera.position:boat.position
  sun.target.position.copy(focus).divideScalar(texelSize).round().multiplyScalar(texelSize)
  lighting(dt)
  sternLamp.intensity=spec.lamp[3]*Math.max(dusk,wx.mist,wx.gale)
}
function driveCamera(visualSpeed,dt){
  const {x,z,yaw}=state
  const sin=Math.sin(yaw),cos=Math.cos(yaw)
  if(!drag && Math.abs(state.v)>.7 && mode!==1) orbit=damp(orbit,0,1.45,dt)
  const angle=yaw+orbit
  if(mode===1){
    const [forward,eye]=spec.bridge
    if(spec.platform)boat.localToWorld(position.set(0,eye,-forward))
    else position.set(x+sin*forward,eye+heave*.81+trim*1.6,z-cos*forward)
    gaze.set(position.x+Math.sin(angle)*45,position.y-9.7-tilt*20,position.z-Math.cos(angle)*45)
  }else{
    const distance=(mode===0?spec.follow+Math.abs(visualSpeed)*.22:spec.overhead)*zoom*Math.max(1,Math.min(1.62,.86/camera.aspect))
    const elevation=mode===0?.274+tilt:1.12+tilt*.5
    const behind=Math.cos(elevation)*distance
    position.set(x-Math.sin(angle)*behind,spec.boomY+distance*Math.sin(elevation),z+Math.cos(angle)*behind)
    gaze.set(x+Math.sin(angle)*4,spec.targetY,z-Math.cos(angle)*4)
    // Shorten the boom when land would hide the vessel.
    for(let i=1;i<=20;i++){
      const k=i/20
      const px=x+(position.x-x)*k,pz=z+(position.z-z)*k
      const blocked=land.some(a=>Math.abs(px-a.x)<a.r*1.3 && Math.abs(pz-a.z)<a.r*1.3 &&
        position.y*k<a.h+4 && Math.hypot(px-a.x,pz-a.z)<a.radius(Math.atan2(px-a.x,pz-a.z))*.94)
      if(blocked){
        const scale=Math.max(.18,k-.08)
        position.set(x+(position.x-x)*scale,Math.max(11,position.y),z+(position.z-z)*scale)
        break
      }
    }
  }
  camera.position.copy(position)
  camera.lookAt(gaze)
}

let audio,engine,wind,master,motor,waterNoise,seaFilter
let soundOn=true
function ensureAudio(){
  if(!window.AudioContext)return
  if(!audio){
    audio=new AudioContext()
    master=audio.createGain()
    master.gain.value=soundOn?.31:0
    master.connect(audio.destination)
    engine=audio.createOscillator()
    engine.type='triangle'
    motor=audio.createGain()
    motor.gain.value=0
    engine.connect(motor).connect(master)
    engine.start()
    waterNoise=audio.createBuffer(1,3*audio.sampleRate,audio.sampleRate)
    const samples=waterNoise.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
    const source=audio.createBufferSource()
    source.buffer=waterNoise
    source.loop=true
    const filter=seaFilter=audio.createBiquadFilter()
    filter.type='lowpass'
    filter.frequency.value=1150
    wind=audio.createGain()
    wind.gain.value=0
    source.connect(filter).connect(wind).connect(master)
    source.start()
  }
  ambience.attach(audio,master)
  if(soundOn)audio.resume().catch(()=>{})
}
function toggleSound(){
  setSound(!soundOn)
  ensureAudio()
}
function setSound(on){
  soundOn=on
  ambience.setMuted(!on)
  if(audio)master.gain.value=on?.31:0
  el('audio').setAttribute('aria-pressed',String(on))
  el('audio').setAttribute('aria-label',on?'Sesi kapat':'Sesi aç')
  el('sound').setAttribute('d',on?'M16 8q4 4 0 8M19 5q7 7 0 14':'m16 10 5 5m0-5-5 5')
  if(!on&&audio)audio.suspend().catch(()=>{})
}
function beep(start,end,duration,delay=0){
  if(!audio || audio.state!=='running')return
  const note=audio.createOscillator(),gain=audio.createGain()
  const at=audio.currentTime+delay
  note.frequency.setValueAtTime(start,at)
  note.frequency.exponentialRampToValueAtTime(end,at+duration)
  gain.gain.setValueAtTime(.21,at)
  gain.gain.exponentialRampToValueAtTime(.001,at+duration)
  note.connect(gain).connect(master)
  note.start(at)
  note.stop(at+duration)
}
function stepSound(kind,intensity=1){
  if(!audio || audio.state!=='running')return
  const at=audio.currentTime
  const v=Math.min(1,Math.max(.18,intensity))
  const vary=.92+Math.random()*.16
  function tone(f0,f1,dur,vol,type='sine',delay=0){
    const osc=audio.createOscillator(),gain=audio.createGain()
    osc.type=type
    osc.frequency.setValueAtTime(f0*vary,at+delay)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20,f1*vary),at+delay+dur)
    gain.gain.setValueAtTime(vol*v,at+delay)
    gain.gain.exponentialRampToValueAtTime(.0008,at+delay+dur)
    osc.connect(gain).connect(master)
    osc.start(at+delay)
    osc.stop(at+delay+dur+.01)
  }
  function burst(freq,q,dur,vol,delay=0){
    if(!waterNoise)return
    const src=audio.createBufferSource(),flt=audio.createBiquadFilter(),gain=audio.createGain()
    src.buffer=waterNoise
    flt.type='bandpass'
    flt.frequency.setValueAtTime(freq*vary,at+delay)
    flt.Q.value=q
    gain.gain.setValueAtTime(vol*v,at+delay)
    gain.gain.exponentialRampToValueAtTime(.0008,at+delay+dur)
    src.connect(flt).connect(gain).connect(master)
    src.start(at+delay,Math.random()*2,dur+.02)
  }
  if(kind==='door'){
    tone(138,58,.19,.28,'triangle')
    burst(360,1.2,.12,.38)
    tone(430,275,.23,.045,'triangle',.035)
    burst(2350,2,.05,.28,.13)
    return
  }
  if(kind==='sharkAlert'){
    tone(96,51,1.15,.34,'triangle')
    tone(103,46,1.45,.32,'triangle',.29)
    burst(156,.8,1.3,.47)
    return
  }
  if(kind==='bite'){
    tone(158,34,.21,.41,'triangle')
    burst(740,1.1,.095,.74)
    burst(1830,.55,.46,.71,.04)
    return
  }
  if(kind==='thunder'){
    burst(132,.8,2.6,1.65);burst(480,.67,.53,.6)
    tone(74,26,2.95,.44);burst(85,.65,2.3,1.23,.42)
    return
  }
  if(kind==='wave'){
    burst(570,.46,1.4,.85);burst(1950,.56,.87,.36,.12)
    return
  }
  if(kind==='wood'){
    tone(112,48,.062,.16,'triangle')
    burst(880,1.4,.032,.07)
  }else if(kind==='stone'){
    tone(185,78,.044,.12,'triangle')
    burst(1950,2.2,.024,.08)
  }else if(kind==='sand'){
    tone(74,38,.055,.07,'sine')
    burst(1150,.9,.072,.11)
  }else if(kind==='grass'){
    tone(82,42,.052,.07,'sine')
    burst(1650,1.2,.058,.085)
  }else if(kind==='wade'){
    tone(220,120,.085,.09,'sine')
    burst(1100,.7,.11,.14)
  }else if(kind==='swim'){
    burst(540,.6,.18,.12)
  }else if(kind==='splash'){
    tone(235,55,.26,.15,'sine')
    burst(680,.55,.29,.22)
  }else if(kind==='jump'){
    tone(142,225,.085,.13,'triangle')
  }else if(kind==='mantle'){
    tone(104,162,.075,.14,'triangle')
    burst(950,1.2,.06,.09,.04)
  }else if(kind==='land'){
    tone(118,42,.095,.22,'triangle')
    burst(780,1.0,.055,.12)
  }else if(kind==='slot'){
    tone(420,580,.035,.07,'triangle')
  }else if(kind==='eat'){
    burst(1320,1.4,.06,.16)
    burst(960,1.1,.07,.14,.09)
  }else if(kind==='drink'){
    tone(320,520,.09,.09,'sine')
    tone(370,610,.09,.08,'sine',.1)
  }else if(kind==='drop'){
    tone(185,84,.085,.13,'triangle')
  }
}
function bump(){
  if(!audio || audio.state!=='running') return
  const note=audio.createOscillator(),gain=audio.createGain()
  note.frequency.value=100
  note.frequency.exponentialRampToValueAtTime(31,audio.currentTime+.28)
  gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.35)
  note.connect(gain).connect(master)
  note.start()
  note.stop(audio.currentTime+.36)
}
function overlay(which){
  if(cinematic.isActive()||menu.getState()==='loading'||menu.getState()==='menu')return
  if(which==='pause'){
    menu.openSettings(false)
  }else if(which==='map'){
    mapOpen=true
    menu.setState('paused')
    el('overlay').hidden=false
    el('panel').hidden=true
    el('atlas').hidden=false
    chart(player.active?player.view:state,true,player.discovered)
  }else{
    if(!mapOpen&&!saveSpeed())return
    mapOpen=false
    el('atlas').hidden=true
    menu.closeSettings()
  }
}
function changeCamera(){
  if(player.active){
    if(fishing.active){toast('Olta eldeyken birinci şahıs aktif');return}
    renderer.shadowMap.needsUpdate=true
    player.toggleCamera()
    return
  }
  renderer.shadowMap.needsUpdate=true
  mode=(mode+1)%3
  zoom=1;orbit=0;tilt=0
  resize()
  toast(cameras[mode])
}
el('pause').onclick=()=>overlay('pause')
// menu.js owns resume, backdrop and Escape for start-menu settings.
el('overlay').onclick=e=>{
  if(menu.getState()==='paused'&&(e.target===e.currentTarget||e.target===el('resume')))overlay()
}
el('chart').onclick=()=>overlay('map')
el('atlas').onclick=()=>overlay()
el('cam').onclick=changeCamera
el('audio').onclick=toggleSound
setSound(soundOn)
el('restart').onclick=()=>{
  returnToPort()
  respawn()
  orbit=tilt=0;mode=1;zoom=1
  overlay()
}
const arrows={ArrowUp:'KeyW',ArrowDown:'KeyS',ArrowLeft:'KeyA',ArrowRight:'KeyD'}
const drive=['KeyW','KeyA','KeyS','KeyD','Space']
window.addEventListener('keydown',e=>{
  if(cinematic.isActive()){
    if(e.code==='Space'||e.code==='Escape'){
      e.preventDefault()
      if(!e.repeat)cinematic.skip()
    }
    return
  }
  if(menu.getState()==='loading'||menu.getState()==='menu')return
  if(paused&&e.target!==limit&&e.code!=='Escape'&&!(mapOpen&&e.code==='KeyM'))return
  if(e.target.tagName==='SELECT'&&e.key!=='Escape')return
  if(e.target===limit){
    if(e.key==='Enter'){e.preventDefault();overlay()}
    else if(e.key==='Escape'){limit.value=state.maxKnots;overlay()}

    return
  }
  if(e.ctrlKey||e.metaKey||e.altKey) return
  const key=player.active?e.code:arrows[e.code]||e.code
  if(player.active&&key==='Space'){
    e.preventDefault()
    if(!e.repeat)jump()
    return
  }
  if(player.active && (key.startsWith('Arrow')||key.startsWith('Shift'))&&!paused){
    e.preventDefault()
    keys.add(key)
  }
  if(key==='KeyQ'&&player.active&&!paused){
    e.preventDefault()
    if(!e.repeat){
      if(fishing.active)fishing.input(true,state)
      else startThrowCharge()
    }
    return
  }
  if(player.active&&!paused&&(e.code==='Digit1'||e.code==='Digit2'||e.code==='Digit3'||e.code==='Digit4')){
    e.preventDefault()
    if(!e.repeat){
      const idx=Number(e.code[5])-1
      if(looseHeld)storeLoose(idx)
      else if(hotbar.handleNumberKey(idx))stepSound('slot',.6)
    }
    return
  }
  if(player.active&&!paused&&(key==='Tab'||key==='KeyI'||key==='KeyJ')){
    e.preventDefault()
    if(!e.repeat)toggleInventory(undefined,key==='KeyJ'?'fish':undefined)
    return
  }
  if(drive.includes(key)){
    e.preventDefault()
    if(!paused)keys.add(key)
  }
  if(e.repeat)return
  if(key==='Escape')overlay(paused?null:'pause')
  else if(key==='KeyM')overlay(mapOpen?null:'map')
  else if(paused)return
  else if(key==='KeyE')switchDeck()
  else if(key==='KeyF')equip()
  else if(key==='KeyX'&&player.active)player.toggleCrouch()
  else if(key==='KeyR'&&fishing.active)fishing.cancel()
  else if(key==='KeyR'&&player.active)consumeHeld()
  else if(key==='KeyC')changeCamera()
  else if(key==='KeyB')skySystem.cycleMode()
  else if(key==='KeyT')changeLight()
  else if(key==='KeyV')toggleSound()
  else if(key==='KeyH')el('hud').hidden=!el('hud').hidden
  else if(key==='Enter' && e.target===el('chart'))overlay('map')
})
window.addEventListener('keyup',e=>{
  keys.delete(e.code)
  keys.delete(arrows[e.code]||e.code)
  if(e.code==='Space'&&player.active)player.releaseJump()
  if(e.code==='KeyQ'){
    if(fishing.active&&!paused)fishing.input(false,state)
    else releaseThrowCharge()
  }
})
window.addEventListener('blur',()=>{
  keys.clear()
  drag=null
  resetStick()
  player.releaseJump()
  fishing.release()
  cancelThrowCharge()
  prevCamYaw=prevCamPitch=null
})
window.addEventListener('pointercancel',e=>{
  if(drag&&e.pointerId===drag.id)drag=null
  if(e.pointerType!=='touch')fishing.release()
})
document.addEventListener('visibilitychange',()=>{if(!paused&&document.hidden && (player.active||Math.abs(state.v)>.1))overlay('pause')})
for(const button of document.querySelectorAll('[data-key]')){
  button.onpointerdown=e=>{
    if(paused)return
    button.setPointerCapture(e.pointerId)
    keys.add(button.dataset.key)
    button.classList.add('pressed')
  }
  button.onlostpointercapture=()=>{
    keys.delete(button.dataset.key)
    button.classList.remove('pressed')
  }
}
const touchQuery=window.matchMedia?.('(pointer: coarse)')
function enableTouchUI(on){document.body.classList.toggle('is-touch',!!on)}
enableTouchUI(touchQuery?.matches)
touchQuery?.addEventListener?.('change',e=>{if(e.matches)enableTouchUI(true)})
window.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')enableTouchUI(true)},{passive:true})

const touchStick=el('touchStick'),touchKnob=el('touchStickKnob')
const touchJump=el('touchJump'),touchCrouch=el('touchCrouch')
const touchFish=el('touchFish'),touchFishLabel=el('touchFishLabel')
const touchUse=el('touchUse'),touchThrow=el('touchThrow')
const touchBag=el('touchBag'),touchPause=el('touchPause')
let stickId=null,stickX=0,stickY=0,stickSprint=false
let fishTouchId=null,throwTouchId=null
function resetStick(){
  stickId=null
  stickX=stickY=0
  stickSprint=false
  player.setAnalogMove(0,0,false)
  if(touchKnob)touchKnob.style.transform='translate(0px,0px)'
  touchStick?.classList.remove('active','sprinting')
}
function updateStickFromPoint(clientX,clientY){
  if(!touchStick)return
  const rect=touchStick.getBoundingClientRect()
  const maxR=Math.max(24,rect.width*.36)
  const dx=clientX-(rect.left+rect.width*.5)
  const dy=clientY-(rect.top+rect.height*.5)
  const dist=Math.hypot(dx,dy)
  const clamped=Math.min(dist,maxR)
  const ang=Math.atan2(dy,dx)
  const cx=dist>0?Math.cos(ang)*clamped:0
  const cy=dist>0?Math.sin(ang)*clamped:0
  const rawMag=Math.min(1,dist/maxR)
  const dead=.12
  if(rawMag<=dead){
    stickX=stickY=0
    stickSprint=false
  }else{
    const scaled=(rawMag-dead)/(1-dead)
    const nx=dist>0?dx/dist:0
    const ny=dist>0?-dy/dist:0
    stickX=nx*scaled
    stickY=ny*scaled
    stickSprint=rawMag>=.82
  }
  if(touchKnob)touchKnob.style.transform=`translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`
  touchStick.classList.toggle('active',rawMag>dead)
  touchStick.classList.toggle('sprinting',stickSprint)
  player.setAnalogMove(stickX,stickY,stickSprint)
}
if(touchStick){
  touchStick.onpointerdown=e=>{
    if(paused)return
    e.preventDefault()
    e.stopPropagation()
    try{touchStick.setPointerCapture(e.pointerId)}catch{}
    stickId=e.pointerId
    updateStickFromPoint(e.clientX,e.clientY)
  }
  touchStick.onpointermove=e=>{
    if(e.pointerId!==stickId)return
    e.preventDefault()
    updateStickFromPoint(e.clientX,e.clientY)
  }
  const endStick=e=>{if(e.pointerId===stickId)resetStick()}
  touchStick.onpointerup=endStick
  touchStick.onpointercancel=endStick
  touchStick.onlostpointercapture=endStick
}
if(touchJump){
  touchJump.onpointerdown=e=>{
    if(paused)return
    e.preventDefault()
    e.stopPropagation()
    try{touchJump.setPointerCapture(e.pointerId)}catch{}
    touchJump.classList.add('pressed')
    jump()
  }
  const endJump=()=>{touchJump.classList.remove('pressed');player.releaseJump()}
  touchJump.onpointerup=endJump
  touchJump.onpointercancel=endJump
  touchJump.onlostpointercapture=endJump
}
if(touchCrouch){
  touchCrouch.onpointerdown=e=>{
    if(paused)return
    e.preventDefault()
    e.stopPropagation()
    player.toggleCrouch()
  }
}
if(touchFish){
  touchFish.onpointerdown=e=>{
    if(paused)return
    e.preventDefault()
    e.stopPropagation()
    if(fishing.hasHookedFish){equip();return}
    try{touchFish.setPointerCapture(e.pointerId)}catch{}
    fishTouchId=e.pointerId
    touchFish.classList.add('pressed')
    fishing.input(true,state)
  }
  const endFish=e=>{
    if(e.pointerId!==fishTouchId)return
    fishTouchId=null
    touchFish.classList.remove('pressed')
    if(!paused)fishing.input(false,state)
  }
  touchFish.onpointerup=endFish
  touchFish.onpointercancel=endFish
  touchFish.onlostpointercapture=endFish
}
if(touchUse){
  touchUse.onpointerdown=e=>{
    if(paused||!player.active)return
    e.preventDefault()
    e.stopPropagation()
    consumeHeld()
  }
}
if(touchThrow){
  touchThrow.onpointerdown=e=>{
    if(paused)return
    e.preventDefault()
    e.stopPropagation()
    try{touchThrow.setPointerCapture(e.pointerId)}catch{}
    throwTouchId=e.pointerId
    touchThrow.classList.add('pressed')
    startThrowCharge()
  }
  touchThrow.onpointerup=e=>{
    if(e.pointerId!==throwTouchId)return
    throwTouchId=null
    touchThrow.classList.remove('pressed')
    releaseThrowCharge()
  }
  const cancelTouchThrow=e=>{
    if(e.pointerId!==throwTouchId)return
    throwTouchId=null
    touchThrow.classList.remove('pressed')
    cancelThrowCharge()
  }
  touchThrow.onpointercancel=cancelTouchThrow
  touchThrow.onlostpointercapture=cancelTouchThrow
}
if(touchBag)touchBag.onclick=()=>{if(!paused&&player.active)toggleInventory()}
if(touchPause)touchPause.onclick=()=>overlay(paused?null:'pause')
function syncTouchButtons(){
  if(touchBag)touchBag.hidden=!player.active
  if(touchJump)touchJump.hidden=player.inTower
  if(touchCrouch){
    touchCrouch.hidden=player.wet||player.inTower
    touchCrouch.classList.toggle('active',player.crouching)
    touchCrouch.setAttribute('aria-pressed',String(player.crouching))
  }
  if(touchFish){
    touchFish.hidden=!fishing.active
    if(fishing.active){
      const label=fishing.hasHookedFish?'Sal':fishing.phase==='bite'?'Çek!':fishing.phase==='fight'?'Sar':'Olta'
      if(touchFishLabel&&touchFishLabel.textContent!==label)touchFishLabel.textContent=label
      touchFish.classList.toggle('is-release',fishing.hasHookedFish)
    }
  }
  const heldItem=looseHeld||hotbar.getActiveItem()
  if(touchUse)touchUse.hidden=fishing.active||!(heldItem&&(heldItem.category==='grocery'||heldItem.category==='bakery'))
  if(touchThrow)touchThrow.hidden=!canThrowCurrentItem()
}

canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
  if(paused)return
  if(e.pointerType==='touch'){
    if(drag)return
    try{canvas.setPointerCapture(e.pointerId)}catch{}
    drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    return
  }
  if(e.button===2 && player.active){
    try{canvas.setPointerCapture(e.pointerId)}catch{}
    drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    return
  }
  if(e.button!==0)return
  if(player.active&&fishing.active){
    fishing.input(true,state)
    return
  }
  if(player.active && e.pointerType==='mouse'){
    if(consumeHeld())return
    if(canvas.requestPointerLock && document.pointerLockElement!==canvas){
      const fallback=()=>toast('Sürükleyerek veya ok tuşlarıyla bak')
      try{canvas.requestPointerLock()?.catch(fallback)}catch{fallback()}
    }
  }
  try{canvas.setPointerCapture(e.pointerId)}catch{}
  drag={id:e.pointerId,x:e.clientX,y:e.clientY}
}
window.addEventListener('pointerup',e=>{
  if(e.pointerType!=='touch'&&e.button===0&&fishing.active&&!paused)fishing.input(false,state)
  if(drag&&e.pointerId===drag.id)drag=null
})
let captured=false
document.addEventListener('pointerlockchange',()=>{
 const was=captured
 captured=document.pointerLockElement===canvas
 if(captured&&paused){captured=false;document.exitPointerLock();return}
 if(was&&!captured&&!paused&&player.active)overlay('pause')
})
function lookWithFishing(dx,dy){
  if(fishing.movementLocked){
    fishing.addMouseDelta?.(dx,dy)
    player.look(dx*.14,dy*.14)
  }else{
    player.look(dx,dy)
  }
}
document.addEventListener('mousemove',e=>{
  if(document.pointerLockElement===canvas && player.active && !paused){
    lookWithFishing(e.movementX,e.movementY)
  }
})
canvas.onpointermove=e=>{
  if(paused||!drag||e.pointerId!==drag.id||document.pointerLockElement===canvas)return
  if(player.active){
    lookWithFishing((e.clientX-drag.x)*1.7,(e.clientY-drag.y)*1.7)
    drag.x=e.clientX;drag.y=e.clientY
    return
  }
  orbit+=.006*(drag.x-e.clientX)
  if(mode!==1) orbit=Math.atan2(Math.sin(orbit),Math.cos(orbit))
  tilt=clamp(tilt+(e.clientY-drag.y)*.004,-.21,.62)
  drag.x=e.clientX;drag.y=e.clientY
}
canvas.onlostpointercapture=e=>{if(drag&&e.pointerId===drag.id)drag=null}
canvas.onwheel=e=>{
  if(paused)return
  e.preventDefault()
  if(!el('inventory').hidden){
    el('inventory').scrollTop+=e.deltaY
    return
  }
  if(player.active){
    if(hudElement.dataset.camera!=='tp'){
      hotbar.cycle(e.deltaY>0?1:-1)
      stepSound('slot',.45)
    }else player.zoomCamera(e.deltaY)
  }else zoom=clamp(zoom*Math.exp(e.deltaY*.001),.71,1.8)
}
canvas.ondblclick=()=>{if(paused)return;zoom=1;orbit=tilt=0}
player.embark()
refreshMode()
function updateAmbience(dt){
  const {x,y,z}=player.active?player.getPlayerPose():boat.position
  const {island,distance}=islandAt(x,z)
  const townDistance=island===land[0]
    ?Math.min(Math.hypot(x+55,z+107),Math.hypot(x+50,z+66))
    :island?.town?Math.hypot(x-island.x,z-island.z):Infinity
  ambience.update(dt,t,{
    x,y,z,onLand:player.active&&player.grounded&&!player.deck,inWater:player.wet||player.wading,
    onDeck:!player.active||player.deck,distToShore:distance,treeDensity:canopyDensity(x,z,14),
    townWeight:1-T.MathUtils.smoothstep(townDistance,14,48),
    dusk,gale:wx.gale,rain:wx.rain,speed:player.active?player.speed:Math.abs(state.v)
  })
}
function renderFrame(dt){
  const frozen=menu.getState()==='paused'
  if(!frozen)advance(dt)
  updateAmbience(dt)
  if(frozen&&!redraw)return
  redraw=false
  sunDir.subVectors(sun.position,sun.target.position).normalize()
  const hdrOn=graphics.hdr==='on'
  if(hdrOn)scene.environmentIntensity=.16*(1-.55*Math.max(dusk,wx.gale,wx.mist))
  environment.update(t,dusk,camera,hdrOn)
  sea.prepare(camera,t,state,foam.mesh,dusk)
  if(!postfx.active)renderer.render(scene,camera)
  else postfx.render(camera,sunDir,dusk,wx)
  if(!paused)fishing.draw(renderer,dusk)
  if(!paused)hand.draw(renderer,dusk)
  if(!paused)hud(player.active?player.view:state)
}
function advance(dt){
  updateDoors(dt)
  if(renderer.shadowMap.enabled&&++frameIndex%shadowInterval===0)renderer.shadowMap.needsUpdate=true
  t+=dt
  scene.userData.bakery?.update(t)
  skySystem.evolve(dt)
  if(!paused){
    elapsed+=dt
    while(elapsed>=1/120){
      step(1/120)
      elapsed-=1/120
    }
    if(player.active){
      const scale=dt*650
      const ax=(keys.has('ArrowRight')-keys.has('ArrowLeft'))*scale
      const ay=(keys.has('ArrowDown')-keys.has('ArrowUp'))*scale
      if(ax||ay)lookWithFishing(ax,ay)
    }
    if(throwCharging){
      throwCharge=Math.min(1,throwCharge+dt/THROW_CHARGE_TIME)
      updateThrowMeter()
    }
  }
  pose(dt)
  if(!paused){
    physics.step(dt,h=>worldItems.substep(h,t))
    worldItems.syncVisuals(dt,t)
    shark.update(dt,t,false)
    if(player.active&&player.wet)dryTime=0
    else if(hp<maxHp){
      dryTime+=dt
      if(dryTime>=3)hp=Math.min(maxHp,hp+8*dt)
    }
    updateHealth(hp,maxHp,shark.active)
  }
  skySystem.update(dt,t,camera,sun,ambient,stepSound)
  // Ocean owns the ribbon, including its lighting uniforms, resets and effects level.
  foam.update(dt,t,state,camera.position)
  if(audio){
    const power=Math.min(1,Math.abs(state.v)/16)
    engine.frequency.value=43+power*49+Math.sin(t*25)*1.5
    motor.gain.value=player.active?0:.18+.31*power
    const wash=.5+.5*Math.sin(t*1.62+.48*Math.sin(camera.position.x*.28+camera.position.z*.11))
    const rush=wash*wash*(.7+.3*Math.sin(.54*t))
    seaFilter.frequency.setTargetAtTime(610+power*1590+1080*rush+2600*wx.rain,audio.currentTime,.16)
    wind.gain.setTargetAtTime(.125+power*.32+.18*rush+wx.rain*.16+wx.gale*.15-.07*wx.mist,audio.currentTime,.12)
  }
}
await stage(84,'Gölgeler ve deniz derleniyor...')
pose(0)
renderer.compile(scene,camera)
const clock=new T.Clock()
for(let i=0;i<2;i++){
  await nextFrame()
  renderFrame(Math.min(.1,clock.getDelta()))
}
window.__PRUVA_DEBUG__=Object.freeze({
  menu:menu.getState,cinematic:cinematic.getPhase,ambience:ambience.getState,
  hotbar:hotbar.getState,
  hotbarApi:Object.freeze({
    select:hotbar.select,addItem:hotbar.addItem,consumeSelected:hotbar.consumeSelected,
    dropSelected:hotbar.dropSelected,toggleBackpack:hotbar.toggleBackpack,
    handleNumberKey:hotbar.handleNumberKey,
    putIntoSlot:hotbar.putIntoSlot,popSelectedOne:hotbar.popSelectedOne,
    inspectFish:hotbar.inspectFish,countFish:hotbar.countFish
  }),
  physics:Object.freeze({
    getHp:()=>hp,
    setHp:v=>{hp=clamp(v,1,maxHp);updateHealth(hp,maxHp,shark.active);return hp},
    getStats:()=>physics.getStats(),
    getWorldItems:()=>worldItems.getDebugItems(),
    getLooseHeld:()=>looseHeld?{...looseHeld}:null,
    spawnItem:opts=>worldItems.spawnItem(opts),
    setModes:m=>applyPhysicsModes(m),
    getModes:()=>({...physicsModes}),
    fishingPhase:()=>fishing.phase,
    hasHookedFish:()=>fishing.hasHookedFish,
    debugCatch(idx,w){
      if(!fishing.active&&player.canFish)equip()
      return fishing.debugCatch(idx,w)
    },
    releaseHookedFish:()=>fishing.releaseHookedFish(),
    pickupItemByUid(uid){
      const item=takeWorldItem(uid)
      if(item==='blocked')return null
      beep(580,920,.08)
      return item
    },
    startThrowCharge,releaseThrowCharge,
    getSellPreview:()=>fishSellProvider.inspect(),
    sellFishAtCounter:()=>fishSellProvider.sell()
  }),
  fishing:Object.freeze({
    getUiStyle:()=>fishing.uiStyle,
    setUiStyle:s=>{const r=fishing.setUiStyle(s);syncFishingUiStyleUI();return r},
    getState:()=>fishing.getDebugState(),
    forceNextSpecies:s=>fishing.forceNextSpecies(s),
    debugCatch:(s,w)=>fishing.debugCatch(s,w),
    releaseHookedFish:()=>fishing.releaseHookedFish()
  }),
  bakery:Object.freeze({
    getInfo(){
      const b=scene.userData.bakery
      if(!b)return null
      const items=b.getItems()
      return {center:b.getCenter(),ahmetSpot:b.getAhmetSpot(),itemsCount:items.length,items}
    },
    takeCode(code){
      if(blockHookedPickup())return null
      const taken=scene.userData.bakery?.pickByCode(code)
      if(!taken)return null
      equipLoose({...taken,...itemMeta(taken.id)})
      return taken
    },
    talkAhmet(){
      const info=environment.villagers.bakerInfo?.()
      return info?{info,msg:onTalkBaker(player.getPlayerPose())}:null
    },
    getAhmetInfo:()=>environment.villagers.bakerInfo?.()??null
  }),
  waterFoam:()=>player.getWaterFoamInfo?.()??null,
  shark:Object.freeze({
    getState:()=>({active:shark.active,mode:shark.mode,dist:shark.dist,dryTimer:shark.dryTimer,
      wet:player.wet,inSea:player.inSea,wetTime:player.wetTime})
  }),
  hud:Object.freeze({
    getHealthState:()=>getHealthUIState(),
    openTab:(tab='fish')=>toggleInventory(true,tab)
  }),
  touch:Object.freeze({
    setEnabled:enableTouchUI,
    setStick:(x=0,y=0,s=false)=>{stickX=x;stickY=y;stickSprint=!!s;player.setAnalogMove(x,y,s)},
    getState:()=>({isTouch:document.body.classList.contains('is-touch'),stickX,stickY,stickSprint})
  }),
  getCamera:()=>({...camera.position,fov:camera.fov}),
  wakeTrail:foam.trail.getDebugInfo,getVillagers:()=>({miller:environment.villagers.millerInfo()}),
  getState:()=>({...state,spec:spec.id,hp}),
  getPlayer:()=>({...player.getPlayerPose(),active:player.active,deck:player.deck,
    grounded:player.grounded,cameraMode:player.cameraMode,inTower:player.inTower}),
  teleportFeet(x,y,z){
    if(paused||!player.teleportFeet(x,y,z))return false
    Object.assign(state,stopped)
    refreshMode()
    return true
  }
})
el('startMenu').inert=false
menu.ready()
function frame(){
  renderFrame(Math.min(.1,clock.getDelta()))
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
}
boot()

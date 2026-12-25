import {shops,unlocked,balance} from './market.js'
import {land,marks,seaBounds} from './world.js'
import {tau} from './mesh.js'
export const el=id=>document.getElementById(id)
const suppressed=()=>document.body.matches('.inCinematic,.state-loading,.state-menu,.state-intro')
const health=el('healthWrap'),healthFill=el('healthFill'),healthText=el('healthText')
let shownHp,shownMax,shownDanger,healthColor
export function updateHealth(hp,maxHp,danger){
  if(suppressed())return
  if(shownDanger!==danger){
    health.classList.toggle('danger',danger)
    shownDanger=danger
  }
  const value=Math.ceil(hp)
  if(value===shownHp&&maxHp===shownMax)return
  if(shownMax!==maxHp)health.setAttribute('aria-valuemax',maxHp)
  health.setAttribute('aria-valuenow',value)
  healthText.textContent=value+' / '+maxHp
  healthFill.style.transform='scaleX('+value/maxHp+')'
  const color=value<35?'#ff5a47':value<60?'#ffcb65':'#3de0b4'
  if(color!==healthColor)health.style.setProperty('--hp',color)
  healthColor=color
  shownHp=value
  shownMax=maxHp
}
export function flashDamage(){
  if(suppressed())return
  el('damageFlash').animate([{opacity:0},{opacity:1,offset:.09},{opacity:0}],{duration:490})
}
const white='#f7fcff',amber='#ffcf6b',navy='#07293f'
const place=el('place'),cash=el('cash'),notice=el('notice')
const face=document.createElement('canvas')
face.width=face.height=440
const dial=el('speed').getContext('2d')
const compass=el('compass').getContext('2d')
const small=el('chart').getContext('2d'),large=el('atlas').getContext('2d')
function line(c,x1,y1,x2,y2,color,w){
  c.strokeStyle=color
  c.lineWidth=w
  c.beginPath()
  c.moveTo(x1,y1)
  c.lineTo(x2,y2)
  c.stroke()
}
function circle(c,r,color,w=0,a=0,b=tau){
  c.beginPath()
  c.arc(0,0,r,a,b)
  if(w){
    c.strokeStyle=color
    c.lineWidth=w
    c.stroke()
  }else{
    c.fillStyle=color
    c.fill()
  }
}
function label(c,text,x,y,size,color=white,weight=600){
  c.font=weight+' '+size+'px "Segoe UI", sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillStyle=color
  c.fillText(text,x,y)
}
function base(c){
  c.setTransform(2,0,0,2,220,220)
  c.clearRect(-110,-110,220,220)
  circle(c,106,'#04293ed6')
  circle(c,105,'#efffffab',1.4)
  circle(c,100,'#d8faff33',1)
}
const start=.76*Math.PI,span=1.48*Math.PI
let dialLimit,lastKnots,lastRudder,lastSign,lastReverse
function drawFace(top){
  const c=face.getContext('2d')
  base(c)
  circle(c,86,'#6998a7a0',5,start,start+span)
  for(let i=0;i<=32;i++){
    const a=start+i*span/32
    const x=Math.cos(a),y=Math.sin(a)
    const major=i%4===0
    line(c,x*80,y*80,x*(major?71:76),y*(major?71:76),major?white:'#aec8d8',major?2:1)
    if(i%8===0) label(c,i*top/32,x*61,y*61,11)
  }
  label(c,'DÜMEN',0,57,10,'#c9e4ed')
  line(c,-42,73,42,73,'#86abb5',2)
  line(c,0,68,0,78,white,1)
}
function gauge({v,rudder,maxKnots}){
  const knots=Math.abs(v)*1.94384,rounded=Math.round(knots*10)
  const sign=Math.sign(v),reverse=v<-.05
  if(maxKnots===dialLimit&&rounded===lastKnots&&Math.abs(rudder-lastRudder)<=.004&&sign===lastSign&&reverse===lastReverse)return
  const top=Math.max(32,Math.ceil(maxKnots/4)*4)
  if(maxKnots!==dialLimit){
    drawFace(top)
    dialLimit=maxKnots
  }
  lastKnots=rounded
  lastRudder=rudder
  lastSign=sign
  lastReverse=reverse
  const c=dial
  c.setTransform(2,0,0,2,220,220)
  c.clearRect(-110,-110,220,220)
  c.drawImage(face,-110,-110,220,220)
  circle(c,86,amber,5,start,start+span*Math.min(1,knots/top))
  label(c,(rounded/10).toFixed(1).replace('.',','),0,-3,rounded>=1000?34:44,white,700)
  label(c,reverse?'GERİ · KN':'KNOT',0,27,12,amber,700)
  line(c,rudder*42,67,rudder*42,79,amber,5)
}
let headingYaw,headingX,headingZ,headingBoat,headingDeck
function heading({yaw,x,z,boat,deck}){
  if(headingBoat===!!boat&&headingDeck===deck&&Math.abs(yaw-headingYaw)<.0001&&
    Math.abs(x-headingX)<.01&&Math.abs(z-headingZ)<.01)return
  headingBoat=!!boat
  headingDeck=deck
  headingYaw=yaw
  headingX=x
  headingZ=z
  const c=compass
  c.setTransform(2,0,0,2,430,0)
  c.clearRect(-215,0,430,77)
  if(boat&&!deck){
    line(c,-188,32,188,32,'#071f36a0',5)
    line(c,-188,32,188,32,'#fff5da',2)
    line(c,0,24,0,41,amber,3)
    const used=[]
    for(const [sx,sz,icon] of shops){
      if(Math.hypot(sx-x,sz-z)>410)continue
      const a=Math.atan2(sx-x,z-sz)-yaw
      const u=178*Math.atan2(Math.sin(a),Math.cos(a))/Math.PI
      let px=u
      while(used.some(k=>Math.abs(k-px)<33))px+=u>100?-34:34
      used.push(px)
      c.save()
      line(c,u,32,px,32,amber,2)
      c.translate(px,32)
      circle(c,16,navy)
      circle(c,16,'#ffdf99',1.5)
      label(c,icon,0,0,19)
      c.restore()
    }
    return
  }
  const degrees=(yaw*360/tau%360+360)%360
  const directions=['K','KD','D','GD','G','GB','B','KB']
  for(let i=Math.floor(degrees/5)-9;i<degrees/5+10;i++){
    const d=(i*5+360)%360,x=(i*5-degrees)*4.75
    c.globalAlpha=Math.max(0,Math.min(1,(208-Math.abs(x))/63))
    if(d%45===0) label(c,directions[d/45],x,12,14,d===0?amber:white,750)
    else if(d%15===0) label(c,d,x,12,11)
    line(c,x,26,x,d%15===0?37:32,white,1.5)
  }
  c.globalAlpha=1
  c.fillStyle=amber
  c.beginPath()
  c.moveTo(0,32); c.lineTo(6,41); c.lineTo(-6,41); c.fill()
  c.beginPath()
  c.roundRect(-30,45,60,25,8)
  c.fillStyle='#06273eca'
  c.fill()
  label(c,String(Math.round(degrees)%360).padStart(3,'0')+'°',0,57,15)
}
let mapTime=-Infinity,mapX,mapZ,mapYaw,boatX,boatZ
export function chart(state,full=false,discovered){
  if(!full){
    const now=performance.now()
    if(now-mapTime<40)return
    const {x,z,yaw,boat}=state
    if(Math.abs(x-mapX)<.05&&Math.abs(z-mapZ)<.05&&Math.abs(yaw-mapYaw)<.001&&
      boatX===boat?.x&&boatZ===boat?.z)return
    mapTime=now
    mapX=x
    mapZ=z
    mapYaw=yaw
    boatX=boat?.x
    boatZ=boat?.z
  }
  const c=full?large:small
  const scale=full?304/seaBounds.radius:.65
  const cx=full?seaBounds.x:state.x,cz=full?seaBounds.z:state.z
  if(full){
    c.setTransform(2,0,0,2,750,750)
    c.fillStyle=navy
    c.fillRect(-375,-375,750,750)
    circle(c,seaBounds.radius*scale,'#93b6c59c',1.3)
  }else base(c)
  c.save()
  if(!full){
    circle(c,97,'#0a4962')
    c.clip()
    circle(c,48,'#c6f1ff38',1)
  }
  c.scale(scale,scale)
  c.translate(-cx,-cz)
  const gridStep=full?1000:50
  const span=(full?375:97)/scale
  for(let x=seaBounds.x+Math.ceil((cx-span-seaBounds.x)/gridStep)*gridStep;x<=cx+span;x+=gridStep)
    line(c,x,cz-span,x,cz+span,'#ffffff18',1/scale)
  for(let z=seaBounds.z+Math.ceil((cz-span-seaBounds.z)/gridStep)*gridStep;z<=cz+span;z+=gridStep)
    line(c,cx-span,z,cx+span,z,'#ffffff18',1/scale)
  for (const {coast,x,z,r} of land){
    if(full&&!unlocked()&&Math.hypot(x-marks[1][0],z-marks[1][1])<300)continue
    if(!full && Math.hypot(cx-x,cz-z)>r+170) continue
    c.beginPath()
    for(const p of coast) c.lineTo(p.x,p.z)
    c.closePath()
    c.lineJoin='round'
    c.strokeStyle='#3ccacb77'
    c.lineWidth=full?5/scale:12
    c.stroke()
    c.strokeStyle='#f4dc98'
    c.lineWidth=full?1.65/scale:4
    c.stroke()
    c.fillStyle='#86b98a'
    c.fill()
  }
  c.restore()
  if(full){
    label(c,'Pruva  /  Adalar',0,-347,24)
    label(c,'Her kare 1 km × 1 km',0,-321,15,'#a1dce6')
    label(c,'Haritayı kapatmak için tıkla veya M tuşuna bas',0,342,15,'#cce6f2')
    c.shadowColor=navy
    c.shadowBlur=6
    for(const [x,z,,,title] of marks){
      if(title===marks[1][4]&&!unlocked())continue
      const px=(x-cx)*scale,pz=(z-cz)*scale
      const above=state.z>z+90 && state.z<z+750 && Math.abs(state.x-x)<970
      label(c,title,px,pz+(above?-23:24),16,discovered?.has(title)?amber:white)
    }
    c.shadowBlur=0
  }else{
    label(c,'K',0,-83,13,amber,800)
    label(c,'G',0,84,10)
    label(c,'B',-84,0,10)
    label(c,'D',84,0,10)
  }
  if(state.boat){
    c.save()
    const x=(state.boat.x-cx)*scale,z=(state.boat.z-cz)*scale
    const k=full?1:Math.min(1,82/Math.max(.1,Math.hypot(x,z)))
    c.translate(x*k,z*k)
    circle(c,8,navy)
    circle(c,7,'#73fff2',2)
    label(c,'⚓',0,0,10)
    c.restore()
  }
  c.save()
  c.translate((state.x-cx)*scale,(state.z-cz)*scale)
  c.rotate(state.yaw)
  c.beginPath()
  c.moveTo(0,-13);c.lineTo(8,10);c.lineTo(0,6);c.lineTo(-8,10);c.closePath()
  c.fillStyle=amber
  c.fill()
  c.strokeStyle=navy
  c.lineWidth=1.6
  c.stroke()
  c.restore()
}
export function hud(state){
  if(suppressed())return
  if(!state.boat)gauge(state)
  heading(state)
  const wallet=balance()+' para'
  if(cash.textContent!==wallet)cash.textContent=wallet
  chart(state)
  if(state.boat)return
  let nearest=165,title='Açık Deniz'
  for(const [x,z,,,name] of marks){
    const distance=Math.hypot(state.x-x,state.z-z)
    if(distance<nearest){nearest=distance;title=name}
  }
  if(place.textContent!==title)place.textContent=title
}
let toastTimer
export function toast(text){
  if(suppressed())return
  clearTimeout(toastTimer)
  notice.textContent=text
  notice.style.opacity=1
  toastTimer=setTimeout(()=>notice.style.opacity=0,1800)
}

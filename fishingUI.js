import {DIAL_GEOM,dialPoint,dialArc,fullArc,normalizeFishingUiStyle} from './fishingModes.js'

const css=`
.fui-root{--brass:#e4b85e;--lighthouse:#df4a32;--jade:#45ddc6;--limewash:#f5efe2;--gold:#ffd36e;--ink:#092c36;
  position:absolute;inset:0;pointer-events:none;user-select:none;color:var(--limewash);font-variant-numeric:tabular-nums}
.fui-root[hidden],.fui-root [hidden]{display:none!important}
.fui-root svg{display:block;overflow:visible;fill:none;stroke-linecap:round;stroke-linejoin:round}
.fui-root svg[display=none]{display:none}
.fui-reticle,.fui-stage,.fui-banner{position:absolute;top:50%;left:50%;translate:-50% -50%}
.fui-reticle,.fui-gauge{filter:drop-shadow(0 1px 1px #041f29) drop-shadow(0 2px 4px #05213380)}
.fui-reticle{width:min(128px,32vmin);height:auto}
.fui-stage{width:min(240px,58vmin);aspect-ratio:1}
.fui-root[data-style=tube] .fui-stage{width:min(64px,16vmin);aspect-ratio:64/250;left:calc(50% + min(124px,30vw))}
.fui-root[data-style=arc] .fui-stage{width:min(340px,85vw,74vh);aspect-ratio:340/120;top:65%}
.fui-root[data-style=diegetic] .fui-stage{width:min(124px,32vmin)}
.fui-gauge,.fui-sparks{width:100%;height:auto}
.fui-sparks{position:absolute;inset:0;filter:drop-shadow(0 0 3px var(--gold))}
.fui-gauge{--paddle:var(--jade);--progress:var(--jade)}
.fui-gauge.is-locked{--progress:var(--gold)}
.fui-gauge.is-bonus{--paddle:var(--gold)}
.fui-gauge.lost-lock{--paddle:#ff7460}
.fui-gauge.is-surging{animation:fui-tremor .105s steps(2) infinite}
.fui-gauge.is-surging .fui-medallion{stroke:#ff9467;filter:drop-shadow(0 0 5px var(--lighthouse))}
.fui-root[data-style=diegetic] .fui-fish{filter:drop-shadow(0 0 3px var(--jade))}
.fui-root text{font-family:inherit;font-weight:800;text-anchor:middle;fill:var(--limewash);stroke:var(--ink);paint-order:stroke;stroke-width:2px}
.fui-root .fui-event{font-size:10px;letter-spacing:1.6px;fill:var(--gold)}
.fui-event:empty+.fui-rim{display:none}
.fui-power{color:var(--jade)}
.fui-root .fui-strike text{font:900 34px system-ui;fill:var(--gold);stroke-width:3px}
.fui-glow,.fui-progress,.fui-paddle,.fui-prize{filter:drop-shadow(0 0 3px currentColor)}
.fui-paddle{color:var(--paddle)}
.fui-progress{color:var(--progress)}
.fui-prize{color:var(--gold)}
.fui-slice,.fui-flash,.lost-lock .fui-paddle,.is-bonus .fui-paddle{animation:fui-pulse .55s ease-in-out infinite alternate}
.fui-ripple,.fui-flash,.fui-wag,.fui-bubble{transform-box:fill-box;transform-origin:center}
.fui-ripple{animation:fui-ripple .8s ease-out infinite}
.fui-strike .fui-ripple{animation-duration:.55s}
.fui-flash{animation-duration:.22s}
.fui-wag{animation:fui-wag .36s ease-in-out infinite alternate}
.fui-bubble{animation:fui-rise 3.4s linear infinite}
.fui-banner{top:23%;width:min(92vw,520px);text-align:center;text-shadow:0 2px 2px #05202b,0 0 6px #072234,0 0 12px #072234;animation:fui-arrive .32s ease-out}
.fui-title{display:block;color:var(--gold);font:700 clamp(19px,3.5vmin,32px)/1.2 Georgia,serif}
.fui-title:before,.fui-title:after{content:'✦';font-size:.58em;margin:0 .8em;vertical-align:middle}
.fui-detail{display:block;margin-top:5px;letter-spacing:.06em;font-size:clamp(14px,2vmin,19px);font-weight:700}
.fui-root[data-phase=lost] .fui-title{color:#ffb299}
@keyframes fui-arrive{from{transform:translateY(9px);opacity:0}}
@keyframes fui-tremor{0%,100%{transform:translate(-1px,0)}50%{transform:translate(1px,-1px)}}
@keyframes fui-pulse{from{opacity:.64}to{opacity:1}}
@keyframes fui-ripple{from{opacity:.9;transform:scale(.66)}to{opacity:0;transform:scale(1.4)}}
@keyframes fui-wag{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}
@keyframes fui-rise{0%{opacity:0}15%,75%{opacity:.72}100%{opacity:0;transform:translate(3px,-190px)}}
@media(prefers-reduced-motion:reduce){.fui-root *{animation:none!important}}
`

const brass='#e4b85e',gold='#ffd36e',jade='#45ddc6',ivory='#fff8db',ink='#093744'
const chargeGeom={cx:64,cy:64,r:46,startDeg:-225,endDeg:45}
const horizon={cx:170,cy:256,r:234,startDeg:-130,endDeg:-50}
const halo={cx:62,cy:62,r:46,startDeg:-225,endDeg:45}
const gauges={
  compass:{view:'0 0 240 240',geom:DIAL_GEOM,width:17},
  tube:{view:'0 0 64 250',width:25},
  arc:{view:'0 0 340 120',geom:horizon,width:16},
  diegetic:{view:'0 0 124 124',geom:halo,width:5}
}
const path=(d,stroke,width,opacity=1,cls='')=>
  `<path class="${cls}" d="${d}" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}"/>`
const star='<path fill="#fff3bd" stroke="#b97a29" stroke-width=".8" d="M0 -8 2 -2 8 0 2 2 0 8 -2 2 -8 0 -2 -2Z"/>'
const emblem=`<g class="fui-wag" stroke="${ink}" stroke-width="1.4" fill="${ivory}">
  <path d="M-7 0Q0 -8 5 -5Q10 -4 13 0Q8 7 0 5L-4 8 -3 4 -7 1 -14 6 -12 0 -14 -6Z"/>
  <path d="M5 -4Q2 0 5 4M-6 -1Q-2 -4 2 -3" fill="none" stroke="#318986"/>
  <circle cx="8" cy="-1" r="1" fill="${ink}"/></g>`
const translate=({x,y})=>`translate(${x.toFixed(2)} ${y.toFixed(2)})`
function tick(geom,u,inner,outer){
  const a=dialPoint(u,inner,geom),b=dialPoint(u,outer,geom)
  return `M${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`
}
const ticks=(geom,count,r)=>Array.from({length:count},(_,i)=>
  tick(geom,i/(count-1),r,r+(i%(count-1)===0?9:5))).join('')

const reticle=`<svg class="fui-reticle" viewBox="0 0 128 128" aria-hidden="true">
  <g class="fui-charge">
    ${path(dialArc(0,1,46,chargeGeom),ivory,3,.4)}
    ${path(dialArc(.68,.86,46,chargeGeom),gold,11,.48)}
    ${path(dialArc(.68,.86,53,chargeGeom)+tick(chargeGeom,.68,40,53)+tick(chargeGeom,.86,40,53),gold,2)}
    ${path('',jade,4,1,'fui-power fui-glow')}
    <circle class="fui-tip" r="3.5" fill="${ivory}"/>
  </g>
  <g class="fui-nibble"><circle class="fui-ripple" cx="64" cy="64" r="36" stroke="${jade}" stroke-width="1.7"/></g>
  <g class="fui-strike">
    <circle class="fui-ripple" cx="64" cy="64" r="40" stroke="${jade}" stroke-width="3"/>
    <circle class="fui-flash" cx="64" cy="64" r="23" stroke="${gold}" stroke-width="2.5"/>
    <text class="fui-flash" x="64" y="32">!</text>
  </g>
</svg>`

function bezel(style){
  if(style==='compass')return `
    ${path(dialArc(0,1,109),brass,2.3)}
    ${path(dialArc(0,1,111),ivory,.7,.82)}
    ${path(ticks(DIAL_GEOM,12,101),ivory,1.7)}
    ${path(dialArc(0,1,72),brass,1,.72)}
    <g transform="translate(120 11)">${star}</g>
    <path d="M93 188q27 11 54 0M120 190v10" stroke="${brass}" stroke-width="1.5"/>
    <text class="fui-percent" x="120" y="153" font-size="25"></text>
    <text class="fui-event" x="120" y="98"></text>
    <rect class="fui-rim" x="85" y="85" width="70" height="19" rx="9.5" stroke="${gold}" opacity=".75"/>`
  if(style==='tube')return `
    <rect x="10" y="8" width="35" height="217" rx="17.5" fill="#3dcab9" fill-opacity=".16" stroke="#70452e" stroke-width="3"/>
    <rect x="10" y="8" width="35" height="217" rx="17.5" stroke="${brass}" stroke-width="1.5"/>
    ${path('M16 24V208',ivory,1.2,.62)}
    ${path('M20 7h15M20 226h15',gold,3)}
    ${Array.from({length:8},(_,i)=>`<circle class="fui-bubble" cx="${19+i*7%17}" cy="213" r="${1+i%3*.65}" stroke="#c5fff4" style="animation-delay:-${i*.47}s"/>`).join('')}
    ${Array.from({length:11},(_,i)=>path(`M42 ${16+i*20}h${i%5===0?6:3}`,ivory,1,.85)).join('')}
    <text class="fui-percent" x="32" y="245" font-size="16"></text>`
  if(style==='arc')return `
    ${path(dialArc(0,1,249,horizon),brass,1.3)}
    ${path(ticks(horizon,17,249),ivory,1.15,.8)}
    ${path('M94 78h36l7 4M246 78h-36l-7 4',brass,1.4)}
    <circle class="fui-medallion" cx="170" cy="80" r="28" stroke="${brass}" fill="#238f8b" fill-opacity=".15"/>
    <g transform="translate(170 80) scale(1.26)">${emblem}</g>`
  return ''
}

// The four gauges share a normalized track. Only the tube runs bottom to top.
function track(style,a,b,offset=0){
  if(b<=a)return ''
  const g=gauges[style].geom
  if(g)return dialArc(a,b,g.r+offset,g)
  return `M${27.5+offset} ${(216-200*a).toFixed(2)}V${(216-200*b).toFixed(2)}`
}

function point(style,u,offset=0){
  const g=gauges[style].geom
  return g?dialPoint(u,g.r+offset,g):{x:27.5+offset,y:216-200*u}
}

function progress(style,p){
  if(style==='arc')return fullArc(170,80,23,0,p)
  if(style==='diegetic')return fullArc(62,62,56,0,p)
  return track(style,0,p,style==='tube'?29:-11)
}

function gaugeMarkup(style){
  const {width}=gauges[style],mini=style==='diegetic',tube=style==='tube'
  const weight=mini?1.7:4
  const rail=track(style,0,1)
  return `${bezel(style)}
    ${path(rail,ink,width+2,tube?.19:.45)}
    ${path(rail,ivory,mini?1:2,.46)}
    ${path(progress(style,1),ink,weight+2,.59)}
    ${path(progress(style,1),ivory,weight,.26)}
    ${path('','currentColor',weight,1,'fui-progress')}
    <g class="fui-paddle" stroke-linecap="butt">
      ${path('','currentColor',width,.68,'fui-glass')}
      ${path('',ivory,mini?1:2,.9,'fui-edge')}
    </g>
    <g class="fui-prize">
      ${path('',gold,mini?3:width*.72,.84,'fui-slice')}
      ${path('',gold,mini?1.5:3,1,'fui-bonus-charge')}
      <g class="fui-star">${mini?'<circle r="2" fill="#ffdb75"/>':star}</g>
    </g>
    <g class="fui-fish">${mini?'<circle r="4.2" stroke="#145260" stroke-width="1.4" fill="#fffde3"/>':emblem}</g>`
}

export function createFishingUI(rootEl){
  let style=normalizeFishingUiStyle(),visible=false,lastState=null,lastSpark=0,pendingSpark=false
  const api={
    update,triggerSpark,hide,setStyle,
    getStyle:()=>style,isVisible:()=>visible,getRootElement:()=>rootEl
  }
  if(!rootEl)return api
  const doc=rootEl.ownerDocument
  if(!doc.getElementById('fishing-ui-css')){
    const sheet=doc.createElement('style')
    sheet.id='fishing-ui-css'
    sheet.textContent=css
    doc.head.append(sheet)
  }
  rootEl.classList.add('fui-root')
  rootEl.innerHTML=reticle+`
    <div class="fui-stage" aria-hidden="true">
      <svg class="fui-gauge"></svg><svg class="fui-sparks"></svg>
    </div>
    <div class="fui-banner" role="status"><strong class="fui-title"></strong><span class="fui-detail"></span></div>`

  const find=name=>rootEl.querySelector('.fui-'+name)
  const cue=find('reticle'),power=find('power'),tip=find('tip')
  const cues={charge:find('charge'),nibble:find('nibble'),bite:find('strike')}
  const stage=find('stage'),gauge=find('gauge'),sparks=find('sparks')
  const banner=find('banner'),title=find('title'),detail=find('detail')
  let parts,face=1
  // Attribute reads use the local cache only, never layout or computed style.
  const attrs=new WeakMap()
  function attr(node,key,value){
    let saved=attrs.get(node)
    if(!saved){saved={};attrs.set(node,saved)}
    if(saved[key]===value)return
    saved[key]=value
    node.setAttribute(key,value)
  }
  function show(node,yes){
    if(node.hidden===yes)node.hidden=!yes
  }
  function label(node,value){
    if(node&&node.textContent!==value)node.textContent=value
  }
  function mount(){
    attr(rootEl,'data-style',style)
    attr(gauge,'data-style',style)
    attr(gauge,'viewBox',gauges[style].view)
    attr(sparks,'viewBox',gauges[style].view)
    gauge.innerHTML=gaugeMarkup(style)
    parts={}
    for(const key of ['paddle','glass','edge','progress','percent','event','fish','prize','slice','bonus-charge','star']){
      parts[key]=find(key)
    }
  }
  mount()
  hide()
  return api

  function setStyle(next){
    const normalized=normalizeFishingUiStyle(next)
    if(normalized===style)return style
    style=normalized
    if(rootEl){
      mount()
      if(visible)drawFight(lastState)
    }
    return style
  }

  function drawFight(s){
    const tube=style==='tube',mini=style==='diegetic'
    const {geom,width}=gauges[style]
    const a=s.windowPos,b=a+s.windowSize
    const p=s.catchProgress
    const classes=['fui-gauge']
    if(s.inWindow)classes.push('is-locked')
    if(s.lostLock)classes.push('lost-lock')
    if(s.inBonus)classes.push('is-bonus')
    if(s.surging)classes.push('is-surging')
    attr(gauge,'class',classes.join(' '))
    attr(parts.progress,'d',progress(style,p))
    if(tube)attr(parts.progress,'stroke',p<.45?gold:jade)
    attr(parts.glass,'d',track(style,a,b))
    if(tube){
      const y=point(style,a).y,z=point(style,b).y
      attr(parts.edge,'d',`M15 ${y}h25M15 ${z}h25`)
      const squash=s.bounceFeedback||0
      attr(parts.paddle,'transform',`translate(27.5 ${y}) scale(${1+squash*.18} ${1-squash*.21}) translate(-27.5 ${-y})`)
    }else{
      const cap=u=>tick(geom,u,geom.r-width*.64,geom.r+width*.64)
      attr(parts.edge,'d',cap(a)+cap(b))
    }
    attr(parts.prize,'display',s.bonusActive?'inline':'none')
    if(s.bonusActive){
      const w=s.bonusWidth??.16,lo=s.bonusZone-w/2
      attr(parts.slice,'d',track(style,lo,lo+w))
      attr(parts['bonus-charge'],'d',track(style,lo,lo+w*s.bonusCharge,tube?-10:mini?-6:-17))
      attr(parts.star,'transform',translate(point(style,s.bonusZone,tube?-19:mini?5:13)))
    }
    if(Math.abs(s.fishVel)>.04)face=Math.sign(s.fishVel)
    const turn=geom?geom.startDeg+(geom.endDeg-geom.startDeg)*s.fishDialPos+90:-90
    attr(parts.fish,'transform',translate(point(style,s.fishDialPos))+` rotate(${turn.toFixed(1)}) scale(${face} 1)`)
    label(parts.percent,Math.round(p*100)+'%')
    label(parts.event,s.surging?'DEPÂR!':s.bonusActive?'ALTIN':'')
  }

  function triggerSpark(kind){
    if(!rootEl||!visible)return
    pendingSpark=true
    const origin=point(style,lastState.fishDialPos)
    const color=kind==='surge'?jade:kind==='perfect'?ivory:gold
    if(doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return
    for(let i=0;i<14;i++){
      const ray=doc.createElementNS('http://www.w3.org/2000/svg','path')
      const angle=i*Math.PI/7,dx=Math.cos(angle),dy=Math.sin(angle),r=26+(i%3)*13
      ray.setAttribute('d',`M${origin.x+dx*6} ${origin.y+dy*6}l${dx*6} ${dy*6}`)
      ray.setAttribute('stroke',i%3?color:ivory)
      ray.setAttribute('stroke-width',i%2?2:1.2)
      sparks.append(ray)
      const anim=ray.animate?.([{opacity:1,transform:'translate(0,0)'},
        {opacity:0,transform:`translate(${dx*r}px,${dy*r}px)`}],
        {duration:450+i%3*65,easing:'cubic-bezier(.1,.65,.3,1)'})
      if(anim)anim.onfinish=()=>ray.remove()
      else ray.remove()
    }
  }

  function update(s){
    if(!rootEl)return
    if(s.uiStyle&&style!==s.uiStyle){
      style=normalizeFishingUiStyle(s.uiStyle)
      mount()
    }
    lastState=s
    const phase=s.phase
    visible=phase==='fight'
    const message=phase==='hooked'||phase==='lost'||phase==='won'
    attr(rootEl,'data-phase',phase)
    show(rootEl,visible||message||!!cues[phase])
    show(stage,visible||phase==='hooked'||phase==='won')
    attr(gauge,'display',visible?'block':'none')
    attr(cue,'display',cues[phase]?'block':'none')
    show(banner,message)
    if(cues[phase]){
      for(const key in cues)attr(cues[key],'display',key===phase?'inline':'none')
      if(phase==='charge'){
        const u=s.charge
        attr(power,'d',dialArc(0,u,46,chargeGeom))
        attr(power,'stroke',u>=.68&&u<=.86?gold:jade)
        attr(tip,'transform',translate(dialPoint(u,46,chargeGeom)))
      }
    }
    if(message){
      label(title,s.title||(phase==='lost'?'Misina koptu':'Yakaladın'))
      const fish=s.fishName&&Number.isFinite(s.weight)&&s.weight>0
      label(detail,fish?s.fishName+' · '+s.weight.toFixed(2).replace('.',',')+' kg':'')
    }
    if(visible)drawFight(s)
    // Engine events fire immediately. Tick-only callers get the same effect once.
    if(s.sparkTick>lastSpark&&!pendingSpark)triggerSpark(s.sparkKind||'gold')
    lastSpark=s.sparkTick??lastSpark
    pendingSpark=false
  }

  function hide(){
    visible=pendingSpark=false
    lastState=null
    if(!rootEl)return
    show(rootEl,false)
    sparks.replaceChildren()
  }
}

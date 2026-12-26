import {species} from './fish.js'

export const FISHING_UI_STYLES=Object.freeze(['compass','tube','arc','diegetic'])
export const DEFAULT_FISHING_UI_STYLE='compass'
export const FISHING_UI_STYLE_STORAGE_KEY='pruva.fishingUiStyle.v1'

export const FISHING_UI_STYLE_META=Object.freeze({
  compass:Object.freeze({
    id:'compass',label:'Pirinç Pusula Halkası',
    desc:'Şeffaf pirinç denizci halkası, parlayan altın dilim ve dış ilerleme halesi.'
  }),
  tube:Object.freeze({
    id:'tube',label:'Dikey Su Tüpü',
    desc:'Nişangâh yanında baloncuklu dikey su sütunu, ataletli çubuk ve yan dolum barı.'
  }),
  arc:Object.freeze({
    id:'arc',label:'Kavisli Ufuk Yayı',
    desc:'Su üstünde süzülen açık kavisli gerilim yayı, merkez balık halkası ve kıvılcımlar.'
  }),
  diegetic:Object.freeze({
    id:'diegetic',label:'Saf Diegetik Halka',
    desc:'Nişangâh etrafında ultra minimal halka; asıl gerilim misina rengi ve kamışta.'
  })
})

export function normalizeFishingUiStyle(raw){
  return FISHING_UI_STYLES.includes(raw)?raw:DEFAULT_FISHING_UI_STYLE
}

export function loadFishingUiStyle(){
  try{return normalizeFishingUiStyle(localStorage.getItem(FISHING_UI_STYLE_STORAGE_KEY))}
  catch{return DEFAULT_FISHING_UI_STYLE}
}

export function saveFishingUiStyle(style){
  const normalized=normalizeFishingUiStyle(style)
  try{localStorage.setItem(FISHING_UI_STYLE_STORAGE_KEY,normalized)}catch{}
  return normalized
}

// Movement and endurance are independent: Levrek is a medium apex, Lüfer a large dart.
const schools={
  smooth:['Çipura','Kefal','Barbun','Tekir','Karagöz','Sargoz','İspari'],
  floater:['Hamsi','Sardalya','İstavrit','Zargana'],
  sinker:['Kalkan','Orfoz','Lagos','Dülger','Mercan'],
  dart:['Lüfer','Palamut','Uskumru','Melanur','Aslan balığı'],
  apex:['Kılıç balığı','Lambuka','Sinagrit','Levrek']
}
const motion={
  smooth:{speed:.86,agility:2.3,leapChance:.05},
  floater:{speed:1.05,agility:3.6,leapChance:.12},
  sinker:{speed:.9,agility:2.8,leapChance:.04},
  dart:{speed:1.25,agility:6.8,leapChance:.22},
  apex:{speed:1.16,agility:4.2,leapChance:.48}
}
const profiles=species.map(({name,max})=>{
  const archetype=Object.keys(schools).find(key=>schools[key].includes(name))??'smooth'
  const {speed,agility,leapChance}=motion[archetype]
  const small=max<=.9,large=max>3.5
  const sizeClass=small?'small':large?'large':'medium'
  return Object.freeze({
    archetype,sizeClass,
    // Bottom dwellers are easier to track through surges and earn more lock bonuses.
    stamina:small?3+max*.9:large?(archetype==='sinker'?29:17)+max*.27:8+max*.38,
    speed:speed*(large?1.09:1),agility,
    windowSize:small?.34:large?.25:.285,
    surgeCooldown:small?0:large?2.55:3.2,
    leapChance:small?leapChance*.35:leapChance
  })
})

export function classifySpecies(speciesIndex){
  return profiles[speciesIndex]??profiles[0]
}

export const DIAL_GEOM=Object.freeze({cx:120,cy:120,r:89,startDeg:-225,endDeg:45})
const unit=u=>Math.max(0,Math.min(1,u))

export function arcPoint(cx,cy,r,startDeg,endDeg,u){
  const angle=(startDeg+(endDeg-startDeg)*unit(u))*Math.PI/180
  return {x:cx+r*Math.cos(angle),y:cy+r*Math.sin(angle)}
}

export function dialPoint(u,radius,geom=DIAL_GEOM){
  const {cx,cy,r,startDeg=-180,endDeg=0}=geom
  return arcPoint(cx,cy,radius??r,startDeg,endDeg,u)
}

export function dialArc(u0,u1,radius,geom=DIAL_GEOM){
  const a=unit(u0),b=unit(u1)
  if(b<=a)return ''
  const {startDeg=-180,endDeg=0}=geom
  const sweep=(endDeg-startDeg)*(b-a)
  const r=radius??geom.r
  const point=u=>{
    const {x,y}=dialPoint(u,r,geom)
    return `${x.toFixed(2)} ${y.toFixed(2)}`
  }
  // SVG cannot draw a complete circle as one arc with coincident endpoints.
  const segment=(u,degrees)=>` A ${r} ${r} 0 ${Math.abs(degrees)>180?1:0} ${degrees>0?1:0} ${point(u)}`
  return 'M '+point(a)+(Math.abs(sweep)>=360
    ?segment((a+b)/2,sweep/2)+segment(b,sweep/2)
    :segment(b,sweep))
}

export function fullArc(cx,cy,r,u0,u1){
  return dialArc(u0,u1,r,{cx,cy,startDeg:-90,endDeg:270})
}

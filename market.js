export const radar={x:-102.57,z:-109.52}
export const shops=[[-64,-103.8,'🥖'],[-51.5,-114.3,'🎣'],[-63,-60.44,'🐟']]
const key='pruva.market.v1'
let account={coins:50,radar:false,sold:0},sellFishHandler=null
export function setSellFishHandler(fn){sellFishHandler=fn}
try{
 const data=JSON.parse(localStorage.getItem(key))
 if(Number.isSafeInteger(data?.coins)&&Number.isSafeInteger(data.sold))account=data
}catch{}
export const unlocked=()=>account.radar
function unsold(){return Math.max(0,Number(document.getElementById('total').textContent)-account.sold)}
export function service(p){
 if(!account.radar&&Math.hypot(p.x-radar.x,p.z-radar.z)<3.5)return 'Radar al · 50 para'
 if(Math.hypot(p.x+63,p.z+60.44)<3.25)return unsold()?'Avı sat · +'+unsold()*10:'Balıkçı · Av yok'
 return ''
}
export function trade(p){
 const action=service(p)
 let msg
 if(action.startsWith('Radar')){
   if(account.coins<50)return 'Yetersiz bakiye'
   account.coins-=50
   account.radar=true
   msg='Radar açıldı · Taşkemer artık M haritasında'
 }else{
   const n=unsold()
   if(!n)return 'Balıkçı · Her av 10 para'
   account.coins+=n*10;account.sold+=n
   sellFishHandler?.(n)
   msg='Av satıldı · +'+n*10+' para'
 }
 try{localStorage.setItem(key,JSON.stringify(account))}catch{msg+=' · Bu oturum için'}
 return msg
}
export const balance=()=>account.coins


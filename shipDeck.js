import ship from './models/market-ship.json'

// All heights are measured in the vessel's local frame. Adjacent walkable
// surfaces must meet within a single physics step, even where decks overlap.
const floors=[1.55,4.8,7.62]
const fixtures=floors.map((_,i)=>ship.fixtures.filter(f=>f[0]===i))
function clear(level,x,z){
  return !fixtures[level].some(([,cx,cz,w,d])=>
    Math.abs(x-cx)<w/2+.245 && Math.abs(z-cz)<d/2+.245)
}

export function shipFloor(x,z,previous){
  const a=Math.abs(x)
  const near=h=>Math.abs(previous-h)<.12
  if(a>=3 && a<=3.76 && z>=9 && z<=13.85){
    const h=1.55+3.25*(13.85-z)/4.85
    if(near(h))return h
  }
  if(near(1.55) && z>=-7.55 && z<=16.65){
    if(z>=13.85)return a<=3.61?1.55:null
    if(z>9.34)return a<=2.32?1.55:null
    if(z>=8.65)return a<1.02?1.55:null
    if(a<3.81 && clear(0,x,z))return 1.55
  }
  if(x>=2 && x<=3.02 && z>=-1.65 && z<=4.93){
    const h=4.8+2.82*(4.93-z)/6.58
    if(near(h))return h
  }
  if(near(4.8) && z>=-9.02 && z<=11.04){
    if(z>9)return a<=2.39?4.8:null
    if(z>=-1.36){
      if(a>3.76 || (x>1.46 && z<=4.93))return null
    }else if(z>=-2.06){
      if(a>.68)return null
    }else if(a>3.16-Math.max(0,-7.3-z)*.59)return null
    if(clear(1,x,z))return 4.8
  }
  if(near(7.62) && z>=-9.23 && z<=-1.65 &&
      a<=3.1-Math.max(0,-7.25-z)*.56 && clear(2,x,z))return 7.62
  return null
}

export function deckArea(x,z,h){
  if(h===1.55)return z<9?'Market':'Kıç güvertesi'
  if(h===4.8)return z< -1.65?'Kaptan köşkü':'Üst güverte'
  if(h===7.62)return 'Seyir terası'
  return 'Merdiven'
}

export function sheltered({x,y,z}){
  return (y>1.5 && y<4.45 && z<9 && z> -9.65 && Math.abs(x)<4.19) ||
    (y>4.72 && y<7.3 && z< -1.65 && z> -9.8 && Math.abs(x)<3.6)
}

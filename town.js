import {residence} from './bay.js'
import * as T from 'three'
import {kit,V,pick,random,tau,surface} from './mesh.js'
import {solid,solidCyl,solidRock,platform} from './terrain.js'

export const towers=[]
const timber=0x905232,iron=0x19394a,sail=0xffedcc
export function cottage(b,x,y,z,s){
  const roof=pick([0xb7492a,0xd75a35,0xc84623,0xa03823])
  const paint=pick([0x208584,0x336688,0x598152,0x155675])
  const walls=pick([0xffebb5,0xfff5e4,0xffd68e,0xfff4df])
  const box=(color,dx,dy,dz,w,h,d,rot=0)=>b.box(color,x+dx*s,y+dy*s,z+dz*s,w*s,h*s,d*s,rot)
  solid(x,z,5*s,4*s,y-1,y+4.6*s)
  box(walls,0,1.49,0,5,4.0,4)
  box(0xb4a08b,0,.16,0,5.12,.33,4.12)
  for(const side of [-1,1]){
    box(roof,0,3.89,side*1.12,5.72,.28,2.72,side*.48)
    box(timber,0,3.21,side*2.29,5.72,.13,.14)
    for(const dx of [-1.48,1.48]){
      box(0xfaf0d4,dx,1.78,side*2.03,1.17,1.56,.14)
      box(0x24455b,dx,1.78,side*2.12,.96,1.29,.085)
      box(sail,dx,1.78,side*2.18,.062,1.27,.05)
      box(sail,dx,1.88,side*2.18,.98,.066,.05)
      for(const k of [-1,1])box(paint,dx+k*.68,1.78,side*2.12,.29,1.45,.086)
      box(0xc76840,dx,1.01,side*2.24,1.18,.29,.34)
      for(let j=-2;j<=2;j++){
        b.rock(0x49854a,x+(dx+j*.21)*s,y+1.21*s,z+side*2.26*s,.19*s,.165*s,.15*s)
        b.rock(j%2?0xff5081:0xffbd2e,x+(dx+j*.21)*s,y+1.33*s,z+side*2.34*s,.102*s,.097*s,.095*s)
      }
    }
    box(paint,0,1.14,side*2.08,1.13,2.3,.19)
    box(0xf3b234,.37,1.06,side*2.2,.1,.12,.12)
    box(0x315165,side*2.51,1.75,0,.13,1.42,1.03)
    const g=surface()
    g.tri(V(x+side*2.5*s,y+3.28*s,z-2*s),V(x+side*2.5*s,y+3.28*s,z+2*s),V(x+side*2.5*s,y+4.51*s,z),walls)
    b.add(g.geometry(),null,0,0,0)
  }
  box(0xf8e6bd,-1.45,4.5,-.44,.65,1.7,.65)
  box(roof,-1.45,5.39,-.44,.87,.17,.87)
}
function garland(b,x,y,z,width){
  const flags=surface()
  const at=u=>V(x+width*(u-.5),y-Math.sin(u*Math.PI)*.83,z)
  for(let i=0;i<16;i++){
    const a=at(i/16),c=at((i+1)/16)
    b.beam(a,c,.017,iron)
    const p=a.clone().lerp(c,.5)
    p.y-=.53
    p.z+=.16
    flags.tri(a,c,p,[0x0b8984,0xffb82e,0xed4829,0xffedca][i%4])
  }
  b.add(flags.geometry(),null,0,0,0)
  for(const s of [-1,1]){
    const px=x+s*width*.5
    b.cyl(timber,px,y-2.45,z,.075,5.2)
    solid(px,z,.15,.15,y-5,y,true)
  }
}
function lantern(b,x,y,z){
  b.cyl(iron,x,y+1.52,z,.083,3.04)
  b.cyl(iron,x,y+.33,z,.17,.66)
  b.cyl(iron,x,y+2.97,z,.25,.09)
  b.cyl(0xffd279,x,y+3.29,z,.203,.59)
  b.cone(iron,x,y+3.75,z,.39,.4)
  solid(x,z,.23,.23,y-1,y+3.8,true)
}
export function port(b,obstacles){
  const pier=(x,z,w,d,y,paint,kind='stone')=>{
    b.box(paint,x,y-.4,z,w,.8,d)
    obstacles.push({x,z,w,d})
    platform(x,z,w,d,y,kind)
  }
  pier(-50,-65.65,49,14,1.54,0xe8c498,'stone')
  b.box(0xb48f6a,-50,.05,-65.65,48.9,2.2,13.94)
  pier(-50,-50.7,5.2,26,1.58,0x825038,'wood')
  pier(-50,-38,23,5,1.58,0xb06e41,'wood')
  for(let i=-10;i<=10;i+=2){
    b.cyl(0x614339,-50+i,.14,-36,.22,2.8)
    b.cyl(0x614339,-50+i,.14,-40,.22,2.8)
  }
  for(let i=0;i<60;i++){
    const z=-35.76-i*.43
    b.box(pick([0xbf8250,0xd69658,0xcc8952]),-50,1.615,z,i<11?23:5.2,.072,.418)
  }
  platform(-50,-38,23,5,1.65,'wood')
  platform(-50,-51,5.2,26,1.65,'wood')
  for(const s of [-1,1]){
    solid(-50+s*2.43,-50,.16,24,1.55,2.50)
    for(let i=0;i<7;i++){
      const x=-50+s*2.43,z=-38-i*4
      b.cyl(0x623f31,x,.65,z,.18,4)
      b.cyl(0xd2ab73,x,2.39,z,.199,.16)
      solid(x,z,.36,.36,-2,2.65,true,'wood')
      if(i>0)b.beam(V(x,2.34,z),V(x,2.34,z+4),.041,0xf0bf82)
    }
    for(let i=0;i<4;i++){
      const x=-50+s*(4.3+i*1.91)
      b.box(timber,x,2.28,-39,1.26,1.26,1.26)
      b.box(0xcf8748,x,2.28,-39,1.08,1.08,1.31)
      b.box(timber,x,2.28,-38.33,1.44,.13,.08,0,0,.78)
      solid(x,-39,1.26,1.26,1.65,2.91,false,'wood')
    }
    // Three stone inlays per side keep the procedural sequence after the port stable.
    for(let j=0;j<3;j++){
      const tile=pick([0xdbb584,0xf6d9ad,0xe8c69c])
      b.box(tile,-50+s*12,1.544,-59.1-j*.42,24,.012,.39)
    }
    for(let i=0;i<2;i++){
      const x=-50+s*(8+10*i)
      residence(b,x,1.54,-66.65,i?3:2,s>0?(i?0x335887:0x06878a):(i?0x287661:0xcf4933),true)
    }
    lantern(b,-50+s*2.9,1.65,-38)
    lantern(b,-50+s*3.61,1.54,-61.5)
  }
  garland(b,-50,6.26,-42,4.9)
  garland(b,-50,6.26,-55,4.9)
  for(const s of [-1,1])lantern(b,-50+s*13,1.54,-59.5)
  // Central stone stairs lead uninterrupted from the quay to the lighthouse green.
  for(let i=0;i<42;i++){
    const z=-69-i*.52, y=1.62+Math.min(1,i/38)*7.42
    b.box(i%2?0xf6d6a4:0xe3c091,-50,y-1.6,z,4.7,3.2,.52)
    platform(-50,z,4.7,.53,y)
    for(const s of [-1,1]){
      const x=-50+s*2.3
      b.box(0xc79c71,x,y-.3,z,.31,1.05,.53)
      solid(x,z,.31,.53,y-.825,y+.225,false,'stone',false)
    }
    if(i%10===0)lantern(b,-52.28,y+.2,z)
  }
}
export function lookout(b,x,y,z,custom=false){
  towers.push({x,y,z})
  if(custom){
    solidCyl(x,z,4.58,y-1.2,y+1.68,'stone')
    solidCyl(x,z,3.62,y+1.68,y+23,'stone')
    solid(x,z+4.05,2.2,1.55,y-.075,y+3.775)
    solid(x,z+4.05,2.48,1.78,y+3.73,y+3.97)
    platform(x,z+5.52,2.25,.55,y+.3)
    platform(x,z+5.08,2.15,.65,y+.7)
    return
  }
  solidCyl(x,z,4.55,y-1.5,y+2,'stone')
  solidCyl(x,z,3.55,y+2,y+23,'stone')
  solid(x,z+4.55,1.5,.28,y-.03,y+3.17)
  b.box(iron,x,y+1.57,z+4.51,1.5,3.2,.16)
  b.box(0x138177,x,y+1.43,z+4.63,1.24,2.86,.12)
  b.cyl(0xeabe69,x,y+2.15,z+4.74,.28,.08,Math.PI/2)
  b.cyl(iron,x,y+2.15,z+4.8,.206,.065,Math.PI/2)
}

export function landmark(b,x,z,y,i){
  if(i%3===0){
    // Roofless stone colonnade and broken pillars.
    for(const side of [-1,1])for(let j=-2;j<=2;j++){
      const px=x+side*3.2,pz=z+j*2.48
      const height=j===1?1.25:4.27
      b.cyl(0xffdfa8,px,y+height/2,pz,.39,height)
      b.box(0xc9a47b,px,y+height,pz,1.07,.32,1.07)
      solidCyl(px,pz,.39,y,y+height,'stone')
      solid(px,pz,1.07,1.07,y+height-.16,y+height+.16)
    }
    for(const j of [-2,-1,2]){
      b.box(0xc6a380,x,y+4.54,z+j*2.48,7.43,.43,.96)
      solid(x,z+j*2.48,7.43,.96,y+4.325,y+4.755)
    }
  }else if(i%3===1){
    b.cyl(0x7b6148,x,y+.2,z,1.1,.4)
    solidCyl(x,z,1.1,y,y+.4,'stone')
    for(let j=0;j<10;j++){
      const rock=[x+Math.cos(j*tau/10),y+.22,z+Math.sin(j*tau/10),.31,.28,.31]
      b.rock(0x999387,...rock)
      solidRock(...rock)
    }
    b.cone(0xff7c23,x,y+.81,z,.61,1.24)
    for(const s of [-1,1]){
      b.cyl(0x805338,x+3.1*s,y+.41,z,.42,3.92,Math.PI/2)
      solid(x+3.1*s,z,.84,3.92,y-.01,y+.83,false,'wood')
    }
  }else{
    for(const s of [-1,1])for(const t of [-1,1]){
      b.cyl(timber,x+s*2.5,y+1.86,z+t*2.5,.145,3.72)
      solid(x+s*2.5,z+t*2.5,.29,.29,y,y+3.72,true,'wood')
    }
    b.add(new T.CylinderGeometry(.1,4.7,1.68,4),0xd76839,x,y+4.4,z,1,1,1,0,Math.PI/4)
    b.box(timber,x,y+.46,z-1.93,3.35,.92,.53)
    solid(x,z-1.93,3.35,.53,y,y+.92,false,'wood')
  }
}

export function square(b,x,z,y){
  platform(x,z,17.86,11.8,y+.025)
  solidCyl(x,z,2.36,y-.5,y+.59,'stone')
  solidCyl(x,z,1.14,y+.59,y+1.675,'stone')
  solidCyl(x,z,.32,y+1.675,y+2.78,'stone')
  for(const sign of [-1,1]){
    const pz=z+sign*5.4
    b.box(timber,x,y+.51,pz,3,.14,.6)
    b.box(timber,x,y+.91,pz+.26*sign,3,.55,.12)
    for(const s of [-1,1])b.box(iron,x+s*1.1,y+.26,pz,.11,.52,.49)
    solid(x,pz,3,.6,y,y+.58,false,'wood')
    solid(x,pz+.26*sign,3,.12,y+.635,y+1.185,false,'wood',true)
    if(sign>0)lantern(b,x+5.2,y,pz)
  }
  garland(b,x,y+5.21,z+8,15)
}
export const mills=[]
export function windmill(b,scene,x,z,y){
  b.add(new T.CylinderGeometry(2.51,3.38,10,16),sail,x,y+5,z)
  b.cone(0xbd4923,x,y+11.19,z,3.16,3)
  b.box(0x287980,x,y+1.41,z+3.3,1.5,2.82,.28)
  solid(x,z,6.78,6.78,y,y+11,true)
  const wheel=kit()
  wheel.cyl(iron,0,0,0,.43,.74,Math.PI/2)
  for(let i=0;i<6;i++){
    const a=i*tau/6
    wheel.beam(V(),V(Math.cos(a)*6.24,Math.sin(a)*6.24,0),.089,timber)
    wheel.box(0xfff0d1,Math.cos(a)*4.1,Math.sin(a)*4.1,0,4.16,.92,.072,.2,0,a)
    wheel.box(0xbf5738,Math.cos(a)*5.61,Math.sin(a)*5.61,0,.31,.96,.099,.2,0,a)
  }
  const mill=wheel.mesh()
  mill.position.set(x,y+8.7,z+3.55)
  mills.push(mill)
  scene.add(mill)
}

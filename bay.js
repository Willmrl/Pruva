// Fener Koyu. Units are metres, the walking camera sits at 1.57.
import {V,surface,pick,tau} from './mesh.js'
import {platform,surfaceAt,solidCyl,solidEllipsoid,solidCapsule} from './terrain.js'


import {houses} from './waterfront.js'
// Advance the original random sequence so the rest of the archipelago is unchanged.
export function residence(){
  for(let i=0;i<3;i++)pick([0])
}
export function pine(b,x,y,z,h,narrow=false){
  const r=h*(narrow?.022:.035)
  solidCyl(x,z,r,y-1,y+h*.6,'wood')
  b.cyl(0x79513a,x,y+h*.27,z,r,h*.66)
  if(narrow){
    solidEllipsoid(x,y+h*.49,z,h*.078*.9,h*.39*.9,h*.077*.9,'grass')
    solidEllipsoid(x,y+h*.69,z,h*.061*.9,h*.34*.9,h*.061*.9,'grass')
    b.rock(0x153f36,x,y+h*.49,z,h*.078,h*.39,h*.077)
    b.rock(0x24604b,x,y+h*.69,z,h*.061,h*.34,h*.061)
    return
  }
  for(let i=0;i<7;i++){
    const a=i*tau/7+x,dx=h*.195*Math.sin(a),dz=h*.195*Math.cos(a)
    const p=V(x+dx,y+h*(.68+.08*Math.sin(i*4)),z+dz)
    solidCapsule(x,y+h*.39,z,p.x,p.y,p.z,r*.42,'wood')
    solidEllipsoid(p.x,p.y,p.z,h*.204*.9,h*.169*.9,h*.21*.9,'grass')
    b.beam(V(x,y+h*.39,z),p,r*.42,0x684130)
    b.rock(i%2?0x256041:0x337e46,p.x,p.y,p.z,h*.204,h*.169,h*.21)
  }
  solidEllipsoid(x,y+h*.84,z,h*.3*.9,h*.185*.9,h*.29*.9,'grass')
  b.rock(0x519744,x,y+h*.84,z,h*.3,h*.185,h*.29)
}

export function village(b){
  // Raised stone terraces with space between the homes and the fountain.
  for(const [,x,y,z] of houses.slice(4)){
    b.box(0xb8997a,x,6.9,z+.72,9.36,4.2,8.8)
    platform(x,z+.72,9.36,8.8,9)
    residence()
  }
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const x=-50+side*(5.5+j%2),z=-73-j*5.2
      pine(b,x,surfaceAt(x,z)-.4,z,10+j*1.4,true)
    }
    const x=-50+side*19
    pine(b,x,surfaceAt(x,-74)-.4,-74,16)
  }
  for(const [x,z,h] of [[-59,-94,13],[-38,-104,14],[-42,-116,15],[-72,-128,12]]){
    pine(b,x,surfaceAt(x,z)-.45,z,h)
  }
}


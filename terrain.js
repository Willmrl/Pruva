import {land} from './world.js'

// Use the same triangles for rendering and grounding the player. Each cell only
// holds faces crossing its footprint, including overlaps between nearby islands.
const cells=new Map()
// The playable sea spans more than 1024 five-metre cells.
const cellId=(x,z)=>x+8192*z
const key=(x,z)=>cellId(Math.floor(x/5),Math.floor(z/5))
const sandColors=new Set([0xffdfa5,0xf4d298,0xeec68f])
const stoneColors=new Set([0xc19f7e,0xe1bf95,0xd1b38d])
function register(x0,z0,x1,z1,entry){
  for(let x=Math.floor(x0/5);x<=Math.floor(x1/5);x++){
    for(let z=Math.floor(z0/5);z<=Math.floor(z1/5);z++){
      const id=cellId(x,z)
      if(!cells.has(id))cells.set(id,[])
      cells.get(id).push(entry)
    }
  }
}
export function terrainFace(ground,a,b,c,color){
  const d=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)
  if(Math.abs(d)<.000001)return
  ground.tri(a,b,c,color)
  const kind=sandColors.has(color)?'sand':stoneColors.has(color)?'stone':'grass'
  register(Math.min(a.x,b.x,c.x),Math.min(a.z,b.z,c.z),Math.max(a.x,b.x,c.x),Math.max(a.z,b.z,c.z),
    {kind,platform:false,sample(x,z){
      const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/d
      const v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/d
      return u>=-.00001&&v>=-.00001&&u+v<=1.00001 ? c.y+u*(a.y-c.y)+v*(b.y-c.y) : -10
    }})
}
export function platform(x,z,w,d,y,kind='stone'){
  register(x-w/2,z-d/2,x+w/2,z+d/2,{kind,platform:true,sample(px,pz){
    return Math.abs(px-x)<=w/2&&Math.abs(pz-z)<=d/2?y:-10
  }})
}
const RP=.30,R_FOOT=.27,PAD=RP+.05
export function solid(x,z,width,depth,bottom,top,round=false){
  const w=width*.5+RP,d=depth*.5+RP
  const entry={x,z,w,d,bottom,top,round,enabled:true}
  register(x-w,z-d,x+w,z+d,entry)
  return entry
}
function clampVal(v,lo,hi){return Math.max(lo,Math.min(hi,v))}
export function solidCyl(x,z,r,y0,y1,kind='wood'){
  const ext=r+PAD
  register(x-ext,z-ext,x+ext,z+ext,{shape:'cyl',x,z,r,y0,y1,kind})
}
export function solidCone(x,z,r,y0,y1,kind='grass'){
  const ext=r+PAD
  register(x-ext,z-ext,x+ext,z+ext,{shape:'cone',x,z,r,y0,y1,kind})
}
export function solidEllipsoid(x,cy,z,rx,ry,rz,kind='grass'){
  register(x-rx-PAD,z-rz-PAD,x+rx+PAD,z+rz+PAD,{shape:'ellipsoid',x,cy,z,rx,ry,rz,kind})
}
export function solidCapsule(ax,ay,az,bx,by,bz,r,kind='wood'){
  const dx=bx-ax,dy=by-ay,dz=bz-az
  const horizLen2=dx*dx+dz*dz
  const y0=Math.min(ay,by)-r,y1=Math.max(ay,by)+r
  const ext=r+PAD
  register(Math.min(ax,bx)-ext,Math.min(az,bz)-ext,Math.max(ax,bx)+ext,Math.max(az,bz)+ext,
    {shape:'capsule',ax,ay,az,bx,by,bz,dx,dy,dz,horizLen2,r,y0,y1,kind})
}
function pushCircle(cx,cz,ox,oz,rad){
  const dx=cx-ox,dz=cz-oz
  const d=Math.hypot(dx,dz)
  if(d>=rad)return null
  if(d<1e-8)return {x:ox,z:oz+rad+.002,nx:0,nz:1}
  const s=(rad+.002)/d
  return {x:ox+dx*s,z:oz+dz*s,nx:dx/d,nz:dz/d}
}
function pushShape(o,cx,cz,yLo,yHi,pad){
  if(o.shape==='cyl'){
    if(yLo>=o.y1||yHi<=o.y0)return null
    return pushCircle(cx,cz,o.x,o.z,o.r+pad)
  }
  if(o.shape==='cone'){
    if(yLo>=o.y1||yHi<=o.y0)return null
    const yEff=Math.max(yLo,o.y0)
    const rc=o.r*(o.y1-yEff)/(o.y1-o.y0)
    return pushCircle(cx,cz,o.x,o.z,rc+pad)
  }
  if(o.shape==='ellipsoid'){
    if(yLo>=o.cy+o.ry||yHi<=o.cy-o.ry)return null
    const yc=clampVal(o.cy,yLo,yHi)
    const v=(yc-o.cy)/o.ry
    const s=Math.sqrt(Math.max(0,1-v*v))
    if(s<=1e-4)return null
    const ex=o.rx*s+pad,ez=o.rz*s+pad
    const dx=cx-o.x,dz=cz-o.z
    const rx=dx/ex,rz=dz/ez
    const d2=rx*rx+rz*rz
    if(d2>=1)return null
    if(d2<1e-8)return {x:o.x,z:o.z+ez+.002,nx:0,nz:1}
    const inv=1/Math.sqrt(d2)
    const gx=dx/(ex*ex),gz=dz/(ez*ez),glen=Math.hypot(gx,gz)||1
    return {x:o.x+dx*(inv+.002),z:o.z+dz*(inv+.002),nx:gx/glen,nz:gz/glen}
  }
  if(o.shape==='capsule'){
    if(yLo>=o.y1||yHi<=o.y0)return null
    let tMin=0,tMax=1
    if(Math.abs(o.dy)>1e-6){
      let t0=(yLo-o.r-o.ay)/o.dy
      let t1=(yHi+o.r-o.ay)/o.dy
      if(t0>t1){const tmp=t0;t0=t1;t1=tmp}
      tMin=Math.max(0,t0)
      tMax=Math.min(1,t1)
      if(tMin>tMax)return null
    }
    const tH=o.horizLen2>1e-8?((cx-o.ax)*o.dx+(cz-o.az)*o.dz)/o.horizLen2:0
    const t=clampVal(tH,tMin,tMax)
    const px=o.ax+o.dx*t,py=o.ay+o.dy*t,pz=o.az+o.dz*t
    const vy=py<yLo?yLo-py:py>yHi?py-yHi:0
    if(vy>=o.r)return null
    const hr=Math.sqrt(Math.max(0,o.r*o.r-vy*vy))+pad
    return pushCircle(cx,cz,px,pz,hr)
  }
  return null
}
export function surfaceInfo(x,z){
  let y=-10,kind='sand',plat=false
  const list=cells.get(key(x,z))
  if(list)for(const face of list){
    if(!face.sample)continue
    const h=face.sample(x,z)
    if(h>y){y=h;kind=face.kind;plat=face.platform}
  }
  return {y,kind,platform:plat}
}
export function surfaceAt(x,z){
  let h=-10
  const list=cells.get(key(x,z))
  if(list)for(const face of list)if(face.sample)h=Math.max(h,face.sample(x,z))
  return h
}
export function terrainSlope(x,z){
  const e=.28
  const hx=(surfaceAt(x+e,z)-surfaceAt(x-e,z))/(2*e)
  const hz=(surfaceAt(x,z+e)-surfaceAt(x,z-e))/(2*e)
  const inv=1/Math.hypot(hx,1,hz)
  return {nx:-hx*inv,ny:inv,nz:-hz*inv,gx:hx,gz:hz}
}
export function blocked(x,z,y,height=1.67){
  const list=cells.get(key(x,z))
  if(!list)return false
  return list.some(o=>{
    if(o.enabled===false||o.sample)return false
    if(o.shape)return !!pushShape(o,x,z,y+.02,y+height,RP)
    if(y>=o.top||y+height<o.bottom)return false
    const dx=Math.abs(x-o.x)/o.w, dz=Math.abs(z-o.z)/o.d
    return o.round ? dx*dx+dz*dz<1 : dx<1&&dz<1
  })
}
// Smoothly push a point out of overlapping solids so movement glides around obstacles.
export function resolveSolids(x,z,y,height=1.67,stepUp=.02){
  let cx=x,cz=z,hit=false,nx=0,nz=0
  for(let pass=0;pass<4;pass++){
    const list=cells.get(key(cx,cz))
    if(!list)break
    let moved=false
    for(const o of list){
      if(o.enabled===false||o.sample)continue
      if(o.shape){
        const p=pushShape(o,cx,cz,y+stepUp,y+height,RP)
        if(!p)continue
        hit=moved=true
        cx=p.x;cz=p.z
        nx+=p.nx;nz+=p.nz
        continue
      }
      if(y>=o.top||y+height<o.bottom)continue
      if(o.round){
        const dx=cx-o.x,dz=cz-o.z
        const rx=dx/o.w,rz=dz/o.d
        const d2=rx*rx+rz*rz
        if(d2>=1)continue
        hit=moved=true
        if(d2<1e-8){
          cz=o.z+o.d+.002
          nz+=1
        }else{
          const inv=1/Math.sqrt(d2)
          const px=o.x+dx*(inv+.002),pz=o.z+dz*(inv+.002)
          const gx=dx/(o.w*o.w),gz=dz/(o.d*o.d),glen=Math.hypot(gx,gz)||1
          cx=px;cz=pz
          nx+=gx/glen;nz+=gz/glen
        }
      }else{
        const dx=cx-o.x,dz=cz-o.z
        const ox=o.w-Math.abs(dx),oz=o.d-Math.abs(dz)
        if(ox<=0||oz<=0)continue
        hit=moved=true
        if(ox<oz){
          const s=dx>=0?1:-1
          cx=o.x+s*(o.w+.002)
          nx+=s
        }else{
          const s=dz>=0?1:-1
          cz=o.z+s*(o.d+.002)
          nz+=s
        }
      }
    }
    if(!moved)break
  }
  const nlen=Math.hypot(nx,nz)
  return {x:cx,z:cz,hit,nx:nlen?nx/nlen:0,nz:nlen?nz/nlen:0}
}
export function solidSupport(x,z,feetY,reach=.34,allowWalkStep=true){
  let bestY=-Infinity,bestKind='',bestSteep=false,bestNx=0,bestNz=0
  const list=cells.get(key(x,z))
  if(list)for(const o of list){
    if(!o.shape)continue
    let yTop=-Infinity,steep=false,nx=0,nz=0
    if(o.shape==='cyl'){
      if(Math.hypot(x-o.x,z-o.z)>o.r+R_FOOT)continue
      yTop=o.y1
    }else if(o.shape==='cone'){
      const dx=x-o.x,dz=z-o.z,d=Math.hypot(dx,dz)
      const dNear=Math.max(0,d-R_FOOT)
      if(dNear>o.r)continue
      yTop=o.y1-(o.y1-o.y0)*(dNear/o.r)
      const slope=(o.y1-o.y0)/o.r
      steep=dNear>.001&&slope>1.05
      if(d>1e-6){nx=dx/d;nz=dz/d}
    }else if(o.shape==='ellipsoid'){
      const dx=x-o.x,dz=z-o.z,d=Math.hypot(dx,dz)
      let px=0,pz=0
      if(d>R_FOOT){const k=(d-R_FOOT)/d;px=dx*k;pz=dz*k}
      const q=(px/o.rx)**2+(pz/o.rz)**2
      if(q>1)continue
      const u=Math.sqrt(Math.max(0,1-q))
      yTop=o.cy+o.ry*u
      if(q>=1e-6){
        const gx0=px/(o.rx*o.rx),gz0=pz/(o.rz*o.rz)
        if(u<.05){
          steep=true
          const gl=Math.hypot(gx0,gz0)||1
          nx=gx0/gl;nz=gz0/gl
        }else{
          const gx=(o.ry/u)*gx0,gz=(o.ry/u)*gz0
          const gl=Math.hypot(gx,gz)
          steep=gl>1.05
          if(gl>1e-6){nx=gx/gl;nz=gz/gl}
        }
      }
    }else if(o.shape==='capsule'){
      const tH=o.horizLen2>1e-8?clampVal(((x-o.ax)*o.dx+(z-o.az)*o.dz)/o.horizLen2,0,1):0
      const px=o.ax+o.dx*tH,py=o.ay+o.dy*tH,pz=o.az+o.dz*tH
      const dx=x-px,dz=z-pz,hd=Math.hypot(dx,dz)
      const dNear=Math.max(0,hd-R_FOOT)
      if(dNear>o.r)continue
      yTop=py+Math.sqrt(Math.max(0,o.r*o.r-dNear*dNear))
      const axisSlope=Math.abs(o.dy)/Math.max(1e-4,Math.sqrt(o.horizLen2))
      steep=axisSlope>1.05||dNear>o.r*.72
      if(hd>1e-6){nx=dx/hd;nz=dz/hd}
    }
    const maxY=feetY+(allowWalkStep&&steep?.015:reach)
    if(yTop<=maxY&&yTop>bestY){
      bestY=yTop;bestKind=o.kind;bestSteep=steep;bestNx=nx;bestNz=nz
    }
  }
  return {y:bestY,kind:bestKind,steep:bestSteep,nx:bestNx,nz:bestNz}
}
export function solidCeiling(x,z,prevFeetY,newFeetY,height=1.67){
  if(newFeetY<=prevFeetY)return Infinity
  const prevHead=prevFeetY+height,newHead=newFeetY+height
  let best=Infinity
  const list=cells.get(key(x,z))
  if(list)for(const o of list){
    if(!o.shape)continue
    let yBot=Infinity
    if(o.shape==='cyl'||o.shape==='cone'){
      if(Math.hypot(x-o.x,z-o.z)<o.r+RP)yBot=o.y0
    }else if(o.shape==='ellipsoid'){
      const dx=x-o.x,dz=z-o.z,d=Math.hypot(dx,dz)
      let px=0,pz=0
      if(d>RP){const k=(d-RP)/d;px=dx*k;pz=dz*k}
      const q=(px/o.rx)**2+(pz/o.rz)**2
      if(q<=1)yBot=o.cy-o.ry*Math.sqrt(Math.max(0,1-q))
    }else if(o.shape==='capsule'){
      const tH=o.horizLen2>1e-8?clampVal(((x-o.ax)*o.dx+(z-o.az)*o.dz)/o.horizLen2,0,1):0
      const px=o.ax+o.dx*tH,py=o.ay+o.dy*tH,pz=o.az+o.dz*tH
      const hd=Math.hypot(x-px,z-pz)
      const dNear=Math.max(0,hd-RP)
      if(dNear<=o.r)yBot=py-Math.sqrt(Math.max(0,o.r*o.r-dNear*dNear))
    }
    if(yBot>=prevHead-.12&&yBot<newHead&&yBot<best)best=yBot
  }
  return best
}
export function cameraOccluded(x,y,z){
  const list=cells.get(key(x,z))
  if(list)for(const o of list){
    if(o.enabled===false||o.sample)continue
    if(o.shape){
      if(pushShape(o,x,z,y-.12,y+.12,.14))return true
      continue
    }
    if(y>o.top+.15||y<o.bottom-.15)continue
    const w=Math.max(.1,o.w-.04),d=Math.max(.1,o.d-.04)
    const dx=Math.abs(x-o.x)/w,dz=Math.abs(z-o.z)/d
    if(o.round ? dx*dx+dz*dz<1 : dx<1&&dz<1)return true
  }
  return y<surfaceAt(x,z)+.28
}
export function islandAt(x,z){
  let closest=null, distance=Infinity
  for(const a of land){
    const d=Math.hypot(x-a.x,z-a.z)-a.radius(Math.atan2(x-a.x,z-a.z))
    if(d<distance){distance=d;closest=a}
  }
  return {island:closest,distance}
}

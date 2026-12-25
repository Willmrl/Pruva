import {land} from './world.js'
import {DodecahedronGeometry,Vector3} from 'three'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

// Use the same triangles for rendering and grounding the player. Each cell only
// holds faces crossing its footprint, including overlaps between nearby islands.
const cells=new Map()
// Record geometry separately from the player grid, which pads obstacles by RP.
const terrainVerts=[],physicsPlatforms=[],physicsSolids=[],physicsRocks=[],physicsShapes=[]
export function getPhysicsWorldData(){
  return {terrainVerts,platforms:physicsPlatforms,solids:physicsSolids,rocks:physicsRocks,shapes:physicsShapes}
}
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
  terrainVerts.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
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
  physicsPlatforms.push({x,z,w,d,y,kind})
  register(x-w/2,z-d/2,x+w/2,z+d/2,{kind,platform:true,sample(px,pz){
    return Math.abs(px-x)<=w/2&&Math.abs(pz-z)<=d/2?y:-10
  }})
}
const RP=.30,R_FOOT=.27,PAD=RP+.05
// Rails, walls and the .34 m door blockers are side-only unless explicitly
// walkable (e.g. a narrow flowerbox). Round bollards still have a top.
export function solid(x,z,width,depth,bottom,top,round=false,kind='stone',walkable=round||Math.min(width,depth)>=.4){
  const w=width*.5+RP,d=depth*.5+RP
  const entry={x,z,w,d,bottom,top,round,kind,walkable,enabled:true}
  physicsSolids.push({entry,x,z,width,depth,bottom,top,round,kind})
  register(x-w,z-d,x+w,z+d,entry)
  return entry
}
function inFootprint(o,x,z,margin){
  const hx=Math.max(.01,o.w-RP)+margin,hz=Math.max(.01,o.d-RP)+margin
  const dx=Math.abs(x-o.x),dz=Math.abs(z-o.z)
  return o.round?(dx/hx)**2+(dz/hz)**2<=1:dx<=hx&&dz<=hz
}
export function canopyDensity(x,z,r=14){
  if(!(r>0&&Number.isFinite(r)))return 0
  const seen=new Set()
  let weight=0
  for(let i=Math.floor((x-r)/5);i<=Math.floor((x+r)/5);i++){
    for(let j=Math.floor((z-r)/5);j<=Math.floor((z+r)/5);j++){
      const list=cells.get(cellId(i,j))
      if(!list)continue
      for(const o of list){
        if((o.shape!=='ellipsoid'&&o.shape!=='cone')||o.kind!=='grass'||o.enabled===false||seen.has(o))continue
        seen.add(o)
        const q=((x-o.x)**2+(z-o.z)**2)/(r*r)
        if(q<1)weight+=1-q
      }
    }
  }
  return Math.min(1,weight/8)
}
function clampVal(v,lo,hi){return Math.max(lo,Math.min(hi,v))}
export function solidCyl(x,z,r,y0,y1,kind='wood'){
  physicsShapes.push({x,z,r,y0,y1,kind})
  const ext=r+PAD
  register(x-ext,z-ext,x+ext,z+ext,{shape:'cyl',x,z,r,y0,y1,kind})
}
export function solidCone(x,z,r,y0,y1,kind='grass'){
  physicsShapes.push({type:'cone',x,z,r,y0,y1,kind})
  const ext=r+PAD
  register(x-ext,z-ext,x+ext,z+ext,{shape:'cone',x,z,r,y0,y1,kind})
}
export function solidEllipsoid(x,cy,z,rx,ry,rz,kind='grass'){
  physicsShapes.push({type:'ellipsoid',x,cy,z,rx,ry,rz,kind})
  register(x-rx-PAD,z-rz-PAD,x+rx+PAD,z+rz+PAD,{shape:'ellipsoid',x,cy,z,rx,ry,rz,kind})
}
export function solidCapsule(ax,ay,az,bx,by,bz,r,kind='wood'){
  physicsShapes.push({type:'capsule',ax,ay,az,bx,by,bz,r,kind})
  const dx=bx-ax,dy=by-ay,dz=bz-az
  const horizLen2=dx*dx+dz*dz
  const y0=Math.min(ay,by)-r,y1=Math.max(ay,by)+r
  const ext=r+PAD
  register(Math.min(ax,bx)-ext,Math.min(az,bz)-ext,Math.max(ax,bx)+ext,Math.max(az,bz)+ext,
    {shape:'capsule',ax,ay,az,bx,by,bz,dx,dy,dz,horizLen2,r,y0,y1,kind})
}

// Weld only the position seams. Bake the 20 vertices with the same Float32
// operations and rotation order as kit().rock, keeping all 36 render triangles.
const rockMesh=mergeVertices(new DodecahedronGeometry(1).deleteAttribute('uv').deleteAttribute('normal'))
const unitRock=rockMesh.attributes.position.array.slice()
const rockIndices=rockMesh.index.array
const rockEdges=[]
for(let i=0;i<rockIndices.length;i++){
  const a=rockIndices[i],b=rockIndices[i%3===2?i-2:i+1]
  if(a<b)rockEdges.push([a,b])
}
export function solidRock(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0,kind='stone'){
  rockMesh.attributes.position.array.set(unitRock)
  rockMesh.scale(sx,sy,sz).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z)
  const vertices=[],tris=[],lo=new Vector3(Infinity,Infinity,Infinity),hi=lo.clone().negate()
  for(let i=0;i<rockMesh.attributes.position.count;i++){
    const p=new Vector3().fromBufferAttribute(rockMesh.attributes.position,i)
    vertices.push(p)
    lo.min(p);hi.max(p)
  }
  const n=new Vector3(),edge=new Vector3()
  for(let i=0;i<rockIndices.length;i+=3){
    const a=vertices[rockIndices[i]],b=vertices[rockIndices[i+1]],c=vertices[rockIndices[i+2]]
    n.subVectors(b,a).cross(edge.subVectors(c,a)).normalize()
    tris.push({a,b,c,nx:n.x,ny:n.y,nz:n.z,d:n.dot(a)})
  }
  const o={shape:'tris',kind,enabled:true,vertices,tris,
    minX:lo.x,minY:lo.y,minZ:lo.z,maxX:hi.x,maxY:hi.y,maxZ:hi.z}
  physicsRocks.push({entry:o,verts:rockMesh.attributes.position.array.slice(),indices:new Uint32Array(rockIndices),kind})
  register(lo.x-PAD,lo.z-PAD,hi.x+PAD,hi.z+PAD,o)
  return o
}
function nearRock(o,x,z,r){
  return x>=o.minX-r&&x<=o.maxX+r&&z>=o.minZ-r&&z<=o.maxZ+r
}
// Prefer the exact face under the centre. At a lip, find the nearest point
// inside the foot disc analytically, including very small triangle corners.
function rockHeight(o,x,z,up,r){
  for(const t of o.tris){
    if(up?t.ny<=.25:t.ny>=-.25)continue
    const {a,b,c}=t
    const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z
    const dx=x-a.x,dz=z-a.z,det=bx*cz-bz*cx
    const u=(dx*cz-dz*cx)/det,v=(bx*dz-bz*dx)/det
    if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)return (t.d-t.nx*x-t.nz*z)/t.ny
  }
  let best=r*r,result=up?-Infinity:Infinity
  for(const {a,b,c,ny} of o.tris){
    if(up?ny<=.25:ny>=-.25)continue
    for(let i=0;i<3;i++){
      const p=i===0?a:i===1?b:c,q=i===0?b:i===1?c:a
      const ex=q.x-p.x,ez=q.z-p.z
      const k=clampVal(((x-p.x)*ex+(z-p.z)*ez)/(ex*ex+ez*ez),0,1)
      const d2=(x-p.x-k*ex)**2+(z-p.z-k*ez)**2
      if(d2<=best){best=d2;result=p.y+(q.y-p.y)*k}
    }
  }
  return result
}

// A rock is convex. Its projection between feet and head is the convex hull
// of the vertices in that slab and the edge cuts at its two ends. This also
// handles vertical faces, steep slopes and overhangs without internal seams.
const cuts=rockEdges.map(()=>[new Vector3(),new Vector3()])
const points=[],hull=[]
const byXZ=(a,b)=>a.x-b.x||a.z-b.z
function turn(a,b,c){return (b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)}
function pushRock(o,x,z,yLo,yHi,pad,supportLimit=yLo){
  if(yLo>=o.maxY||yHi<=o.minY||!nearRock(o,x,z,pad))return null
  const top=rockHeight(o,x,z,true,pad)
  if(top!==-Infinity&&supportLimit>=top-1e-6)return null
  const bottom=rockHeight(o,x,z,false,pad)
  if(bottom!==Infinity&&yHi<=bottom+1e-6)return null
  points.length=hull.length=0
  for(const p of o.vertices)if(p.y>=yLo&&p.y<=yHi)points.push(p)
  for(let i=0;i<rockEdges.length;i++){
    const [ia,ib]=rockEdges[i],a=o.vertices[ia],b=o.vertices[ib]
    const low=Math.min(a.y,b.y),high=Math.max(a.y,b.y)
    if(low<yLo&&high>yLo)points.push(cuts[i][0].lerpVectors(a,b,(yLo-a.y)/(b.y-a.y)))
    if(low<yHi&&high>yHi)points.push(cuts[i][1].lerpVectors(a,b,(yHi-a.y)/(b.y-a.y)))
  }
  points.sort(byXZ)
  for(let pass=0;pass<2;pass++){
    const start=hull.length
    for(let i=0;i<points.length;i++){
      const p=points[pass?points.length-1-i:i]
      while(hull.length>=start+2&&turn(hull[hull.length-2],hull[hull.length-1],p)<=0)hull.pop()
      hull.push(p)
    }
    hull.pop()
  }
  let gap=-Infinity,nx=0,nz=0,nearest=Infinity,dx=0,dz=0
  for(let i=0;i<hull.length;i++){
    const a=hull[i],b=hull[(i+1)%hull.length]
    const ex=b.x-a.x,ez=b.z-a.z,len2=ex*ex+ez*ez
    if(!len2)continue
    const ax=x-a.x,az=z-a.z,len=Math.sqrt(len2),side=(ax*ez-az*ex)/len
    if(side>=pad)return null
    if(side>gap){gap=side;nx=ez/len;nz=-ex/len}
    const k=clampVal((ax*ex+az*ez)/len2,0,1)
    const px=ax-k*ex,pz=az-k*ez,d2=px*px+pz*pz
    if(d2<nearest){nearest=d2;dx=px;dz=pz}
  }
  if(gap===-Infinity||(gap>=0&&nearest>=pad*pad))return null
  if(gap>1e-8){
    gap=Math.sqrt(nearest)
    nx=dx/gap;nz=dz/gap
  }
  const push=pad+.002-gap
  return {x:x+nx*push,z:z+nz*push,nx,nz}
}
function pushCircle(cx,cz,ox,oz,rad){
  const dx=cx-ox,dz=cz-oz
  const d=Math.hypot(dx,dz)
  if(d>=rad)return null
  if(d<1e-8)return {x:ox,z:oz+rad+.002,nx:0,nz:1}
  const s=(rad+.002)/d
  return {x:ox+dx*s,z:oz+dz*s,nx:dx/d,nz:dz/d}
}
function pushShape(o,cx,cz,yLo,yHi,pad,supportLimit=yLo){
  if(o.shape==='tris')return pushRock(o,cx,cz,yLo,yHi,pad,supportLimit)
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
    if(y>=o.top||y+height<=o.bottom+1e-6)return false
    const dx=Math.abs(x-o.x)/o.w, dz=Math.abs(z-o.z)/o.d
    return o.round ? dx*dx+dz*dz<1 : dx<1&&dz<1
  })
}
// Smoothly push a point out of overlapping solids so movement glides around obstacles.
export function resolveSolids(x,z,y,height=1.67,stepUp=.02){
  let cx=x,cz=z,hit=false,nx=0,nz=0
  // Running up a continuous face can gain more than a curb in one tick.
  // Only rocks use the full grounded support reach from walk.js.
  const supportLimit=y+(stepUp>=.14?Math.max(stepUp,.34):stepUp)
  for(let pass=0;pass<4;pass++){
    const list=cells.get(key(cx,cz))
    if(!list)break
    let moved=false
    for(const o of list){
      if(o.enabled===false||o.sample)continue
      if(o.shape){
        const p=pushShape(o,cx,cz,y+stepUp,y+height,RP,supportLimit)
        if(!p)continue
        hit=moved=true
        cx=p.x;cz=p.z
        nx+=p.nx;nz+=p.nz
        continue
      }
      if(y+stepUp>=o.top||y+height<=o.bottom+1e-6)continue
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
    if(o.enabled===false||o.walkable===false||o.sample)continue
    let yTop=-Infinity,steep=false,nx=0,nz=0
    if(!o.shape){
      const margin=Math.min(o.w,o.d)-RP<.30?.08:R_FOOT
      if(!inFootprint(o,x,z,margin))continue
      yTop=o.top
    }else if(o.shape==='tris'){
      if(o.maxY<=bestY||o.minY>feetY+reach||!nearRock(o,x,z,R_FOOT))continue
      yTop=rockHeight(o,x,z,true,R_FOOT)
    }else if(o.shape==='cyl'){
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
    if(o.enabled===false||o.sample)continue
    let yBot=Infinity
    if(!o.shape){
      if(inFootprint(o,x,z,RP))yBot=o.bottom
    }else if(o.shape==='tris'){
      if(o.minY>=newHead||o.maxY<prevHead-.12||!nearRock(o,x,z,RP))continue
      yBot=rockHeight(o,x,z,false,RP)
    }else if(o.shape==='cyl'||o.shape==='cone'){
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
